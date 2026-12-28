import { Rights, adminOf, helpers, stepUp } from '../rights.js'
import { KNOWS_ADMIN, compare, idOf, idOfRole, isBeside, isNewStool, itemText, versionOf } from './item.js'
import { settle } from './settle.js'

// The newest version of everything, and what the other phone hasn't been sent. Each function here takes a transaction [t] of the store,
// so that a change, its version and its place in the queue are saved together or not at all. The same rules as Repository.kt and Ledger.kt.

// The baby's name and birth date travel as two people with these reserved ids, so the newest of each wins like anything else.
export const BABY_NAME = 'baby-name'
export const BABY_BORN = 'baby-born'
export const BABY_DETAILS = [BABY_NAME, BABY_BORN]

export const isDate = (text) =>
  /^\d{4}-\d\d-\d\d$/.test(text) && !Number.isNaN(Date.parse(`${text}T00:00Z`)) && new Date(`${text}T00:00Z`).toISOString().startsWith(text)

export async function settings(t) {
  return { me: '', baby: { name: '', born: null }, ...(await t.get('kept', 'settings'))?.value }
}
export const keep = (t, id, value) => t.put('kept', { id, value })

/** From now on this phone has an identity, and what it changes is queued. */
export async function identify(t) {
  const now = await settings(t)
  if (now.me) return now.me
  const me = crypto.randomUUID()
  await keep(t, 'settings', { ...now, me })
  return me
}

/** What is here under [id], as an item. An entry and its deletion are never both here. */
async function here(t, id) {
  const [entry, gone] = await Promise.all([t.get('entries', id), t.get('gone', id)])
  return entry ? { entry: entry.entry } : gone ? { gone } : null
}

/** Later than the version before, even if this phone's clock was put back or the other phone's is fast. */
async function next(t, id) {
  const [mine, person] = await Promise.all([here(t, id), t.get('people', id)])
  return Math.max(Date.now(), (mine?.entry?.updatedAt ?? mine?.gone?.at ?? -1) + 1, (person?.updatedAt ?? -1) + 1)
}

/** Saves versions as they are. */
async function write(t, items, queued = true) {
  // Someone who never shares needs no queue; joining later queues everything.
  const queue = queued && Boolean((await settings(t)).me)
  for (const item of items) {
    const id = idOf(item)
    if (item.entry) {
      t.put('entries', { id, entry: item.entry, ...(item.entry.end === null && /BREAST|SLEEP/.test(item.entry.kind) ? { open: 1 } : {}) })
      t.delete('gone', id)
    } else if (item.gone) {
      t.put('gone', item.gone)
      t.delete('entries', id)
    } else {
      t.put('people', item.person)
    }
    if (queue) t.put('unsent', { id })
  }
}

/** Saves [entry] as its newest version. */
export async function put(t, entry) {
  const saved = { ...entry, updatedAt: await next(t, entry.id) }
  await write(t, [{ entry: saved }])
  return saved
}

/** Like [put], for what the person holding this phone typed or tapped: whoever added it stays on it. */
export async function save(t, entry) {
  const old = await t.get('entries', entry.id)
  return put(t, { ...entry, addedBy: old ? old.entry.addedBy : (entry.addedBy ?? ((await settings(t)).me || null)) })
}

export async function remove(t, id) {
  const gone = { id, at: await next(t, id) }
  await write(t, [{ gone }])
  return gone
}

export async function name(t, id, text) {
  await write(t, [{ person: { id, name: text, updatedAt: await next(t, id) } }])
}

/** What is filled in. A blank never travels, so it can't wipe out what the other parent typed. */
const details = ({ baby }) => [[BABY_NAME, baby.name.trim()], [BABY_BORN, baby.born ?? '']].filter(([, text]) => text)

/** What was typed into the settings since, as a change like any other. */
export async function saveBabyDetails(t) {
  for (const [id, text] of details(await settings(t))) if ((await t.get('people', id))?.name !== text) await name(t, id, text)
}

/** Queues everything for a log this phone is [joining] or has just made. Joining, the baby's details here give way to what is there; a [helper]'s don't travel. */
export async function begin(t, { joining = true, helper = false } = {}) {
  const me = await identify(t)
  for (const id of BABY_DETAILS) {
    t.delete('people', id)
    t.delete('unsent', id)
  }
  if (!helper) await write(t, details(await settings(t)).map(([id, text]) => ({ person: { id, name: text, updatedAt: joining ? 1 : Date.now() } })))
  // Said once more, or nobody would notice that someone known has come along to a new place.
  const mine = joining && (await t.get('people', me))
  if (mine && mine.name.trim()) await name(t, me, mine.name)
  await queueAll(t)
}

