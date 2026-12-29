/**
 * The times of a medicine: moving them, the days as on the paper list, one that starts after another, and what doesn't match. As in js/medicines.js all of it is only what somebody typed,
 * laid out. Where two things that were typed don't fit each other, the app says so and changes neither. As in the Android app (domain/MedicineTimes.kt).
 */
import { DAY, MINUTE, addDays, dateOf, daysBetween, momentOf, timeOf } from './format.js'
import { before, daysAfter, dosesOf, isFinished, minuteOf, momentNamed, slotName, slots, slotsEver, standing, timeName, timesOf, zoneHere } from './medicines.js'
import { planWords } from './medicinewords.js'

/** @typedef {import('./medicines.js').Medicine} Medicine @typedef {import('./medicines.js').Dose} Dose @typedef {import('./medicines.js').Slot} Slot @typedef {import('./medicines.js').Standing} Standing */

const MINUTES_A_DAY = 24 * 60
const mod = (a, b) => ((a % b) + b) % b
const minutesOf = (name) => minuteOf(name.slice(11))
/** So many minutes further by the clock. */
function shifted(name, by) {
  const minutes = minutesOf(name) + by
  return momentOf(addDays(name.slice(0, 10), Math.floor(minutes / MINUTES_A_DAY)), timeName(mod(minutes, MINUTES_A_DAY)))
}

/**
 * [slot] at [to] instead, a moment less than a day away. What was logged stays by the time it was for. A course keeps as many times as it had. [which]: 'one', only this one; 'later', this time
 * of the day, from this one on; 'all', all times of the day, by as much, from this one on. What comes of it is saved only once somebody has seen its new times.
 * @returns {{ medicine: Medicine } | { not: string }} not: why it can't be, in words
 */
export function move(/** @type {Medicine} */ medicine, /** @type {Slot} */ slot, /** @type {number} */ to, /** @type {'one'|'later'|'all'} */ which, /** @type {Dose[]} */ doses) {
  const { plan, moved } = medicine
  const { name } = slot
  if (plan.how !== 'times' || name === null) {
    // So many hours after the last one: only the next has a time of its own, and it can only be put off.
    const it = standing(medicine, doses, slot.at - 1)
    const next = it.due ?? it.next
    if (!next || next.at < slot.at) return { not: 'The later ones follow from when this one is taken. Move the next one.' }
    if (to <= slot.at) return { not: `It is ${planWords(plan).replace(/^./, (one) => one.toLowerCase())} from the last one, so it can only be put off here. If it is taken earlier, log it then.` }
    return { medicine: { ...medicine, since: to } }
  }
  const planned = slot.was ?? slot.at
  const mine = dosesOf(doses, medicine)
  if (mine.some((it) => it.slot === name)) return { not: 'This one is already logged. Move the next one instead.' }
  if (which === 'one') {
    const { [name]: _, ...others } = moved
    return { medicine: { ...medicine, moved: to === planned ? others : { ...others, [name]: slotName(to) } } }
  }

  const time = minutesOf(name)
  const by = daysBetween(name.slice(0, 10), dateOf(to)) * MINUTES_A_DAY + minuteOf(timeOf(to)) - time
  const isMoving = (minutes) => which === 'all' || minutes === time
  // Tomorrow's may have been logged tonight. By its new name it would be due once more.
  if (mine.some((it) => it.slot !== null && it.slot > name && (which === 'all' ? plan.times.includes(minutesOf(it.slot)) : minutesOf(it.slot) === time))) return { not: 'A later one is already logged. Move only this one, or move the later one.' }
  const changed = plan.times.map((it) => (isMoving(it) ? it + by : it))
  if ((plan.days.length || plan.each > 1) && changed.some((it) => it < 0 || it >= MINUTES_A_DAY)) return { not: 'That goes past midnight, and this one isn\'t taken every day. Change its days and times instead.' }
  const times = changed.map((it) => mod(it, MINUTES_A_DAY))
  if (new Set(times).size < times.length) return { not: 'There is already one at that time.' }
  const since = which === 'later' ? Math.min(planned, to) : to
  const parts = Object.fromEntries(Object.entries(plan.parts).map(([minutes, word]) => [times[plan.times.indexOf(Number(minutes))] ?? minutes, word]))
  const next = {
    ...medicine, plan: { ...plan, times: [...times].sort((a, b) => a - b), parts }, from: Math.min(medicine.from, since), since, zone: zoneHere(),
    // Those of the other times stay where they were moved to.
    moved: Object.fromEntries(Object.entries(moved).filter(([it]) => it < name || (which === 'later' && minutesOf(it) !== time))), earlier: before(medicine, planned, true),
  }
  if (medicine.until === null) return { medicine: next }
  // What is left of a course is moved one by one, to hold the new plan against. Near its end a time can come to lie behind another that had been after it, and no plan with an end says that.
  const left = slots(medicine, plan, planned - 2 * DAY, Infinity).filter((it) => (it.was ?? it.at) >= planned).map((it) => (isMoving(minutesOf(it.name)) ? { ...it, at: shifted(it.name, by) } : it))
  const ends = { ...next, until: endAfter(next, left.length, medicine.until) }
  const [is, wanted] = [slots(ends, ends.plan, since - 2 * DAY, Infinity).map((it) => it.at), left.map((it) => it.at).sort((a, b) => a - b)]
  if (is.length === wanted.length && is.every((at, i) => at === wanted[i])) return { medicine: ends }
  return { medicine: { ...medicine, moved: { ...moved, ...Object.fromEntries(left.filter((it) => isMoving(minutesOf(it.name))).map((it) => [it.name, slotName(it.at)])) } } }
}

