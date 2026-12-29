/**
 * What is in the fields while a medicine is typed in or changed, and what comes of it. Numbers are as typed, and empty until somebody types one: the app never fills in an amount, a gap or a
 * most. As in the Android app (Draft in ui/medicines/MedicineEditor.kt). Pure, like js/medicines.js.
 *
 * @typedef {{ name: string, strength: string, amount: string, note: string, why: string, toldBy: string, how: 'times'|'every'|'needed'|null, times: Object<number, string>,
 *   which: 'daily'|'days'|'each', days: number[], each: string, hours: string, most: string, start: 'now'|'day'|'after', startDay: string|null, after: string|null,
 *   end: 'open'|'days'|'date'|'box', lasts: string, lastDay: string|null, count: string, takes: string, apart: Object<string, string>, look: import('./medicinelooks.js').Look|null }} Draft
 *   times: words for each, by its minute, or ''. apart: hours, by the other's id.
 */
import { addDays, dateOf, momentOf } from './format.js'
import { LONGEST_COURSE, LONGEST_GAP, MOST_DAYS_BETWEEN, MOST_IN_BOX, MOST_TIMES, before as earlierWith, daysAfter, planned, zoneHere } from './medicines.js'

/** @typedef {import('./medicines.js').Medicine} Medicine @typedef {import('./medicines.js').Dose} Dose */

/** @type {Draft} */
export const EMPTY = Object.freeze({
  name: '', strength: '', amount: '', note: '', why: '', toldBy: '', how: null, times: {}, which: 'daily', days: [], each: '', hours: '', most: '',
  start: 'now', startDay: null, after: null, end: 'open', lasts: '', lastDay: null, count: '', takes: '', apart: {}, look: null,
})

const number = (text) => { const clean = text.trim().replace(',', '.'); const value = /^(\d+\.?\d*|\.\d+)$/.test(clean) ? Number(clean) : 0; return value > 0 && value <= MOST_IN_BOX ? value : null }
const whole = (text, most) => { const value = /^\d+$/.test(text.trim()) ? Number(text) : 0; return value >= 1 && value <= most ? value : null }
/** "4", "4.5" and "4:30" hours as minutes. */
function minutes(text) {
  const clock = /^(\d+):([0-5]?\d)$/.exec(text.trim())
  const value = clock ? Number(clock[1]) * 60 + Number(clock[2]) : Math.floor((number(text) ?? 0) * 60 + 0.5)
  return value >= 1 && value <= LONGEST_GAP ? value : null
}
const hoursTyped = (it) => (it % 60 === 0 ? String(it / 60) : `${Math.floor(it / 60)}:${String(it % 60).padStart(2, '0')}`)
const isTyped = (text) => text.trim() !== ''

/** What is still missing, in words, or null. */
export function missingIn(/** @type {Draft} */ it) {
  if (!isTyped(it.name)) return 'Its name is missing.'
  if (!it.how) return 'When to take it is missing.'
  if (it.how === 'times') {
    if (!Object.keys(it.times).length) return 'Add at least one time.'
    if (it.which === 'days' && !it.days.length) return 'Choose the days.'
    if (it.which === 'each' && whole(it.each, MOST_DAYS_BETWEEN) === null) return 'Every how many days?'
  }
  if (it.how === 'every' && minutes(it.hours) === null) return 'Every how many hours?'
  if (it.how === 'needed') {
    if (isTyped(it.hours) && minutes(it.hours) === null) return 'The hours apart can\'t be read.'
    if (isTyped(it.most) && whole(it.most, MOST_TIMES) === null) return 'How many times at most can\'t be read.'
  }
  if (it.start === 'day' && !it.startDay) return 'Choose the day it starts.'
  if (it.start === 'after' && !it.after) return 'Choose which one it follows.'
  if (it.end === 'days' && whole(it.lasts, LONGEST_COURSE) === null) return 'After how many days does it end?'
  if (it.end === 'date' && !it.lastDay) return 'Choose its last day.'
  if (it.end === 'date' && it.start === 'day' && it.lastDay < it.startDay) return 'Its last day is before it starts.'
  if (it.end === 'box' && (number(it.count) === null || number(it.takes) === null)) return 'How many are in the box, and how many go each time?'
  if ([it.count, it.takes].some((text) => isTyped(text) && number(text) === null)) return 'The numbers for the box can\'t be read.'
  if (isTyped(it.count) !== isTyped(it.takes)) return 'To count them down it takes both: how many are in the box, and how many go each time.'
  return Object.values(it.apart).some((text) => minutes(text) === null) ? 'How many hours apart?' : null
}

/** @returns {import('./medicines.js').Plan} */
function planOf(it, now) {
  if (it.how === 'every') return { how: 'every', minutes: minutes(it.hours) }
  if (it.how === 'needed') return { how: 'needed', gap: minutes(it.hours), most: whole(it.most, MOST_TIMES) }
  const times = Object.keys(it.times).map(Number).sort((a, b) => a - b)
  const each = it.which === 'each' ? whole(it.each, MOST_DAYS_BETWEEN) : 1
  // Every second day begins with the first day on which there is still a time to come.
  const clock = new Date(now)
  const isToday = times.some((one) => one >= clock.getHours() * 60 + clock.getMinutes())
  const first = it.start === 'day' ? it.startDay : addDays(dateOf(now), isToday ? 0 : 1)
  return { how: 'times', times, days: it.which === 'days' && it.days.length < 7 ? [...it.days].sort((a, b) => a - b) : [], each, first: each > 1 ? first : null, parts: Object.fromEntries(Object.entries(it.times).filter(([, part]) => isTyped(part))) }
}

