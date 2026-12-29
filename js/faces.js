/**
 * Everybody's animal, in place of a letter: who has which. As in the Android app (domain/Faces.kt); shared cases: test/faces/cases.json. What was chosen travels as a small document
 * (js/space.js) with the topic "faces": the person's id is its id, and json { v, animal, colour }. The drawings are in js/animals.js.
 */
import { animals, colours } from './animals.js'

/** @typedef {{ animal: string, colour: string }} Face */

export const FACES = 'faces'
export const FACE = 'face'

/** What a person can be, in the order of the page. Pickle, and the colour behind her, are the baby's only. */
export const ANIMALS = Object.keys(animals).filter((it) => it !== 'pickle')
export const COLOURS = Object.keys(colours).filter((it) => it !== 'pink')
/** Given out in this order. The elephants aren't: two are for the parents, and the one with the scarf has to be chosen. */
export const GIVEN = ANIMALS.filter((it) => !it.endsWith('-elephant'))

const own = (animal) => ({ animal, colour: animals[animal].colour })
const PARENTS = { mum: 'mummy-elephant', mummy: 'mummy-elephant', mama: 'mummy-elephant', dad: 'daddy-elephant', daddy: 'daddy-elephant', papa: 'daddy-elephant' }
const byName = (name) => name.toLowerCase().match(/[\p{L}\p{M}\p{Nd}'’]+/gu)?.filter((it) => Object.hasOwn(PARENTS, it)).map((it) => own(PARENTS[it]))[0] ?? null
const order = (a, b) => (a < b ? -1 : a > b ? 1 : 0)
const last = (all, compare) => all.reduce((a, b) => (compare(a, b) <= 0 ? b : a))

/** What a document says, or null if this version doesn't know the animal. If it is only the colour, the animal has its own. @returns {Face|null} */
export function faceFrom(json) {
  const { animal, colour } = json ?? {}
  return ANIMALS.includes(animal) ? { animal, colour: COLOURS.includes(colour) ? colour : own(animal).colour } : null
}
/** What is in one. A field that a later version wrote stays. */
export const facePaper = ({ animal, colour }, before = null) => ({ ...before, v: 1, animal, colour })

/** Of all that was chosen for somebody, by all the [ids] they have had, the document that counts, or null. */
export function newestOf(ids, documents) {
  const theirs = documents.filter((it) => ids.includes(it.id))
  return theirs.length ? last(theirs, (a, b) => a.updatedAt - b.updatedAt || order(a.id, b.id)) : null
}

/**
 * Who has which, by id, the same on every phone: what they chose last, else the parents' own, by name, else the first animal that the fewest have, in the order in which they said their name.
 * Someone with a new phone has a new id, and is still the same person, by their name. isChosen: they did, or somebody did for them.
 * @param {Iterable<{ id: string, name: string, updatedAt?: number }>} people @param {{ id: string, json: object|null, updatedAt: number }[]} documents of the topic
 * @returns {Map<string, Face & { isChosen: boolean }>}
 */
export function facesOf(people, documents) {
  const groups = [...Map.groupBy([...people].filter((it) => it.name.trim()).sort((a, b) => order(a.id, b.id)), (it) => it.name.trim().toLowerCase()).values()]
  const said = (it) => it.updatedAt ?? 0
  const faces = groups.map((group) => {
    const chosen = faceFrom(newestOf(group.map((it) => it.id), documents)?.json)
    return chosen ? { ...chosen, isChosen: true } : byName(last(group, (a, b) => said(a) - said(b)).name)
  })
  const first = (group) => Math.min(...group.map(said))
  const without = groups.map((group, i) => ({ group, i })).filter(({ i }) => !faces[i]).sort((a, b) => first(a.group) - first(b.group) || order(a.group[0].id, b.group[0].id))
  for (const { i } of without) {
    const having = (animal) => faces.filter((it) => it?.animal === animal).length
    faces[i] = own(GIVEN.reduce((a, b) => (having(b) < having(a) ? b : a)))
  }
  return new Map(groups.flatMap((group, i) => group.map(({ id }) => [id, { isChosen: false, ...faces[i] }])))
}