/** [end], or just as much sooner or later that so many times are left. */
function endAfter(medicine, count, end) {
  const { plan } = medicine
  const all = slots({ ...medicine, until: null }, plan, medicine.since, end + (2 * plan.each + 8) * DAY)
  const last = all[count - 1]
  if (!last) return end
  const over = all[count]
  return last.at >= end ? last.at + MINUTE : over && over.at < end ? over.at : end
}

// The days, as on the paper list

/**
 * One box to tick. doses: what was logged for it; more than one is worth a look. Without a slot it was taken when needed, or besides. open: gone by, and nothing is logged.
 * @typedef {{ at: number, slot: Slot|null, doses: Dose[], state: 'taken'|'skipped'|'due'|'open'|'coming' }} Tick
 */
const dayStart = (day) => momentOf(day, '00:00')

/** Every day from [first] to [last], as "2026-06-10", with all that was and is to come on it. @returns {{ day: string, ticks: Tick[] }[]} */
export function tickDays(/** @type {Medicine} */ medicine, /** @type {Dose[]} */ doses, /** @type {string} */ first, /** @type {string} */ last, /** @type {number} */ now) {
  const [from, to] = [dayStart(first), dayStart(addDays(last, 1))]
  const isIn = (it) => it.at >= from && it.at < to
  const mine = dosesOf(doses, medicine)
  const { plan, after, stopped } = medicine
  const { stage, due } = standing(medicine, mine, now)
  const ahead = stage === 'on' || stage === 'to_come' ? timesOf(medicine, mine, now, to).coming.filter(isIn) : []
  const isTimed = plan.how === 'times'
  // Before it was held against the box as well: that is when somebody reads its times.
  const gone = after !== null ? [] : !isTimed ? [due].filter(Boolean) : slotsEver(medicine, plan, from, stage === 'unchecked' ? to : Math.min(to, now + 1, stopped ?? Infinity), true)
  const logged = Map.groupBy(mine.filter((it) => it.slot !== null), (it) => it.slot)
  const known = new Map([...gone, ...ahead].toReversed().map((it) => [it.name ?? it.at, it]))
  // Ticked off before their time.
  if (isTimed && after === null) for (const it of slotsEver(medicine, plan, Math.max(from, now), to, true)) if (logged.has(it.name) && !known.has(it.name)) known.set(it.name, it)
  const ticks = [...known.values()].map((slot) => {
    const those = (slot.name && logged.get(slot.name)) || []
    const isDue = due && (slot.name !== null ? slot.name === due.name : slot.at === due.at)
    return { at: slot.at, slot, doses: those, state: those.some((it) => it.taken) ? 'taken' : those.length ? 'skipped' : isDue ? 'due' : slot.at > now ? 'coming' : 'open' }
  })
  for (const it of mine) if (it.slot === null || !known.has(it.slot)) ticks.push({ at: it.at, slot: null, doses: [it], state: it.taken ? 'taken' : 'skipped' })
  const byDay = Map.groupBy(ticks.filter(isIn).sort((a, b) => a.at - b.at || ((a.slot?.name ?? '') < (b.slot?.name ?? '') ? -1 : 1)), (it) => dateOf(it.at))
  return Array.from({ length: daysBetween(first, last) + 1 }, (_, i) => addDays(first, i)).map((day) => ({ day, ticks: byDay.get(day) ?? [] }))
}

/** The last of its times, if there is one, as far as it can be told: with a box, if every one from now on is taken. @returns {Slot|null} */
export function lastOne(/** @type {Medicine} */ medicine, /** @type {Dose[]} */ doses, /** @type {number} */ now) {
  const { until, box, plan } = medicine
  if ((until === null && !box?.ends) || plan.how === 'needed') return null
  // A box that lasts for longer than this has no last day worth telling.
  const far = Math.min(until === null ? Infinity : until + 2 * DAY, now + 200 * DAY)
  const { due, coming } = timesOf(medicine, dosesOf(doses, medicine), now, far)
  const last = coming.at(-1)
  return last ? (until !== null || last.at < far - 2 * DAY ? last : null) : due
}

// One after another

