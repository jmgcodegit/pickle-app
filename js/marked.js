/**
 * What an ordinary note means if its text begins with a marker: something to ask, the same answered, a visit, or that she pumped or means to (pump.js). So it is shared, backed up and can be read by
 * every version of the app. Exactly as in the Android app (domain/MarkedNotes.kt), whose own examples are in test/marked-cases.json. Pure, like domain.js.
 *
 * @typedef {import('./format.js').Entry} Entry
 * @typedef {{ type: 'question', text: string, answered: boolean, answer: string|null }} Question  An answer can also belong to an open one, whose tick was taken away again.
 * @typedef {{ type: 'visit', who: string, more: string|null }} Visit
 * @typedef {Question|Visit|import('./pump.js').Pumped|import('./pump.js').PumpPlan} Marked
 */
import { DAY, HOUR } from './format.js'
import { dayWindow } from './domain.js'
import { pumpNote, pumpWords, readPumpPlan, readPumped } from './pump.js'

/** Who there is to choose from. Anyone else can be typed. */
export const VISITORS = ['Midwife', 'Health visitor', 'GP', 'Hospital']

const trim = (text) => text.replace(/^[ \t\r\n\u00A0]+/, '').replace(/[ \t\r\n\u00A0]+$/, '')
/** What follows the marker and its colon, if this begins with them, else null. */
const after = (text, marker) => {
  const found = new RegExp(`^[ \\t\\r\\n\\u00A0]*${marker}[ \\t\\u00A0]*:`, 'i').exec(text)
  return found && text.slice(found[0].length)
}

/** Null for any other note, and for a marker with nothing after it. Only "Pumped:" says something by itself. @param {string|null|undefined} note @returns {Marked|null} */
export function readMarked(note) {
  const text = trim((note ?? '').replaceAll('\r\n', '\n').replaceAll('\r', '\n'))
  const pumped = after(text, 'Pumped')
  if (pumped !== null) return readPumped(pumped.split('\n')[0], pumped.split('\n').slice(1).join('\n'))
  const plan = after(text, 'Pumping plan')
  if (plan !== null) return plan.includes('\n') ? null : readPumpPlan(plan)
  const came = after(text, 'Visit')
  if (came !== null) {
    const [first, ...more] = came.split('\n')
    return trim(first) ? { type: 'visit', who: trim(first), more: trim(more.join('\n')) || null } : null
  }
  const open = after(text, 'Question')
  const lines = (open ?? after(text, 'Answered'))?.split('\n')
  if (!lines) return null
  const at = lines.findIndex((it, i) => i > 0 && after(it, 'Answer') !== null)
  const asked = trim((at < 0 ? lines : lines.slice(0, at)).join('\n'))
  const answer = at < 0 ? '' : trim([after(lines[at], 'Answer'), ...lines.slice(at + 1)].join('\n'))
  return asked ? { type: 'question', text: asked, answered: open === null, answer: answer || null } : null
}

const isAboutPumping = (it) => it.type === 'pumped' || it.type === 'pumpPlan'
const answerLine = (it) => (it.answer === null ? '' : `\nAnswer: ${it.answer}`)
/** Without the marker, for wherever an icon or a heading already says what it is. @param {Marked} it */
export const wordsOf = (it) => isAboutPumping(it) ? pumpWords(it) : it.type === 'question' ? it.text + answerLine(it) : it.who + (it.more === null ? '' : `\n${it.more}`)
/** As it is kept in the note. @param {Marked} it */
export const asNote = (it) => isAboutPumping(it) ? pumpNote(it) : `${it.type === 'visit' ? 'Visit' : it.answered ? 'Answered' : 'Question'}: ${wordsOf(it)}`

export const newQuestion = (/** @type {string} */ text) => asNote({ type: 'question', text: trim(text), answered: false, answer: null })
export const newVisit = (/** @type {string} */ who) => asNote({ type: 'visit', who: trim(who), more: null })

const known = new WeakMap()
/** Entries are never changed, so each is read once. */
export function markedOf(/** @type {Entry} */ e) {
  if (e.kind !== 'NOTE') return null
  if (!known.has(e)) known.set(e, readMarked(e.note))
  return known.get(e)
}
export const questionOf = (/** @type {Entry} */ e) => { const it = markedOf(e); return it?.type === 'question' ? it : null }
export const visitOf = (/** @type {Entry} */ e) => { const it = markedOf(e); return it?.type === 'visit' ? it : null }

/** Ticked or not. Anything else stays as it is, in case it was changed on the other phone meanwhile. For changeEntry. @param {boolean} yes @returns {(e: Entry) => Entry} */
export const ticked = (yes) => (e) => { const it = questionOf(e); return it ? { ...e, note: asNote({ ...it, answered: yes }) } : e }
/** Whoever writes an answer down has asked. Without one the tick stays as it was. For changeEntry. @param {string} text @returns {(e: Entry) => Entry} */
export const answeredWith = (text) => (e) => {
  const it = questionOf(e)
  const answer = trim(text) || null
  return it ? { ...e, note: asNote({ ...it, answered: it.answered || answer !== null, answer }) } : e
}

const byStart = (a, b) => a.start - b.start || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
/** All questions there are: open ones first, in the order they were thought of, then the answered ones, latest first. @param {Entry[]} entries */
export function questions(entries) {
  const all = entries.filter(questionOf).sort(byStart)
  return [...all.filter((e) => !questionOf(e).answered), ...all.filter((e) => questionOf(e).answered).reverse()]
}

/** Someone who came this recently may still be here, and wants to know what was before that. */
const STILL_HERE = 3 * HOUR
const LONGEST_AGO = 14 * DAY

/** From when the page for a visit counts, and why: the last visit, or else the birth. Null if that is more than 14 days ago or not known: then the page is
 * about 14 days. @param {Entry[]} entries @param {import('./format.js').Baby} baby @param {number} now @returns {{ at: number, visit: Visit|null }|null} */
export function visitStart(entries, baby, now) {
  const last = entries.filter((e) => e.start <= now - STILL_HERE && visitOf(e)).sort(byStart).at(-1)
  const start = last ? { at: last.start, visit: visitOf(last) } : baby.born ? { at: dayWindow(baby.born).from, visit: null } : null
  return start && start.at <= now && start.at > now - LONGEST_AGO ? start : null
}