export async function queueAll(t) {
  for (const store of ['entries', 'gone', 'people']) for (const id of await t.ids(store)) t.put('unsent', { id })
  for (const role of await roles(t)) t.put('unsent', { id: idOfRole(role) })
  for (const { item } of (await adminBook(t)).lines) t.put('unsent', { id: idOf(item) })
  for (const mine of await pushes(t)) if (mine.on) t.put('unsent', { id: mine.id })
}

/** Under what the wish to be reminded of feeds is kept, and the one of when to pump. */
export const PUSH = 'push'
export const PUMP_PUSH = 'push for pumping'

/** Where and when this phone wants to be reminded, or null if it never did. Kept beside the log, so it is in no backup. */
const push = async (t, which) => (await t.get('kept', which))?.value ?? null
const pushes = async (t) => (await Promise.all([PUSH, PUMP_PUSH].map((which) => push(t, which)))).filter(Boolean)

/** Sends [change] of it as a new version. */
export async function savePush(t, change, which = PUSH) {
  const old = await push(t, which)
  const next = { ...old, stoppedThere: false, ...change, updatedAt: Math.max(Date.now(), (old?.updatedAt ?? -1) + 1) }
  await keep(t, which, next)
  t.put('unsent', { id: next.id })
}

/** The other phones' are none of this one's business. Its own comes back changed if someone switched it off on the Android phone. */
async function receivePush(t, theirs) {
  for (const which of theirs.length ? [PUSH, PUMP_PUSH] : []) {
    const mine = await push(t, which)
    const newest = theirs.filter((it) => it.id === mine?.id).sort((a, b) => a.updatedAt - b.updatedAt).at(-1)
    if (newest && compare({ push: newest }, { push: mine }) > 0) await keep(t, which, { ...newest, stoppedThere: mine.on && !newest.on })
  }
}

/** This phone stops sharing, and nobody else can remind it. */
export async function stopPush(t) {
  for (const which of [PUSH, PUMP_PUSH]) if ((await push(t, which))?.on) await savePush(t, { on: false }, which)
}

/** What was said about who may do what: the newest for each person. Kept beside the family, so it goes when sharing stops. */
export const roles = async (t) => (await t.get('kept', 'roles'))?.value ?? []
export const rights = async (t) => {
  const { me } = await settings(t)
  return Rights.of(await roles(t), me || null, adminNow(await adminBook(t), me).person)
}

/** Says what [people] (all ids of one person) can do from now on. */
export async function say(t, people, can) {
  const { me } = await settings(t)
  const all = await roles(t)
  const said = people.map((person) => ({ person, can, by: me, updatedAt: Math.max(Date.now(), (all.find((it) => it.person === person)?.updatedAt ?? 0) + 1) }))
  await keep(t, 'roles', [...all.filter((it) => !people.includes(it.person)), ...said])
  for (const role of said) t.put('unsent', { id: idOfRole(role) })
}

/** Everyone known by name but this phone's own person, with the version of each. */
export async function others(t) {
  const { me } = await settings(t)
  return Object.fromEntries((await t.all('people')).filter((p) => p.id !== me && !BABY_DETAILS.includes(p.id) && p.name.trim()).map((p) => [p.id, p.updatedAt]))
}

/** For another log, or none: only [next], still to be sent. */
export async function resetRoles(t, next = []) {
  for (const role of await roles(t)) t.delete('unsent', idOfRole(role))
  if (next.length) await keep(t, 'roles', next)
  else t.delete('kept', 'roles')
  for (const role of next) t.put('unsent', { id: idOfRole(role) })
}

/** Joining with a helper's invite, whoever does so limits themselves. */
export async function asHelper(t) {
  const { me } = await settings(t)
  return { person: me, can: 'own', by: me, updatedAt: Date.now() }
}

async function receiveRoles(t, theirs) {
  if (!theirs.length) return
  const all = new Map((await roles(t)).map((role) => [role.person, role]))
  let changed = false
  for (const role of theirs) {
    const mine = all.get(role.person)
    const order = mine ? compare({ role }, { role: mine }) : 1
    if (order > 0) {
      all.set(role.person, role)
      changed = true
    }
    if (order < 0) t.put('unsent', { id: idOfRole(role) })
  }
  if (changed) await keep(t, 'roles', [...all.values()])
}

// Who is the admin, and whose apps know that there can be one: { lines: [{ item: { claim } or { phone }, heard }], told }, kept like the roles.
// [heard] is when this version of it came, by this phone's own clock, and [told] the claim whose outcome the person looking has been told of.
// A claim made here is only kept once the database has it (Session.claim), so none is ever made without a connection and turns up days later.
const adminBook = async (t) => ({ lines: [], told: '', ...(await t.get('kept', 'admin'))?.value })
const claims = (lines) => lines.map(({ item }) => item.claim).filter(Boolean)
const DAY = 86_400_000

