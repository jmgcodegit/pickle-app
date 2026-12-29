// One of the small documents of js/space.js, as it travels in the shared room, at the place "item doc-<topic>-<id>":
//
//   {"doc":{"topic":"tasks","id":"...","type":"deed","at":ms,"json":"{...}","updatedAt":ms,"addedBy":person}}   addedBy is left out if nobody knows
//   {"doc":{"topic":"tasks","id":"...","gone":true,"updatedAt":ms}}                                             deleted, in the same place, so that it counts like any newer version
//
// The JSON is a text within the text, so that every phone passes on to the letter what a later version wrote. Of two versions the newest counts, and at the same moment the one
// whose whole text is greater. Versions before 1.2.14 skip it, as they skip any kind that they don't know.
//
// This is a PROPOSAL (docs/web/TASKS_WEB.md): on 28 December 2026 the Android app had no form for this yet. If it comes to another one, this file is all that has to change, and
// test/doc-cases.json, which holds both to it.
export const idOfDoc = (doc) => `doc-${doc.topic}-${doc.id}`
export const isIdOfDoc = (id) => id.startsWith('doc-')
export const plainDoc = ({ topic, id, type, json, at, updatedAt, addedBy, gone }) => (gone ? { topic, id, gone: true, updatedAt } : { topic, id, type, at, json, updatedAt, addedBy: addedBy ?? undefined })

const NAME = /^[A-Za-z0-9.:-][A-Za-z0-9.:_-]{0,79}$/
const TYPE = /^[a-z]{1,20}$/
const LATEST = 4_102_444_800_000
const LONGEST = 100_000
const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value)
const isTime = (value) => Number.isInteger(value) && value >= 0 && value <= LATEST

/** What is in one, a new copy each time, or null if that is no object. */
export function insideOf(json) {
  try {
    const inside = JSON.parse(json)
    return isObject(inside) ? inside : null
  } catch {
    return null
  }
}

/** Null if it makes no sense. */
export function readDoc(doc) {
  if (!isObject(doc) || !TYPE.test(doc.topic) || !NAME.test(doc.id) || !isTime(doc.updatedAt)) return null
  const { topic, id, type, at, json, updatedAt, addedBy = null } = doc
  if (doc.gone === true) return { topic, id, gone: true, updatedAt }
  if (!TYPE.test(type) || !isTime(at) || typeof json !== 'string' || json.length > LONGEST || !insideOf(json)) return null
  return addedBy === null || (typeof addedBy === 'string' && addedBy.length <= 100) ? { topic, id, type, at, json, updatedAt, addedBy } : null
}
