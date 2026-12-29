import { Rights, adminOf, helpers, samePerson, stepUp } from '../rights.js'
import { FACES } from '../faces.js'
import { DEED, SEES, deedOf } from '../tasks.js'
import { PRIVATE, PRIVATE_DOC, PRIVATE_LOG, bodyOf, deletedAcross, isDocument, isHousekeeping, isKeptBack, isMark, isPrivate, move, outside, twinOf } from '../private.js'
import { idOfDoc, insideOf, isIdOfDoc } from './doc.js'
import { KNOWS_ADMIN, compare, idOf, idOfRole, isBeside, isHanded, isNewStool, itemText, versionOf } from './item.js'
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

// What is private lies among what is kept beside the log, and never in the stores of the log itself. So a tab with a version of the app from before there was a
// private space, which sends all it finds in those, can't send any of it, and in one transaction things still move from one to the other all at once or not at all.
const SIDES = ['entries', 'gone', 'unsent']
const read = (t, store, id) => (isPrivate(id) && SIDES.includes(store) ? t.get('kept', `${store} ${id}`).then((it) => it?.value) : t.get(store, id))
const enter = (t, store, row) => (isPrivate(row.id) ? keep(t, `${store} ${row.id}`, row) : t.put(store, row))
const drop = (t, store, id) => (isPrivate(id) ? t.delete('kept', `${store} ${id}`) : t.delete(store, id))
/** The private rows of one of the three in [kept], all rows of that store. */
export const apart = (kept, store) => [...kept].filter((it) => it.id.startsWith(`${store} ${PRIVATE}`)).map((it) => it.value)
/** Whether a row of what is kept beside the log is one that waits for the private room. */
export const isWaiting = (id) => id.startsWith(`unsent ${PRIVATE}`)

export const entry = async (t, id) => (await read(t, 'entries', id))?.entry ?? null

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
  const [row, gone] = await Promise.all([read(t, 'entries', id), read(t, 'gone', id)])
  return row ? { entry: row.entry } : gone ? { gone } : null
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
      enter(t, 'entries', { id, entry: item.entry, ...(item.entry.end === null && /BREAST|SLEEP/.test(item.entry.kind) ? { open: 1 } : {}) })
      drop(t, 'gone', id)
    } else if (item.gone) {
      enter(t, 'gone', item.gone)
      drop(t, 'entries', id)
    } else {
      t.put('people', item.person)
    }
    if (queue) enter(t, 'unsent', { id })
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
  const old = await read(t, 'entries', entry.id)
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
  for (const { id, value } of await t.all('kept')) if (isDoc(id)) t.put('unsent', { id: idOfDoc(value) })
  for (const mine of await pushes(t)) if (mine.on) t.put('unsent', { id: mine.id })
  for (const { item } of await handed(t)) t.put('unsent', { id: idOf(item) })
}

// The documents of js/space.js, each kept as { id, value }, a deleted one with `gone`. In a store that was there before them, so that no older version of the app is shut out
// of this phone's log.
const DOC = 'doc '
export const isDoc = (id) => id.startsWith(DOC)
export const docRow = (topic, id) => `${DOC}${topic} ${id}`
const rowOf = (doc) => docRow(doc.topic, doc.id)

/** As js/space.js gives it out, or null if it is deleted. What is kept is the text that travels. */
export const shown = (doc) => (doc && !doc.gone ? { id: doc.id, type: doc.type, json: insideOf(doc.json), at: doc.at, updatedAt: doc.updatedAt, addedBy: doc.addedBy } : null)

/**
 * Writes the document [id] as [change] makes it from what is there (null if nothing), or deletes it if that gives null. [version]: only if that is still the newest. Null if nothing
 * was written, else { document, before, version }.
 */
export async function writeDoc(t, topic, id, change, version = null) {
  const kept = (await t.get('kept', docRow(topic, id)))?.value ?? null
  if (version !== null && kept?.updatedAt !== version) return null
  const before = shown(kept)
  const next = change(before)
  if (next === before) return null
  if (!(await mayTurn(t, topic, before, next))) {
    if ((await rights(t)).isHelper) return null
    await keepBefore(t, kept)
  }
  const me = (await settings(t)).me || null
  const updatedAt = Math.max(Date.now(), (kept?.updatedAt ?? -1) + 1)
  const doc = next ? { topic, id, type: next.type, at: next.at, json: JSON.stringify(next.json), updatedAt, addedBy: next.addedBy ?? (before ? null : me) } : { topic, id, gone: true, updatedAt }
  await keep(t, docRow(topic, id), doc)
  if (me) t.put('unsent', { id: idOfDoc(doc) })
  return { document: next ? shown(doc) : null, before, version: updatedAt }
}