/** How things stand in [book], for the phone of [me]: { person: '' while nobody is, heard, claim: its id, told, knows: ids of those whose app keeps to it }. */
export function adminNow(book, me) {
  const { lines = [], told = '' } = book ?? {}
  const claim = adminOf(claims(lines))
  const knows = new Set(lines.filter(({ item }) => item.phone?.knows >= KNOWS_ADMIN).map(({ item }) => item.phone.person))
  if (!claim) return { person: '', heard: 0, claim: '', told: true, knows }
  // By the admin's own clock, but never later than it came, in case that was far ahead.
  const heard = Math.min(claim.updatedAt, lines.find(({ item }) => item.claim === claim).heard)
  return { person: claim.person, heard, claim: claim.id, told: claim.by === me || told === claim.id, knows }
}

/** What it is time to say: that this app knows of admins, and once a day that the admin's phone is still in use. */
export function due(book, me) {
  if (!me) return []
  const { lines = [] } = book ?? {}
  const now = Date.now()
  const phone = lines.find(({ item }) => item.phone?.person === me)?.item.phone
  const claim = adminOf(claims(lines))
  // By when this phone last said so, as the clock may have been put right since.
  const since = claim?.person === me ? now - lines.find(({ item }) => item.claim === claim).heard : 0
  return [
    ...(phone?.knows >= KNOWS_ADMIN ? [] : [{ phone: { person: me, knows: KNOWS_ADMIN, updatedAt: Math.max(now, (phone?.updatedAt ?? 0) + 1) } }]),
    ...(since < 0 || since >= DAY ? [{ claim: { ...claim, updatedAt: Math.max(now, claim.updatedAt + 1) } }] : []),
  ]
}

export async function sayDue(t) {
  const book = await adminBook(t)
  const items = due(book, (await settings(t)).me)
  if (items.length) await keep(t, 'admin', { ...book, lines: withNewer(book.lines, items) })
  for (const item of items) t.put('unsent', { id: idOf(item) })
}

const withNewer = (lines, items) => [...lines.filter((old) => !items.some((it) => idOf(it) === idOf(old.item))), ...items.map((item) => ({ item, heard: Date.now() }))]

async function receiveAdmin(t, theirs) {
  if (!theirs.length) return
  const book = await adminBook(t)
  let { lines } = book
  for (const item of theirs) {
    const mine = lines.find((it) => idOf(it.item) === idOf(item))
    const order = mine ? compare(item, mine.item) : 1
    if (order > 0) lines = withNewer(lines, [item])
    if (order < 0) t.put('unsent', { id: idOf(item) })
  }
  if (lines !== book.lines) await keep(t, 'admin', { ...book, lines })
}

/** A claim that makes [person] the admin, or nobody if blank, from how things stand; or null if this phone may not. */
export async function claimFor(t, person) {
  const { me } = await settings(t)
  const book = await adminBook(t)
  const { person: admin, heard, claim, knows } = adminNow(book, me)
  const limited = helpers(await roles(t), admin)
  const now = Date.now()
  const people = (await t.all('people')).filter((it) => !BABY_DETAILS.includes(it.id))
  // The admin passes it on or gives it up. Anyone else can only take it themselves.
  const may = admin && admin === me ? person !== me && (!person || (knows.has(person) && !limited.has(person))) : person === me && stepUp({ me, admin, heard, people, limited, now })
  return may ? { id: crypto.randomUUID(), person, by: me, after: claim, at: now, updatedAt: now } : null
}

/** The person looking has been told who the admin is now. */
export async function toldAdmin(t) {
  const book = await adminBook(t)
  await keep(t, 'admin', { ...book, told: adminNow(book, '').claim })
}

/**
 * What goes along to a new place, which only the admin can take the log to: that they are. Said by themselves, also if someone passed it to
 * them, or it wouldn't count without the claims before it.
 */
export async function adminToMove(t) {
  const { lines, told } = await adminBook(t)
  const claim = adminOf(claims(lines))
  return claim?.person ? { lines: [{ item: { claim: { ...claim, by: claim.person, after: '' } }, heard: Date.now() }], told } : null
}

/** For another log, or none: only [next], still to be sent. */
export async function resetAdmin(t, next = null) {
  for (const { item } of (await adminBook(t)).lines) t.delete('unsent', idOf(item))
  if (next) await keep(t, 'admin', next)
  else t.delete('kept', 'admin')
  for (const { item } of next?.lines ?? []) t.put('unsent', { id: idOf(item) })
}

