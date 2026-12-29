/**
 * What the screens say about medicines. Only times and what somebody typed: never that something is safe, right or too much, and no blame for what is late. The same words as in the
 * Android app (domain/MedicineWords.kt): test/medicines/cases.json. [names] gives "you" for whoever holds this phone, and null for nobody known.
 */
import { DAY, MINUTE, capital, clock, dateOf, dayAndTime, dayName, daysBetween } from './format.js'
import { isFinished, zoneHere } from './medicines.js'
import { lastOne } from './medicinetimes.js'
import { listed } from './people.js'
import { timeOfDay } from './pump.js'

/** @typedef {import('./medicines.js').Standing} Standing @typedef {import('./medicines.js').Slot} Slot @typedef {import('./medicines.js').Plan} Plan */

/** After this long, "due now" is "was due at". */
const DOSE_LATE = 30 * MINUTE
export const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const small = (words) => words.replace(/^./, (it) => it.toLowerCase())
const bare = (words) => words.replace(/^at\u00A0/, '')

/** "8 hours", "1 hour 30 minutes", "45 minutes". As on a label, not as in the log. */
export function hoursLong(/** @type {number} */ minutes) {
  const some = (count, one) => count > 0 && `${count} ${one}${count === 1 ? '' : 's'}`
  return [some(Math.floor(minutes / 60), 'hour'), some(minutes % 60, 'minute')].filter(Boolean).join(' ')
}
/** "once", "twice", "3 times" */
export const times = (/** @type {number} */ count) => (count === 1 ? 'once' : count === 2 ? 'twice' : `${count} times`)

/** "8 am, 2 pm and 10 pm, every day", "Every 8 hours", "Only when needed, at least 4 hours apart, at most 4 times in 24 hours". */
export function planWords(/** @type {Plan} */ plan) {
  if (plan.how === 'times') {
    const at = plan.times.map((it) => (plan.parts[it] ? `${small(plan.parts[it])} at ${timeOfDay(it)}` : timeOfDay(it)))
    return `${capital(listed(at, 99))}, ${plan.each > 1 ? `every ${plan.each} days` : plan.days.length % 7 === 0 ? 'every day' : listed(plan.days.map((it) => DAYS[it - 1]), 7)}`
  }
  if (plan.how === 'every') return `Every ${hoursLong(plan.minutes)}`
  return ['Only when needed', plan.gap !== null && `at least ${hoursLong(plan.gap)} apart`, plan.most !== null && `at most ${times(plan.most)} in 24 hours`].filter(Boolean).join(', ')
}

/** "at 6:00 pm", "tomorrow at 8:00 am", "yesterday at 10:00 pm", "on Thu at 8:00 am", "on Thu 12 Jun at 8:00 am". */
export function atWhen(/** @type {number} */ at, /** @type {number} */ now) {
  const days = daysBetween(dateOf(now), dateOf(at))
  const day = days === 0 ? '' : days === 1 ? 'tomorrow ' : days === -1 ? 'yesterday ' : `on ${Math.abs(days) <= 6 ? dayName(dateOf(at)).slice(0, 3) : dayName(dateOf(at))} `
  return `${day}at\u00A0${clock(at)}`
}

/** "Due now", "Was due at 2:00 pm". */
export const dueWords = (/** @type {Slot} */ { at }, /** @type {number} */ now) => (now < at ? `Due ${atWhen(at, now)}` : now - at < DOSE_LATE ? 'Due now' : `Was due ${atWhen(at, now)}`)

const byName = (a, b) => { const [x, y] = [a.name.toLowerCase(), b.name.toLowerCase()]; return x < y ? -1 : x > y ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0 }
const first = (/** @type {Standing[]} */ all, slot) => all.filter(slot).sort((a, b) => slot(a).at - slot(b).at || byName(a.medicine, b.medicine))

/** The one line on the first screen, "Examplin at 6:00 pm", "Examplin, due now", "Examplin, was due at 2:00 pm, and 1 more": { text, isDue, medicine: the id of the one it names }. Null if nothing is due or comes in the next 24 hours. */
export function medicineLine(/** @type {Standing[]} */ all, /** @type {number} */ now) {
  const due = first(all, (it) => it.due)
  if (due.length) return { text: `${due[0].medicine.name}, ${small(dueWords(due[0].due, now))}${due.length > 1 ? `, and ${due.length - 1} more` : ''}`, isDue: true, medicine: due[0].medicine.id }
  const [next, ...others] = first(all, (it) => it.coming[0])
  if (!next) return null
  const { at } = next.coming[0]
  const together = others.filter((it) => it.coming[0].at === at).length
  return { text: `${next.medicine.name}${together ? ` and ${together} more` : ''} ${atWhen(at, now)}`, isDue: false, medicine: next.medicine.id }
}

