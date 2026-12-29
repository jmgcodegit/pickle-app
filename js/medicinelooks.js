/**
 * A picture for each medicine, so that it is known at a glance: one of LOOK_ART in one of LOOK_COLOURS. Somebody chose it, and then it is in the medicine's document, or it is worked out
 * from what was typed and is the same on every phone. It never says what a medicine is for: nothing here knows any. As in the Android app (domain/MedicineLooks.kt), by the same cases. Pure.
 *
 * @typedef {{ picture: string, colour: string }} Look
 */
import { LOOK_ART, LOOK_COLOURS } from './medicineart.js'

/** @typedef {import('./medicines.js').Medicine} Medicine */

/** Given out in this order, so that the first few are far from each other for everybody's eyes. */
const GIVEN = ['blue', 'orange', 'green', 'purple', 'yellow', 'teal', 'red', 'brown', 'rose', 'white']
/** What is typed for a medicine's kind, and the picture for it. Of several in one line the first here counts: a liquid capsule is a capsule. */
const KINDS = [['capsule', 'capsule'], ['sachet', 'sachet'], ['powder', 'sachet'], ['liquid', 'bottle'], ['syrup', 'bottle'], ['cream', 'tube'], ['injection', 'needle'], ['inhaler', 'puffer'], ['tablet', 'round']]

const has = (all, name) => typeof name === 'string' && Object.hasOwn(all, name)
/** What was chosen, as it is in a document. Null if nobody has, or if this version doesn't know the picture or the colour. @returns {Look|null} */
export const lookFrom = (json) => (has(LOOK_ART, json?.picture) && has(LOOK_COLOURS, json?.colour) ? { picture: json.picture, colour: json.colour } : null)
export const isSameLook = (/** @type {Look|null} */ a, /** @type {Look|null} */ b) => a?.picture === b?.picture && a?.colour === b?.colour
/** For the document, over what is there: what this version doesn't know stays until somebody chooses another. */
export const lookJson = (/** @type {Look|null} */ look, before) => (isSameLook(look, lookFrom(before)) ? before ?? undefined : look ? { ...(typeof before === 'object' && !Array.isArray(before) ? before : {}), ...look } : undefined)

const kindIn = (text) => { const words = text.toLowerCase().split(/[^a-z]+/); return KINDS.find(([kind]) => words.includes(kind) || words.includes(`${kind}s`))?.[1] }

/** Everybody's picture, by id. [medicines] are all there are, put away or not, in the order in which they were added. @returns {Map<string, Look>} */
export function looksOf(/** @type {Medicine[]} */ medicines) {
  const count = new Map(GIVEN.map((it) => [it, 0]))
  const more = (colour) => count.set(colour, count.get(colour) + 1)
  for (const { look } of medicines) if (look) more(look.colour)
  return new Map(medicines.map((it) => {
    if (it.look) return [it.id, it.look]
    const colour = GIVEN.reduce((a, b) => (count.get(b) < count.get(a) ? b : a))
    more(colour)
    return [it.id, { picture: kindIn(it.strength) ?? kindIn(it.amount) ?? kindIn(it.name) ?? 'round', colour }]
  }))
}

/** Another one that has the same picture in the same colour if [medicine] has its look, but for those in [away], a set of ids. It isn't forbidden, only said. @returns {Medicine|null} */
export function sameLook(/** @type {Medicine} */ medicine, /** @type {Medicine[]} */ medicines, away = new Set()) {
  const all = medicines.some((it) => it.id === medicine.id) ? medicines.map((it) => (it.id === medicine.id ? medicine : it)) : [...medicines, medicine]
  const looks = looksOf(all)
  return all.find((it) => it.id !== medicine.id && !away.has(it.id) && isSameLook(looks.get(it.id), looks.get(medicine.id))) ?? null
}

/** "blue shield", "two blue tablets". */
export const lookWords = (/** @type {Look} */ { picture, colour }) => (picture === 'two' ? `two ${colour} tablets` : `${colour} ${LOOK_ART[picture].name.toLowerCase()}`)

/** As it is written in a list: "blue shield". Null if it isn't one of them in one of the colours. @returns {Look|null} */
export function lookNamed(/** @type {string} */ text) {
  const words = text.toLowerCase().split(/[\s,.]+/).filter((it) => it && it !== 'a' && it !== 'an')
  const at = words.findIndex((it) => has(LOOK_COLOURS, it))
  const name = words.toSpliced(at, 1).join(' ')
  const picture = Object.keys(LOOK_ART).find((it) => LOOK_ART[it].name.toLowerCase() === name)
  return at >= 0 && picture ? { picture, colour: words[at] } : null
}