export async function unsent(t) {
  const items = []
  const said = new Map((await roles(t)).map((role) => [idOfRole(role), role]))
  const beside = new Map((await adminBook(t)).lines.map(({ item }) => [idOf(item), item]))
  const reminders = new Map((await pushes(t)).map((it) => [it.id, it]))
  for (const id of await t.ids('unsent')) {
    const [mine, person] = await Promise.all([here(t, id), t.get('people', id)])
    if (mine) items.push(mine)
    if (person) items.push({ person })
    if (reminders.has(id)) items.push({ push: reminders.get(id) })
    if (said.has(id)) items.push({ role: said.get(id) })
    if (beside.has(id)) items.push(beside.get(id))
  }
  return items
}

/** [sent] reached the database. Anything changed again meanwhile stays waiting. */
export async function markSent(t, sent) {
  for (const item of sent) {
    const id = idOf(item)
    const mine = item.push ? (await pushes(t)).filter((it) => it.id === id).map((it) => ({ push: it }))[0]
      : item.role ? (await roles(t)).filter((r) => idOfRole(r) === id).map((role) => ({ role }))[0]
      : item.claim || item.phone ? (await adminBook(t)).lines.find((it) => idOf(it.item) === id)?.item
      : item.person ? await t.get('people', id).then((person) => person && { person }) : await here(t, id)
    if (mine && compare(mine, item) === 0) t.delete('unsent', id)
  }
}

/** One running timer of each kind at most. Returns what that changed. */
export async function settleTimers(t) {
  const { saves, gone } = settle(await t.open())
  const items = [...saves.map((entry) => ({ entry })), ...gone.map((g) => ({ gone: g }))]
  await write(t, items)
  return items
}

/** The very same version, which this app took in without its colour while it didn't know that one. */
const onlyAddsColour = ({ entry }, mine) =>
  Boolean(entry && mine.entry && !mine.entry.stool && isNewStool(entry.stool) && itemText({ entry: { ...entry, stool: null } }) === itemText(mine))

/**
 * Takes in what the other phone sent. Older versions never replace newer ones; if this phone's is newer, it is queued to be sent again.
 * Returns what that changed: { id, before, after, version } for each entry, with null for the one before if it is new here, or after if it was deleted.
 */
export async function receive(t, all) {
  await identify(t)
  await receivePush(t, all.filter((item) => item.push).map((item) => item.push))
  const items = all.filter((item) => !isBeside(item))
  // Something typed a moment ago is newer than what is arriving, not older. A helper's phone has no say in it.
  if ((await rights(t)).mayManage) await saveBabyDetails(t)
  await receiveRoles(t, all.filter((item) => item.role).map((item) => item.role))
  await receiveAdmin(t, all.filter((item) => item.claim || item.phone))
  const newest = new Map()
  for (const item of items) {
    const key = (item.person ? 'person ' : 'item ') + idOf(item)
    if (!newest.has(key) || compare(item, newest.get(key)) > 0) newest.set(key, item)
  }
  const newer = []
  const before = new Map((await t.open()).map((e) => [e.id, e]))
  for (const item of newest.values()) {
    const id = idOf(item)
    const mine = item.person ? await t.get('people', id).then((person) => person && { person }) : await here(t, id)
    if (mine?.entry) before.set(id, mine.entry)
    const order = !mine || onlyAddsColour(item, mine) ? 1 : compare(item, mine)
    if (order > 0) newer.push(item)
    if (order < 0) t.put('unsent', { id })
  }
  if (!newer.length) return []
  // Whoever sent it has it, and so does the database: no need to send it back.
  await write(t, newer, false)
  await takeBabyDetails(t, newer)
  const after = new Map()
  for (const item of [...newer, ...(await settleTimers(t))]) if (!item.person) after.set(idOf(item), item)
  return [...after]
    .map(([id, item]) => ({ id, before: before.get(id) ?? null, after: item.entry ?? null, version: versionOf(item) }))
    .filter((c) => c.before || c.after)
}

/** With what the other phone sent, if it makes sense. */
async function takeBabyDetails(t, items) {
  const theirs = items.filter((i) => i.person && BABY_DETAILS.includes(i.person.id)).map((i) => i.person)
  if (!theirs.length) return
  const now = await settings(t)
  const baby = { ...now.baby }
  for (const { id, name: text } of theirs) {
    if (id === BABY_NAME && text.trim()) baby.name = text
    if (id === BABY_BORN && isDate(text)) baby.born = text
  }
  await keep(t, 'settings', { ...now, baby })
}