/** For one that is only taken when needed, by what was typed and logged alone. */
export function neededWords(/** @type {Standing} */ { medicine: { plan }, again, inDay }, /** @type {number} */ now) {
  if (plan.how !== 'needed') return []
  return [again !== null && `Can be taken again from ${bare(atWhen(again, now))}, by its label`,
    plan.most !== null ? `${inDay} of at most ${plan.most === 1 ? '1 time' : `${plan.most} times`} in 24 hours` : inDay > 0 && `Taken ${times(inDay)} in 24 hours`].filter(Boolean)
}

const byWhom = (dose, names) => { const name = names(dose.by); return name ? `, logged by ${name}` : '' }
/** "Last taken at 1:05 pm, logged by Dad" */
export const lastTaken = (/** @type {Standing} */ { last }, /** @type {number} */ now, names) => (last ? `Last taken ${atWhen(last.at, now)}${byWhom(last, names)}` : 'Nothing logged yet')

function apart(dose, at) {
  const minutes = Math.floor(Math.abs(at - dose) / MINUTE)
  return `${minutes === 0 ? 'less than a minute' : hoursLong(minutes)} ${dose > at ? 'after' : 'before'} this`
}

/** What stands in the question before one more is logged. @param {import('./medicines.js').Asks} it */
export function askWords(it, now, at, names) {
  switch (it.is) {
    case 'already': return `This one was already logged as ${it.dose.taken ? 'taken' : 'skipped'} ${atWhen(it.dose.at, now)}${byWhom(it.dose, names)}.`
    case 'near': return `${it.dose.at <= at ? 'The last one was' : 'There is one'} ${atWhen(it.dose.at, now)}, ${apart(it.dose.at, at)}${byWhom(it.dose, names)}.${it.gap === null ? '' : ` What was typed from the label: ${hoursLong(it.gap)} apart.`}`
    case 'many': return `It was taken ${times(it.taken)} in 24 hours without this one. What was typed from the label: at most ${times(it.most)}.`
    default: return `${it.since === null ? 'This phone hasn\'t heard from the other phones yet.' : `This phone last heard from the other phones ${atWhen(it.since, now)}.`} If somebody gave it${it.since === null ? '' : ' since then'}, that doesn't show here. Ask them first.`
  }
}

/** "Nothing is logged for 8:00 am." No more: what to do about it is for the leaflet. */
export const missedWords = (/** @type {Slot[]} */ missed, /** @type {number} */ now) => (missed.length ? `Nothing is logged for ${listed(missed.map((it) => bare(atWhen(it.at, now))), 4)}.` : null)

export const twiceWords = (twice, now, names) => `Logged twice, ${twice.map((it) => { const name = names(it.by); return atWhen(it.at, now) + (name ? ` by ${name}` : '') }).join(' and ')}. If it was taken only once, take one of them away. If it was taken twice, ask a pharmacist or ring 111.`

/** What the clock shows at a moment in a zone, or null if nobody knows that zone. */
function clockIn(zone, at) {
  try { return new Intl.DateTimeFormat('en-GB', { timeZone: zone, dateStyle: 'short', timeStyle: 'medium' }).format(at) } catch { return null }
}
/** Set times go by the clock wherever the phone is. Null unless that is another clock than where they were typed. */
export function awayWords(/** @type {import('./medicines.js').Medicine} */ medicine, /** @type {number} */ now, here = zoneHere()) {
  if (medicine.plan.how !== 'times' || !medicine.zone.trim()) return null
  const typed = clockIn(medicine.zone, now)
  return typed === null || typed === clockIn(here, now) ? null : 'The set times go by this phone\'s clock, which isn\'t the one they were typed by. A pharmacist can say how to change over.'
}

/** "3", "2.5", "half" */
export const some = (/** @type {number} */ count) => (count === 0.5 ? 'half' : String(count))
/** "About 9 left in the box". What was logged is all there is to go by. */
export const leftWords = (/** @type {Standing} */ { left }) => (left === null ? null : left <= 0 ? 'The box should be empty, by what was logged' : `About ${some(left)} left in the box, by what was logged`)

/** When the course is over. @param {import('./medicines.js').Dose[]} doses */
export function endWords(/** @type {Standing} */ it, doses, /** @type {number} */ now) {
  const { medicine, stage } = it
  if (stage === 'stopped') return `Stopped ${atWhen(medicine.stopped, now)}`
  if (medicine.after !== null || stage === 'over' || isFinished(it)) return null
  const last = lastOne(medicine, doses, now)
  const isBox = medicine.box?.ends === true
  if (!last) return isBox ? 'Until the box is used up' : medicine.until !== null ? `Ends ${atWhen(medicine.until, now)}` : null
  return isBox ? `Until the box is used up: the last one ${atWhen(last.at, now)}, if none is left out` : `The last one is ${atWhen(last.at, now)}`
}

