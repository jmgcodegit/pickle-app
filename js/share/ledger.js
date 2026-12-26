import { compare, idOf, versionOf } from './item.js'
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

/** Queues everything for a log this phone is joining. The baby's details here give way to the other phone's. */
export async function begin(t) {
  await identify(t)
  for (const id of BABY_DETAILS) {
    t.delete('people', id)
    t.delete('unsent', id)
  }
  await write(t, details(await settings(t)).map(([id, text]) => ({ person: { id, name: text, updatedAt: 1 } })))
  await queueAll(t)
}

export async function queueAll(t) {
  for (const store of ['entries', 'gone', 'people']) for (const id of await t.ids(store)) t.put('unsent', { id })
}

export async function unsent(t) {
  const items = []
  for (const id of await t.ids('unsent')) {
    const [mine, person] = await Promise.all([here(t, id), t.get('people', id)])
    if (mine) items.push(mine)
    if (person) items.push({ person })
  }
  return items
}

/** [sent] reached the database. Anything changed again meanwhile stays waiting. */
export async function markSent(t, sent) {
  for (const item of sent) {
    const id = idOf(item)
    const mine = item.person ? await t.get('people', id).then((person) => person && { person }) : await here(t, id)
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

/**
 * Takes in what the other phone sent. Older versions never replace newer ones; if this phone's is newer, it is queued to be sent again.
 * Returns what that changed: { id, before, after, version } for each entry, with null for the one before if it is new here, or after if it was deleted.
 */
export async function receive(t, items) {
  await identify(t)
  // Something typed a moment ago is newer than what is arriving, not older.
  await saveBabyDetails(t)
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
    const order = mine ? compare(item, mine) : 1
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