/** The topic of js/taskbook.js. */
const TASKS = 'tasks'
/** How somebody else's document was before this phone changed or deleted it, for as long as that hasn't been sent. */
const WAS = 'was '

/**
 * Whether someone who can only change their own things may turn the document [before] into [after], both as [shown] gives them out; null is not there. The rules are those of
 * TaskRights in js/tasks.js, as far as they are about writing over something. As Ledger.mayTurn on Android.
 */
async function mayTurn(t, topic, before, after) {
  const { me } = await settings(t)
  const people = await t.all('people')
  const isMine = (person) => Boolean(me && person) && samePerson(me, person, people)
  // Who sees what is for others to say.
  if (topic === TASKS && [before, after].some((it) => it?.type === SEES)) return false
  // One's own animal is one's own, also if somebody else chose it first, and nobody else's is.
  if (topic === FACES) return isMine((before ?? after)?.id)
  if (!before || isMine(before.addedBy)) return true
  if (topic !== TASKS || before.type !== DEED) return false
  const deed = (it) => (it?.type === DEED ? deedOf(it.id, it.at, it.addedBy, it.json) : null)
  const [old, next] = [deed(before), deed(after)]
  if (!old || (after && (next?.did !== old.did || next.task !== old.task))) return false
  // Anyone who does the task ticks its steps, also those that someone else had ticked. With one's own task goes all that was written about it.
  if (old.did === 'ticked' || isMine(old.who)) return true
  const task = shown((await t.get('kept', docRow(topic, old.task)))?.value)
  return !task || isMine(task.addedBy)
}

/** Before [doc] is changed or deleted here, as only someone who can change everything may. This phone may turn out not to be theirs. */
async function keepBefore(t, doc) {
  if (doc && !doc.gone && (await settings(t)).me && !(await t.get('kept', WAS + rowOf(doc)))) await keep(t, WAS + rowOf(doc), doc)
}

/** Whether there is anything to be taken back, in [kept], all rows of that store. */
export const isBefore = (id) => id.startsWith(WAS)

/**
 * For a phone whose person can only change their own things: puts others' documents back to how they were, if it changed them before it had heard of that and hasn't sent it yet.
 * They stay in the queue, so that whatever is newer elsewhere comes back. It is done here, before anything goes out, because no other phone could: what travels doesn't say who
 * wrote a version, only who added the document.
 */
export async function takeBack(t) {
  if (!(await rights(t)).isHelper) return
  for (const { id, value } of (await t.all('kept')).filter((it) => isBefore(it.id))) {
    await keep(t, rowOf(value), value)
    t.put('unsent', { id: idOfDoc(value) })
    t.delete('kept', id)
  }
}

async function receiveDocs(t, theirs) {
  for (const doc of theirs) {
    const mine = (await t.get('kept', rowOf(doc)))?.value
    const order = mine ? compare({ doc }, { doc: mine }) : 1
    if (order > 0) {
      await keep(t, rowOf(doc), doc)
      t.delete('kept', WAS + rowOf(doc))
    }
    if (order < 0) t.put('unsent', { id: idOfDoc(doc) })
  }
}

/** Under what the wish to be reminded of feeds is kept, and the one of when to pump. */
export const PUSH = 'push'
export const PUMP_PUSH = 'push for pumping'
/** And of tasks. */
export const TASK_PUSH = 'push for tasks'
const PUSHES = [PUSH, PUMP_PUSH, TASK_PUSH]

/** Where and when this phone wants to be reminded, or null if it never did. Kept beside the log, so it is in no backup. */
const push = async (t, which) => (await t.get('kept', which))?.value ?? null
const pushes = async (t) => (await Promise.all(PUSHES.map((which) => push(t, which)))).filter(Boolean)

/** Sends [change] of it as a new version. */
export async function savePush(t, change, which = PUSH) {
  const old = await push(t, which)
  const next = { ...old, stoppedThere: false, ...change, updatedAt: Math.max(Date.now(), (old?.updatedAt ?? -1) + 1) }
  await keep(t, which, next)
  t.put('unsent', { id: next.id })
}