/** A question to ask, and nobody's mistake. [it]: what noMatch found. */
export const noMatchWords = (it, /** @type {import('./medicines.js').Medicine} */ medicine) =>
  `${medicine.name} is planned ${times(it.times)} from when the box was counted. At ${some(medicine.box.each)} each time that is ${some(it.needs)}, and ${some(it.has)} were counted. Ask the pharmacist which is meant. Both stay as they were typed.`

const between = (a, b) => { const minutes = Math.floor(Math.abs(a - b) / MINUTE); return minutes === 0 ? 'at the same time' : `${hoursLong(minutes)} apart` }
/** [it]: one of what tooNear found. */
export const tooNearWords = ({ one, at, other, otherAt, minutes }, /** @type {number} */ now) => `${one.name} ${atWhen(at, now)} and ${other.name} ${atWhen(otherAt, now)} are ${between(at, otherAt)}. Typed from the label: ${hoursLong(minutes)} apart.`
/** Stands in the question before one is logged as taken. [it]: one of what asksApart found. */
export const apartWords = ({ other, dose, minutes }, /** @type {number} */ now, /** @type {number} */ at, names) => `${other.name} was taken ${atWhen(dose.at, now)}, ${apart(dose.at, at)}${byWhom(dose, names)}. What was typed from the label: ${hoursLong(minutes)} apart.`
/** "Examplin is finished. Does Testamol start now?" [it]: one of what toStart found. */
export const startWords = ({ medicine, after }) => `${after ? `${after.name} is finished` : `What ${medicine.name} was to follow isn't on the list any more`}. Does ${medicine.name} start now?`

/** For whoever takes over: what is due, comes next or was taken last. Never in a text that is shared. @returns {string[]} */
export function medicinesToHandOver(/** @type {Standing[]} */ all, /** @type {number} */ now) {
  const on = all.filter((it) => it.stage === 'on').sort((a, b) => byName(a.medicine, b.medicine))
  const planned = on.flatMap((it) => { const slot = it.due ?? it.coming[0]; return slot ? [[slot.at, `${it.medicine.name}: ${it.due ? small(dueWords(slot, now)) : atWhen(slot.at, now)}`]] : [] }).sort((a, b) => a[0] - b[0]).map(([, words]) => words)
  const needed = on.filter((it) => it.medicine.plan.how === 'needed' && it.last && now - it.last.at < DAY)
    .map((it) => `${it.medicine.name}: last taken ${atWhen(it.last.at, now)}${it.again === null ? '' : `, can be taken again from ${bare(atWhen(it.again, now))}, by its label`}`)
  return [...planned, ...needed]
}

/** What is on the list, for a midwife, a doctor or a pharmacist, and only when somebody sends it. */
export function medicinesText(/** @type {Standing[]} */ all, /** @type {number} */ now) {
  const sorted = [...all].sort((a, b) => byName(a.medicine, b.medicine))
  const isOn = (it) => ['on', 'to_come', 'unchecked', 'waiting'].includes(it.stage)
  const [on, over] = [sorted.filter(isOn), sorted.filter((it) => !isOn(it))]
  const lines = ['Medicines', dayAndTime(now)]
  if (!on.length) lines.push('', 'None at the moment')
  for (const { medicine: it, last, inDay } of on) {
    const said = (words, text) => text.trim() && lines.push(`${words}: ${text}`)
    lines.push('', [it.name, it.strength].filter((text) => text.trim()).join(', '))
    said('How much', it.amount)
    said('When', planWords(it.plan))
    said('For', it.why)
    said('Told by', it.toldBy)
    said('Label', it.note.replaceAll('\n', ', '))
    if (it.after !== null) lines.push(`Starts after: ${all.find((one) => one.medicine.id === it.after)?.medicine.name ?? 'another one'}`)
    else {
      if (it.from > now) lines.push(`Starts ${atWhen(it.from, now)}`)
      if (it.until !== null) lines.push(`Ends ${atWhen(it.until, now)}`)
    }
    if (it.box?.ends) lines.push('Until the box is used up')
    lines.push(last ? `Last taken ${atWhen(last.at, now)}. ${inDay ? capital(times(inDay)) : 'Not'} in the last 24 hours.` : 'Nothing logged yet')
    if (!it.checkedAt) lines.push('Not checked against the box yet')
  }
  if (over.length) lines.push('', `No longer taken: ${over.map((it) => it.medicine.name).join(', ')}`)
  lines.push('', 'Typed from the labels by hand, and only what was logged. Something may be missing.')
  return lines.join('\n').replaceAll('\u00A0', ' ')
}