const picks = (it, fields) => JSON.stringify(fields.map((field) => (field === 'days' ? [...it.days].sort() : it[field])))
const START = ['start', 'startDay', 'after']

/** Only once nothing is missing. Written over [before], if there is one, so that what was logged keeps its times. @returns {Medicine} */
export function medicineOf(/** @type {Draft} */ it, /** @type {Medicine|null} */ before, /** @type {Dose[]} */ doses, /** @type {number} */ now) {
  const began = before && draftOf(before)
  const same = (...fields) => Boolean(began) && picks(it, fields) === picks(began, fields)
  const base = before ?? { id: crypto.randomUUID(), from: now, since: now, until: null, checkedAt: 0, checkedBy: '', stopped: null, archived: null, moved: {}, earlier: [], plan: planOf(it, now) }
  const next = !before || same('how', 'times', 'which', 'days', 'each', 'hours', 'most') ? base : planned(base, planOf(it, now), doses, now)
  const sameStart = same(...START)
  const from = sameStart ? next.from : it.start === 'day' ? momentOf(it.startDay) : now
  // What was before it was typed isn't missed.
  const since = sameStart ? next.since : Math.max(from, now)
  const lasts = it.end === 'days' ? whole(it.lasts, LONGEST_COURSE) : null
  const until = same('end', 'lasts', 'lastDay') && sameStart ? next.until : lasts !== null ? daysAfter(from, lasts) : it.end === 'date' ? momentOf(addDays(it.lastDay, 1)) : null
  const texts = Object.fromEntries(['name', 'strength', 'amount', 'note', 'why', 'toldBy'].map((field) => [field, it[field].trim()]))
  const count = number(it.count)
  return {
    ...next, ...texts, zone: zoneHere(), from, since, after: it.start === 'after' ? it.after : null, earlier: sameStart || !before ? next.earlier : earlierWith(next, since, false), lasts, until,
    box: count === null ? null : { count, each: number(it.takes), at: same('count', 'takes') ? before.box.at : now, ends: it.end === 'box' },
    apart: Object.entries(it.apart).map(([other, hours]) => ({ from: other, minutes: minutes(hours) })), look: it.look,
  }
}

/** @returns {Draft} */
export function draftOf(/** @type {Medicine} */ it) {
  const { plan, box, after, lasts, until } = it
  const isTimed = plan.how === 'times'
  const gap = plan.how === 'every' ? plan.minutes : plan.how === 'needed' ? plan.gap : null
  return {
    name: it.name, strength: it.strength, amount: it.amount, note: it.note, why: it.why, toldBy: it.toldBy, how: plan.how,
    times: isTimed ? Object.fromEntries(plan.times.map((one) => [one, plan.parts[one] ?? ''])) : {}, which: !isTimed ? 'daily' : plan.each > 1 ? 'each' : plan.days.length ? 'days' : 'daily',
    days: isTimed ? plan.days : [], each: isTimed && plan.each > 1 ? String(plan.each) : '', hours: gap === null ? '' : hoursTyped(gap), most: plan.how === 'needed' && plan.most !== null ? String(plan.most) : '',
    start: after === null ? 'day' : 'after', startDay: after === null ? dateOf(it.from) : null, after, end: box?.ends ? 'box' : lasts !== null ? 'days' : until !== null ? 'date' : 'open',
    lasts: lasts === null ? '' : String(lasts), lastDay: until !== null && lasts === null ? dateOf(until - 1) : null, count: box ? String(box.count) : '', takes: box ? String(box.each) : '',
    apart: Object.fromEntries(it.apart.map((one) => [one.from, hoursTyped(one.minutes)])), look: it.look,
  }
}

/** What was read from a list. [known]: ids by name in small letters. Whatever isn't known is left out here, and said above the fields. @returns {Draft} */
export function draftFrom(/** @type {import('./medicinelist.js').Pasted} */ it, /** @type {Map<string, string>} */ known) {
  const idOf = (name) => known.get(name.trim().toLowerCase()) ?? null
  const after = it.after === null ? null : idOf(it.after)
  const text = (value) => (value === null ? '' : String(value))
  const gap = it.every ?? it.gap
  return {
    name: it.name, strength: it.strength, amount: it.amount, note: it.note, why: it.why, toldBy: it.toldBy,
    how: Object.keys(it.times).length || it.days.length || it.each !== null ? 'times' : it.every !== null ? 'every' : it.needed ? 'needed' : null,
    times: { ...it.times }, which: it.each !== null ? 'each' : it.days.length ? 'days' : 'daily', days: [...it.days], each: text(it.each), hours: gap === null ? '' : hoursTyped(gap), most: text(it.most),
    start: after ? 'after' : it.startDay ? 'day' : 'now', startDay: it.startDay, after, end: it.usedUp ? 'box' : it.lasts !== null ? 'days' : it.lastDay ? 'date' : 'open', lasts: text(it.lasts), lastDay: it.lastDay,
    count: text(it.count), takes: text(it.takes), apart: Object.fromEntries(Object.entries(it.apart).flatMap(([name, one]) => (idOf(name) ? [[idOf(name), hoursTyped(one)]] : []))), look: it.look,
  }
}