/** The other phones' are none of this one's business. Its own comes back changed if someone switched it off on the Android phone. */
async function receivePush(t, theirs) {
  for (const which of theirs.length ? PUSHES : []) {
    const mine = await push(t, which)
    const newest = theirs.filter((it) => it.id === mine?.id).sort((a, b) => a.updatedAt - b.updatedAt).at(-1)
    if (newest && compare({ push: newest }, { push: mine }) > 0) await keep(t, which, { ...newest, stoppedThere: mine.on && !newest.on })
  }
}

/** This phone stops sharing, and nobody else can remind it. */
export async function stopPush(t) {
  for (const which of PUSHES) if ((await push(t, which))?.on) await savePush(t, { on: false }, which)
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

/** For the shared room. */
export async function unsent(t) {
  const items = []
  const within = Boolean(await t.get('kept', SHARE_PRIVATE))
  const ways = new Map((await handed(t)).map(({ item }) => [idOf(item), item]))
  const waiting = await t.ids('unsent')
  const docs = waiting.some(isIdOfDoc) ? new Map((await t.all('kept')).filter((it) => isDoc(it.id)).map(({ value }) => [idOfDoc(value), value])) : new Map()
  const said = new Map((await roles(t)).map((role) => [idOfRole(role), role]))
  const beside = new Map((await adminBook(t)).lines.map(({ item }) => [idOf(item), item]))
  const reminders = new Map((await pushes(t)).map((it) => [it.id, it]))
  for (const id of waiting) {
    const [mine, person] = await Promise.all([here(t, id), t.get('people', id)])
    if (mine && !(within && (await isHeld(t, id, mine)))) items.push(mine)
    if (person) items.push({ person })
    if (reminders.has(id)) items.push({ push: reminders.get(id) })
    if (said.has(id)) items.push({ role: said.get(id) })
    if (beside.has(id)) items.push(beside.get(id))
    if (ways.has(id)) items.push(ways.get(id))
    if (docs.has(id)) items.push({ doc: docs.get(id) })
  }
  return items
}

/**
 * The mark that something has moved to the other side waits until that has arrived there: otherwise a phone lost in between would have taken it along.
 * [mine] is what is here under [id].
 */
async function isHeld(t, id, mine) {
  const twin = twinOf(id)
  return Boolean(mine.gone && twin && (await read(t, 'unsent', twin)) && (await read(t, 'entries', twin)))
}

/** [sent] reached the database. Anything changed again meanwhile stays waiting. */
export async function markSent(t, sent) {
  for (const item of sent) {
    const id = idOf(item)
    const mine = item.push ? (await pushes(t)).filter((it) => it.id === id).map((it) => ({ push: it }))[0]
      : item.role ? (await roles(t)).filter((r) => idOfRole(r) === id).map((role) => ({ role }))[0]
      : isHanded(item) ? (await handed(t)).find((it) => idOf(it.item) === id)?.item
      : item.doc ? await t.get('kept', rowOf(item.doc)).then((row) => row && { doc: row.value })
      : item.claim || item.phone ? (await adminBook(t)).lines.find((it) => idOf(it.item) === id)?.item
      : item.person ? await t.get('people', id).then((person) => person && { person }) : await here(t, id)
    if (mine && compare(mine, item) === 0) {
      drop(t, 'unsent', id)
      if (item.doc) t.delete('kept', WAS + rowOf(item.doc))
    }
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
  // Whatever claims to be private has no business in the shared log.
  const items = all.filter((item) => !isBeside(item) && !isPrivate((item.entry ?? item.gone)?.id ?? ''))
  // Something typed a moment ago is newer than what is arriving, not older. A helper's phone has no say in it.
  if ((await rights(t)).mayManage) await saveBabyDetails(t)
  await receiveRoles(t, all.filter((item) => item.role).map((item) => item.role))
  await receiveAdmin(t, all.filter((item) => item.claim || item.phone))
  await receiveHanded(t, all.filter(isHanded))
  await receiveDocs(t, all.filter((item) => item.doc).map((item) => item.doc))
  return take(t, items)
}

/** The same for what came from the private room. Nothing else is taken from there. */
export async function receivePrivate(t, all) {
  await identify(t)
  return take(t, all.filter((item) => (item.entry ? isPrivate(item.entry.id) && item.entry.kind === 'NOTE' : item.gone && isPrivate(item.gone.id))))
}

async function take(t, items) {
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
    if (order < 0) enter(t, 'unsent', { id })
  }
  if (!newer.length) return []
  // Whoever sent it has it, and so does the database: no need to send it back.
  await write(t, newer, false)
  await takeBabyDetails(t, newer)
  const after = new Map()
  for (const item of newer) if (!item.person && !(await hasMoved(t, idOf(item), before.get(idOf(item))))) after.set(idOf(item), item)
  for (const item of await settleTimers(t)) after.set(idOf(item), item)
  const moved = await sortPumping(t, newer.filter((item) => !item.person).map(idOf))
  return [...after]
    .map(([id, item]) => ({ id, before: before.get(id) ?? null, after: moved.has(id) ? moved.get(id) : (item.entry ?? null), version: versionOf(item) }))
    .filter((c) => c.before || c.after)
}

/** Whether what arrived about [id] only says that it moved, into the private space or out of it: nobody did anything then. */
async function hasMoved(t, id, before) {
  const twin = twinOf(id)
  if (!twin) return false
  const now = await entry(t, id)
  if (!now) return Boolean(before) && isMark(before.updatedAt, (await read(t, 'gone', id))?.at)
  const other = await entry(t, twin)
  return (!before && Boolean(await read(t, 'gone', twin))) || Boolean(other && other.note === now.note && other.start === now.start)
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

// The private space: js/privately.js. Its room is kept as the shared one's is, under a name of its own.

export const SHARE_PRIVATE = 'private share'
/** The document that says whether pumping is in there. */
export const PUMPING = '_pumping'

/** What [id] is called now, if it has moved into the private space or out of it since. */
export async function idNow(t, id) {
  const twin = twinOf(id)
  return !(await read(t, 'entries', id)) && twin && (await read(t, 'entries', twin)) ? twin : id
}

/** Whether pumping is only for those in the private space, or null if this phone can't say: then all stays where it is. */
async function keepsPumping(t) {
  if (!(await t.get('kept', SHARE_PRIVATE))) return null
  const said = await entry(t, PRIVATE_DOC + PUMPING)
  const only = said && bodyOf(said)?.only
  return typeof only === 'boolean' ? only : null
}

/** [it] as it is to be saved: under the id it has now, or if it is new and about pumping, private from the start, so that not even that it was there shows in the shared log. */
export async function placed(t, it) {
  const id = await idNow(t, it.id)
  const isNew = !(await read(t, 'entries', id))
  return { ...it, id: isNew && !isPrivate(id) && isKeptBack(it) && (await keepsPumping(t)) ? twinOf(id) : id }
}

/**
 * Puts pumping where it belongs. Only looks at what has [ids], if they are given and what was said about it isn't among them. Returns what has moved: a Map from
 * the id it had to the entry it is now, or null if it turned out to be deleted.
 */
export async function sortPumping(t, ids = null) {
  const moved = new Map()
  const only = await keepsPumping(t)
  if (only === null) return moved
  let all = new Set((ids ?? []).filter((id) => !isDocument(id)).map(outside))
  if (!ids || ids.includes(PRIVATE_DOC + PUMPING)) {
    const kept = await t.all('kept')
    const inside = [...apart(kept, 'entries'), ...apart(kept, 'gone')].map((row) => row.id).filter((id) => !isDocument(id))
    all = new Set([...inside.map(outside), ...(await t.all('entries')).filter((row) => isKeptBack(row.entry)).map((row) => row.id)])
  }
  for (const base of all) {
    const [from, to] = only ? [base, PRIVATE_LOG + base] : [PRIVATE_LOG + base, base]
    const row = await entry(t, from)
    if (row && (!only || isKeptBack(row))) {
      const [there, thereGone] = [await entry(t, to), await read(t, 'gone', to)]
      const done = move(row.updatedAt, there?.updatedAt ?? null, thereGone?.at ?? null)
      const now = done.to === null ? there : { ...row, id: to, updatedAt: done.to }
      await write(t, [...(done.to === null ? [] : [{ entry: now }]), { gone: { id: from, at: done.fromGone } }])
      moved.set(from, now)
    }
    const now = await entry(t, to)
    const at = now && deletedAcross(now.updatedAt, (await read(t, 'gone', from))?.at)
    if (at) {
      await write(t, [{ gone: { id: to, at } }])
      moved.set(to, null)
    }
  }
  return moved
}

/** Everything private waits for the room this phone is about to go to. */
export async function queueAllPrivate(t) {
  const kept = await t.all('kept')
  for (const store of ['entries', 'gone']) for (const { id } of apart(kept, store)) enter(t, 'unsent', { id })
}

/** For the private room. */
export async function unsentPrivate(t) {
  const items = []
  for (const { id } of apart(await t.all('kept'), 'unsent')) {
    const mine = await here(t, id)
    if (mine && !(await isHeld(t, id, mine))) items.push(mine)
  }
  return items
}

/**
 * What was known of who is in goes without a trace, for another private space has its own. As a deletion like others it would go there too.
 * [goingAlong] with the others from one to the next: whether pumping is kept back is still known, or something logged in between would be in everyone's log for a moment.
 */
export async function forgetHousekeeping(t, goingAlong = false) {
  const kept = await t.all('kept')
  for (const store of SIDES) for (const { id } of apart(kept, store)) if (isHousekeeping(id) && !(goingAlong && id === PRIVATE_DOC + PUMPING)) drop(t, store, id)
}

/** Several documents at once: [rows] is a list of [id, entry], or null instead of the entry to delete it. What is the same already isn't touched. */
export async function putDocuments(t, rows) {
  for (const [id, row] of rows) {
    const old = await entry(t, PRIVATE_DOC + id)
    if (!row) {
      if (old) await remove(t, PRIVATE_DOC + id)
    } else if (old?.note !== row.note) await save(t, row)
  }
}

/**
 * Writes the document [id] as [make] makes it from what is there (null if nothing is), or deletes it if that gives null. [version]: only if that is still the
 * newest. Null if nothing was written, else { before, after, version }.
 */
export async function writeDocument(t, id, make, version = null) {
  const full = PRIVATE_DOC + id
  const old = await entry(t, full)
  if (version !== null && (old?.updatedAt ?? (await read(t, 'gone', full))?.at) !== version) return null
  const next = make(old)
  if (next === old) return null
  if (!next) return { before: old, after: null, version: (await remove(t, full)).at }
  const after = await save(t, next)
  return { before: old, after, version: after.updatedAt }
}

// How the private space is shared out, as far as the shared log says (handed.js): [{ item: { device } or { grant }, since, first }], kept like the roles, so it goes
// when sharing stops or the log moves. [since]: when this phone first heard of that key, and [first] the first key it heard of for that phone.
export const HANDED = 'handed'
const handed = async (t) => (await t.get('kept', HANDED))?.value ?? []

const withHanded = (lines, item) => {
  const old = lines.find((it) => idOf(it.item) === idOf(item))
  const same = old && old.item.device?.key === item.device?.key
  return [...lines.filter((it) => it !== old), { item, since: same ? old.since : Date.now(), first: old?.first || (item.device?.key ?? '') }]
}

async function receiveHanded(t, theirs) {
  if (!theirs.length) return
  const before = await handed(t)
  let lines = before
  for (const item of theirs) {
    const mine = lines.find((it) => idOf(it.item) === idOf(item))
    const order = mine ? compare(item, mine.item) : 1
    if (order > 0) lines = withHanded(lines, item)
    if (order < 0) t.put('unsent', { id: idOf(item) })
  }
  if (lines !== before) await keep(t, HANDED, lines)
}

/** Says [item], unless something as new has been said about it since. False if so. */
export async function sayHanded(t, item) {
  const lines = await handed(t)
  const mine = lines.find((it) => idOf(it.item) === idOf(item))
  if (mine && versionOf(mine.item) >= versionOf(item)) return false
  await keep(t, HANDED, withHanded(lines, item))
  t.put('unsent', { id: idOf(item) })
  return true
}

/** What this phone still has to say about itself, [phone]: once, or again if someone else has said something different since. Null if nothing. */
export function dueDevice(lines, me, phone) {
  if (!me || !phone) return null
  const known = lines?.find(({ item }) => item.device?.id === phone.id)?.item.device
  return known?.person === me && known.key === phone.pair.public ? null : { device: { id: phone.id, person: me, key: phone.pair.public, updatedAt: Math.max(Date.now(), (known?.updatedAt ?? 0) + 1) } }
}

/** For another log, or none. */
export async function resetHanded(t) {
  for (const { item } of await handed(t)) t.delete('unsent', idOf(item))
  t.delete('kept', HANDED)
}
