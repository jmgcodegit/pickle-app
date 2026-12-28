import { Rights } from '../rights.js'
import { compare, idOf, idOfRole, isNewStool, itemText, versionOf } from './item.js'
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
  const mine = await push(t)
  if (mine?.on) t.put('unsent', { id: mine.id })
}

/** Where and when this phone wants to be reminded, or null if it never did. Kept beside the log, so it is in no backup. */
const push = async (t) => (await t.get('kept', 'push'))?.value ?? null

/** Sends [change] of it as a new version. */
export async function savePush(t, change) {
  const old = await push(t)
  const next = { ...old, stoppedThere: false, ...change, updatedAt: Math.max(Date.now(), (old?.updatedAt ?? -1) + 1) }
  await keep(t, 'push', next)
  t.put('unsent', { id: next.id })
}

/** The other phones' are none of this one's business. Its own comes back changed if someone switched it off on the Android phone. */
async function receivePush(t, theirs) {
  const mine = theirs.length ? await push(t) : null
  const newest = theirs.filter((it) => it.id === mine?.id).sort((a, b) => a.updatedAt - b.updatedAt).at(-1)
  if (newest && compare({ push: newest }, { push: mine }) > 0) await keep(t, 'push', { ...newest, stoppedThere: mine.on && !newest.on })
}

/** This phone stops sharing, and nobody else can remind it. */
export async function stopPush(t) {
  if ((await push(t))?.on) await savePush(t, { on: false })
}

/** What was said about who may do what: the newest for each person. Kept beside the family, so it goes when sharing stops. */
export const roles = async (t) => (await t.get('kept', 'roles'))?.value ?? []
export const rights = async (t) => Rights.of(await roles(t), (await settings(t)).me || null)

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

export async function unsent(t) {
  const items = []
  const said = new Map((await roles(t)).map((role) => [idOfRole(role), role]))
  const reminders = await push(t)
  for (const id of await t.ids('unsent')) {
    const [mine, person] = await Promise.all([here(t, id), t.get('people', id)])
    if (mine) items.push(mine)
    if (person) items.push({ person })
    if (id === reminders?.id) items.push({ push: reminders })
    if (said.has(id)) items.push({ role: said.get(id) })
  }
  return items
}

/** [sent] reached the database. Anything changed again meanwhile stays waiting. */
export async function markSent(t, sent) {
  for (const item of sent) {
    const id = idOf(item)
    const mine = item.push ? { push: await push(t) } : item.role ? (await roles(t)).filter((r) => idOfRole(r) === id).map((role) => ({ role }))[0] : item.person ? await t.get('people', id).then((person) => person && { person }) : await here(t, id)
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
  const items = all.filter((item) => !item.push && !item.role)
  // Something typed a moment ago is newer than what is arriving, not older. A helper's phone has no say in it.
  if ((await rights(t)).mayManage) await saveBabyDetails(t)
  await receiveRoles(t, all.filter((item) => item.role).map((item) => item.role))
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