/** Those that are to begin once another is finished, and it is. after: null if that one isn't on the list any more. @returns {{ medicine: Medicine, after: Medicine|null }[]} */
export const toStart = (/** @type {Standing[]} */ all) => all.filter((it) => it.stage === 'waiting').flatMap(({ medicine }) => {
  const other = all.find((it) => it.medicine.id === medicine.after)
  return !other || isFinished(other) ? [{ medicine, after: other?.medicine ?? null }] : []
})

/** As it is once somebody says that it begins now. @returns {Medicine} */
export function begun(/** @type {Medicine} */ medicine, /** @type {number} */ now) {
  const { plan, lasts, until } = medicine
  const today = dateOf(now)
  // Every second day begins with the first day on which there is still a time to come.
  const first = plan.how === 'times' && plan.times.every((it) => momentOf(today, timeName(it)) < now) ? addDays(today, 1) : today
  return { ...medicine, after: null, from: now, since: now, until: lasts === null ? until : daysAfter(now, lasts), zone: zoneHere(), moved: {}, earlier: [], plan: plan.how === 'times' && plan.each > 1 ? { ...plan, first } : plan }
}

/** Put away, or taken out again. One that isn't over is stopped with it, which versions before 1.2.16 go by. Taken out it is stopped still, until somebody says that it goes on. @returns {Medicine} */
export const archived = (/** @type {Medicine} */ medicine, /** @type {boolean} */ away, /** @type {boolean} */ isOver, /** @type {number} */ now) => (away ? { ...medicine, archived: now, stopped: medicine.stopped ?? (isOver ? null : now) } : { ...medicine, archived: null })

/** As it is once somebody says that a stopped one goes on. Nothing was missed meanwhile. @returns {Medicine} */
export const goingOn = (/** @type {Medicine} */ medicine, /** @type {number} */ now) => ({ ...medicine, stopped: null, archived: null, since: now, earlier: before(medicine, medicine.stopped ?? now, false) })

// What was typed and doesn't fit together

/** What was in the box, and what the plan takes from then to its end. Null if they are the same, or one of them isn't there. @returns {{ times: number, needs: number, has: number }|null} */
export function noMatch(/** @type {Medicine} */ medicine) {
  const { box, plan, until, after, from } = medicine
  if (!box || box.ends || plan.how !== 'times' || until === null || after !== null) return null
  const times = slotsEver(medicine, plan, Math.min(box.at, from) - DAY, until + 2 * DAY).filter((it) => (it.was ?? it.at) >= box.at).length
  return times * box.each === box.count ? null : { times, needs: times * box.each, has: box.count }
}

const nearest = (all, at) => all.toSorted((a, b) => Math.abs(a.at - at) - Math.abs(b.at - at))[0]
const isNear = (at, minutes) => (it) => Math.abs(it.at - at) < minutes * MINUTE

/** Two planned times in the next week nearer to each other than the label of one of them says, the first such of these two at these times of the day. Nothing is moved because of it. */
export function tooNear(/** @type {Medicine[]} */ all, /** @type {Dose[]} */ doses, /** @type {number} */ now) {
  const week = now + 7 * DAY
  const planned = new Map()
  const slotsOf = (it) => {
    if (!planned.has(it.id)) {
      const { stage, due } = standing(it, doses, now)
      planned.set(it.id, stage === 'on' || stage === 'to_come' ? [due, ...timesOf(it, dosesOf(doses, it), now, week).coming.filter((slot) => slot.at < week)].filter(Boolean) : [])
    }
    return planned.get(it.id)
  }
  const found = new Map()
  for (const one of all) for (const { from, minutes } of one.apart) {
    const other = all.find((it) => it.id === from)
    if (other) for (const { at } of slotsOf(one)) {
      const near = nearest(slotsOf(other).filter(isNear(at, minutes)), at)
      const key = near && [one.id, other.id, timeOf(at), timeOf(near.at)].join(' ')
      if (near && !found.has(key)) found.set(key, { one, at, other, otherAt: near.at, minutes })
    }
  }
  return [...found.values()]
}

/** Other medicines that were taken nearer to [at] than one of the two labels says, before this one is logged as taken. @returns {{ other: Medicine, dose: Dose, minutes: number }[]} */
export function asksApart(/** @type {Medicine} */ medicine, /** @type {Medicine[]} */ all, /** @type {Dose[]} */ doses, /** @type {number} */ at) {
  return all.filter((it) => it.id !== medicine.id).flatMap((other) => {
    const typed = [...medicine.apart.filter((it) => it.from === other.id), ...other.apart.filter((it) => it.from === medicine.id)].map((it) => it.minutes)
    const minutes = Math.max(0, ...typed)
    const dose = nearest(dosesOf(doses, other).filter((it) => it.taken).filter(isNear(at, minutes)), at)
    return dose ? [{ other, dose, minutes }] : []
  })
}
