/**
 * A memory aid for someone's medicines: what is written on each box, when it is to be taken, and what was. Kept only in the private space (js/privately.js), as small documents.
 * Everything here is worked out from what somebody typed or tapped. Nothing here knows a medicine, and nothing may ever suggest, compute or fill in how much, how far apart or how often,
 * or say that something is safe. As in the Android app (domain/Medicines.kt); test/medicines/cases.json holds both to it, and says all the rules in words. Pure, like domain.js.
 *
 *   medicine: { v: 1, name, strength, amount, why, toldBy, note, plan: { how: 'times', times: ['08:00', '14:00'] }, from, until, since, zone, checkedAt, checkedBy, stopped }
 *             and where wanted, with v: 2 if it changes when or how it is taken, moved, earlier, box, after, lasts and apart, as below, and look: { picture: 'leaf', colour: 'green' }
 *   taken:    { v: 1, medicine: its id, what: 'taken'|'skipped', at, slot: '2026-06-10T08:00', due, by: a person's id, note }
 *
 * @typedef {{ how: 'times', times: number[], days: number[], each: number, first: string|null, parts: Object<number, string> } | { how: 'every', minutes: number } | { how: 'needed', gap: number|null, most: number|null }} Plan
 *   times: by the clock, wherever that is, in minutes after midnight, in order; days: 1 for Monday to 7 for Sunday, none means every day. each: or
 *   only every so many days, counted from the day first. parts: words for some of the times, "first thing", "evening". every: so many minutes after the last, in real
 *   time. needed: gap is the shortest time between two, in minutes, and most how many TIMES in any 24 hours, never tablets; null: nobody typed it.
 * @typedef {{ id: string, name: string, strength: string, amount: string, why: string, toldBy: string, note: string, plan: Plan, from: number, until: number|null, since: number,
 *   zone: string, checkedAt: number, checkedBy: string, stopped: number|null, moved: Object<string, string>, earlier: Earlier[], box: Box|null, after: string|null, lasts: number|null, archived: number|null,
 *   apart: { from: string, minutes: number }[], look: import('./medicinelooks.js').Look|null }} Medicine
 *   amount: how much to take, word for word from the label. from, until: nothing is due before the one, or at the other or later. since: since when this plan counts, so that times from
 *   before it was made aren't missed. zone: where the set times were typed. checkedAt: when somebody held it against the box, 0 if nobody has. moved: set times that were moved by
 *   themselves, from a slot's name to when it is by the clock instead, no more than a day away. earlier: set times of before a change, so that what was taken by them stays in its place,
 *   oldest first. after: it begins when this other one is finished, and only once somebody says so; until then nothing of it is due. lasts: how many days it goes on, if that is what
 *   somebody typed; until is what counts. apart: at least so many minutes from another medicine, by its id, as the label says. look: the picture that somebody chose; js/medicinelooks.js has one for
 *   those without.
 * @typedef {{ plan: Plan, from: number, to: number, still: boolean }} Earlier  A plan that counted from one moment up to another. still: only its times were moved, so one that isn't logged
 *   yet is due all the same.
 * @typedef {{ count: number, each: number, at: number, ends: boolean }} Box  So many tablets or whatever else were in the box at a moment, and so many go each time: both as somebody counted
 *   and typed. ends: the course is over when they are used up.
 * @typedef {{ id: string, medicine: string, taken: boolean, at: number, slot: string|null, due: number|null, by: string, note: string }} Dose  One time it was taken, or passed over on
 *   purpose. slot: which of the set times it was for, by the clock, so the same on every phone. due: when it had been due.
 * @typedef {{ at: number, name: string|null, part: string|null, was: number|null }} Slot  One time to take it. name: the set time by the clock, also if it was moved; was: then when it had
 *   been. part: "first thing".
 * @typedef {{ medicine: Medicine, stage: 'unchecked'|'waiting'|'to_come'|'on'|'over'|'stopped', due: Slot|null, coming: Slot[], next: Slot|null, missed: Slot[], last: Dose|null, inDay: number,
 *   again: number|null, twice: [Dose, Dose]|null, left: number|null }} Standing
 *   What can be known of one medicine at one moment. due: its time has come, and nothing is logged for it. coming: in the next 24 hours. missed: set times of the last 24 hours that another
 *   has followed, with nothing logged. again: only when needed, from when it can be taken again by what was typed; null: nothing typed says to wait. twice: two so near to each other that
 *   one of them may have been logged twice, or taken twice. left: what should be in the box, by what was counted and logged.
 *   unchecked: nobody has held it against the box yet. waiting: for another to be finished.
 * @typedef {{ is: 'already', dose: Dose } | { is: 'near', dose: Dose, gap: number|null } | { is: 'many', taken: number, most: number } | { is: 'unheard', since: number|null }} Asks
 *   What to say before logging one more. None of it says that it can't be, or that it may.
 */
import { DAY, HOUR, MINUTE, addDays, dateOf, daysBetween, momentOf, timeOf } from './format.js'
import { lookFrom, lookJson } from './medicinelooks.js'

/** What they are called in the private space. */
export const MEDICINE = 'medicine'
export const TAKEN = 'taken'
export const WHOSE = 'whose'

/** Two taken this near to each other look like one that was logged on two phones. */
const DOSE_TWICE = HOUR
/** The last of a course stays due for this long, though the plan is over by then. */
const LAST_ONE = DAY
/** Days of the week can lie this far apart, and a day more for the clocks. */
const lookOf = (plan) => Math.max(8, plan.each + 1) * DAY
/** This long without the others, and one of them may have logged something. */
export const UNHEARD = 2 * MINUTE
/** What can be typed and read, in minutes and in times. Only against slips of the finger: nothing to go by. */
export const LONGEST_GAP = 60 * 24 * 60
export const MOST_TIMES = 99
export const MOST_DAYS_BETWEEN = 60
export const LONGEST_COURSE = 999
export const MOST_IN_BOX = 9_999

const order = (a, b) => (a < b ? -1 : a > b ? 1 : 0)
const two = (number) => String(number).padStart(2, '0')
/** "08:00", as in the documents. */
export const timeName = (minutes) => `${two(Math.floor(minutes / 60))}:${two(minutes % 60)}`
/** Monday is 1. */
export const weekdayOf = (/** @type {string} */ date) => new Date(`${date}T00:00Z`).getUTCDay() || 7
/** The time zone of this phone, by name. */
export const zoneHere = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone ?? '' } catch { return '' } }

export const isOn = (/** @type {Plan} */ plan, /** @type {string} */ day) => (plan.each > 1 ? daysBetween(plan.first, day) % plan.each === 0 : !plan.days.length || plan.days.includes(weekdayOf(day)))
/** A moment by its name, "2026-06-10T08:00", and the other way round. */
export const momentNamed = (/** @type {string} */ name) => momentOf(name.slice(0, 10), name.slice(11))
export const slotName = (/** @type {number} */ at) => `${dateOf(at)}T${timeOf(at)}`
const byTime = (a, b) => a.at - b.at || order(a.name, b.name)

/** All set times from [from] up to, but without, [to]. Whether one belongs to the plan goes by when it had been, before it was moved. @returns {Slot[]} */
export function slots(medicine, plan, from, to, begins = Math.max(medicine.from, medicine.since), ends = medicine.until ?? Infinity) {
  const first = Math.max(from - DAY, begins)
  const end = Math.min(to + DAY, ends)
  const found = []
  if (first >= end) return found
  const last = dateOf(end)
  for (let day = dateOf(first); day <= last; day = addDays(day, 1)) {
    if (!isOn(plan, day)) continue
    for (const minutes of plan.times) {
      const name = `${day}T${timeName(minutes)}`
      const planned = momentNamed(name)
      if (planned < begins || planned >= ends) continue
      const other = medicine.moved[name]
      found.push({ at: other ? momentNamed(other) : planned, name, part: plan.parts[minutes] ?? null, was: other ? planned : null })
    }
  }
  return found.filter((it) => it.at >= from && it.at < to).sort(byTime)
}

/** The same with those of before a change. [all]: also of a plan that was given up, for looking back. @returns {Slot[]} */
export function slotsEver(medicine, plan, from, to, all = false) {
  const before = medicine.earlier.filter((it) => all || it.still)
  const found = slots(medicine, plan, from, to)
  if (!before.length) return found
  for (const it of before) found.push(...slots(medicine, it.plan, from, to, Math.max(it.from, medicine.from), Math.min(it.to, medicine.until ?? Infinity)))
  const seen = new Set()
  return found.filter((it) => !seen.has(it.name) && seen.add(it.name)).sort(byTime)
}

/** By what was counted, and logged as taken since. */
export const leftIn = (/** @type {Medicine} */ { id, box }, /** @type {Dose[]} */ doses) => (box ? Math.max(0, box.count - box.each * doses.filter((it) => it.medicine === id && it.taken && it.at >= box.at).length) : null)
/** For how many times more there is enough. Null if the course doesn't end with the box. */
const timesLeft = (medicine, doses) => (medicine.box?.ends ? Math.floor(leftIn(medicine, doses) / medicine.box.each + 1e-9) : null)

/** Those of [medicine], oldest first. */
export const dosesOf = (/** @type {Dose[]} */ doses, /** @type {Medicine} */ medicine) => doses.filter((it) => it.medicine === medicine.id).sort((a, b) => a.at - b.at || order(a.id, b.id))
const namesOf = (doses) => new Set(doses.map((it) => it.slot).filter(Boolean))

/** [doses] may be of other medicines too. One whose time is still to come counts as taken: another phone's clock may be fast, and once is enough. @returns {Standing} */
export function standing(/** @type {Medicine} */ medicine, /** @type {Dose[]} */ doses, /** @type {number} */ now) {
  const mine = dosesOf(doses, medicine)
  const taken = mine.filter((it) => it.taken)
  const { plan, until, stopped } = medicine
  const times = timesOf(medicine, mine, now)
  const isOver = ((until !== null && until <= now) || timesLeft(medicine, mine) === 0) && !times.due && !times.coming.length
  const stage = stopped !== null && stopped <= now ? 'stopped' : !medicine.checkedAt ? 'unchecked' : medicine.after !== null ? 'waiting' : isOver ? 'over' : medicine.from > now ? 'to_come' : 'on'
  const runs = stage === 'on' || stage === 'to_come'
  const again = plan.how === 'needed' ? againFrom(plan, taken) : null
  return {
    medicine, stage, due: runs ? times.due : null, coming: runs ? times.coming.filter((it) => it.at <= now + DAY) : [], next: (runs && times.coming[0]) || null, missed: runs ? times.missed : [],
    // Put away. One that somebody goes on with on a phone that knows nothing of the archive is out of it again: what is due must never be hidden.
    isArchived: medicine.archived !== null && (stage === 'stopped' || stage === 'over'),
    last: taken.at(-1) ?? null, inDay: taken.filter((it) => it.at > now - DAY).length, again: again !== null && again > now ? again : null, twice: twiceIn(medicine, taken, now), left: leftIn(medicine, mine),
  }
}

/** All of the course is logged or gone by. What comes after it can begin. */
export const isFinished = (/** @type {Standing} */ it) => it.stage === 'over' || it.stage === 'stopped' || (it.stage === 'on' && !it.due && !it.next && it.medicine.plan.how !== 'needed')

/** [mine]: only its own, oldest first. [to]: how far ahead to look, if that is further than it takes to find the next. @returns {{ due: Slot|null, coming: Slot[], missed: Slot[] }} */
export function timesOf(medicine, mine, now, to = 0) {
  const { plan } = medicine
  const times = plan.how === 'times' ? byTheClock(medicine, plan, mine, now, to) : plan.how === 'every' ? byTheGap(medicine, plan, mine, now, to) : { due: null, coming: [], missed: [] }
  // What is due has the first of what is left in the box.
  const enough = timesLeft(medicine, mine)
  return enough === null ? times : { due: enough > 0 ? times.due : null, coming: times.coming.slice(0, Math.max(0, enough - (times.due ? 1 : 0))), missed: times.missed }
}

function byTheClock(medicine, plan, doses, now, to) {
  const done = namesOf(doses)
  const all = slotsEver(medicine, plan, now - lookOf(plan), Math.max(Math.max(now, medicine.from) + lookOf(plan), to))
  const been = all.filter((it) => it.at <= now)
  const last = been.at(-1)
  const counts = last && (medicine.until === null || medicine.until > now || now < last.at + LAST_ONE)
  return {
    due: counts && !done.has(last.name) ? last : null, coming: all.filter((it) => it.at > now && !done.has(it.name)),
    missed: been.slice(0, -1).filter((it) => !done.has(it.name) && it.at > now - DAY),
  }
}

function byTheGap(medicine, plan, doses, now, to) {
  const gap = plan.minutes * MINUTE
  // One that was skipped had its turn when it was due, and one that was taken when it was taken.
  const at = Math.max(medicine.from, medicine.since, ...doses.map((it) => (it.taken ? it.at : it.due ?? it.at) + gap))
  const end = medicine.until ?? Infinity
  const due = at <= now && at < end && (end > now || now < at + LAST_ONE) ? only(at) : null
  const first = due ? now + gap : at
  const coming = []
  // At least one, however far apart they are.
  for (let it = first; it < end && (it === first || it <= Math.max(Math.max(now, first) + DAY, to)); it += gap) if (it > now) coming.push(only(it))
  return { due, coming, missed: [] }
}

const only = (at) => ({ at, name: null, part: null, was: null })

/** By the shortest gap and the most in 24 hours that were typed, whichever is later. Null if it was never taken, or nothing was typed. */
function againFrom({ gap, most }, taken) {
  const moments = []
  if (gap !== null && taken.length) moments.push(taken.at(-1).at + gap * MINUTE)
  // The day in which it would be one too many ends when the first of the last so many leaves it.
  if (most !== null && taken.length >= most) moments.push(taken[taken.length - most].at + DAY)
  return moments.length ? Math.max(...moments) : null
}

/** The latest such pair of the last 24 hours. */
function twiceIn(medicine, taken, now) {
  const near = Math.min(DOSE_TWICE, (shortest(medicine) ?? Infinity) / 2)
  for (let b = taken.length - 1; b >= 0 && taken[b].at > now - DAY; b--) {
    for (let a = b - 1; a >= 0; a--) if (taken[b].at - taken[a].at < near || (taken[b].slot !== null && taken[b].slot === taken[a].slot)) return /** @type {[Dose, Dose]} */ ([taken[a], taken[b]])
  }
  return null
}

/** The shortest time between two by the plan, as far as it says so. */
function shortest({ plan }) {
  if (plan.how === 'every') return plan.minutes * MINUTE
  if (plan.how === 'needed') return plan.gap === null ? null : plan.gap * MINUTE
  const { times } = plan
  return Math.min(...times.map((it, i) => (i + 1 < times.length ? times[i + 1] : times[0] + 24 * 60) - it)) * MINUTE
}

/** One taken before the plan begins or after its end may be more than a week from the nearest of its times, so those are looked for from there. */
const slotsNear = (medicine, at) => slotsEver(medicine, medicine.plan, Math.min(at, medicine.until ?? at) - lookOf(medicine.plan), Math.max(at, medicine.from, medicine.since) + lookOf(medicine.plan))

/**
 * Which set time one taken at [at] was for. The last one, if that is still open, for people are late more often than early, unless the next is much nearer. With the last one logged, the
 * next if that is nearer. Otherwise it was an extra one, and nothing else is ticked off for it. Only a guess, which the person sees and can change. @returns {Slot|null}
 */
export function slotFor(/** @type {Medicine} */ medicine, /** @type {Dose[]} */ doses, /** @type {number} */ at) {
  if (medicine.plan.how !== 'times') return null
  const done = namesOf(dosesOf(doses, medicine))
  const isOpen = (it) => (it && !done.has(it.name) ? it : null)
  const all = slotsNear(medicine, at)
  const last = all.findLast((it) => it.at <= at) ?? null
  const next = isOpen(all.find((it) => it.at > at))
  if (!last || !next) return isOpen(last ?? next)
  const past = at - last.at
  const whole = next.at - last.at
  return isOpen(last) ? (4 * past < 3 * whole ? last : next) : 2 * past > whole ? next : null
}

/** The open ones it may have been for: some before [at] and one after, oldest first. @returns {Slot[]} */
export function slotsToChoose(/** @type {Medicine} */ medicine, /** @type {Dose[]} */ doses, /** @type {number} */ at) {
  if (medicine.plan.how !== 'times') return []
  const done = namesOf(dosesOf(doses, medicine))
  const open = slotsNear(medicine, at).filter((it) => !done.has(it.name))
  return [...open.filter((it) => it.at <= at).slice(-2), ...open.filter((it) => it.at > at).slice(0, 1)]
}

/**
 * What to say before one more is logged as taken [at] a moment, for [slot]. [hearing]: { others: more phones than this one log here, heard: up to when this phone surely has what they
 * logged, or null if it never heard of them }. @returns {Asks[]}
 */
export function asks(/** @type {Medicine} */ medicine, /** @type {Dose[]} */ doses, /** @type {number} */ at, /** @type {string|null} */ slot, /** @type {number} */ now, hearing) {
  const found = []
  const mine = dosesOf(doses, medicine)
  const taken = mine.filter((it) => it.taken)
  const same = slot ? mine.findLast((it) => it.slot === slot) : undefined
  if (same) found.push({ is: 'already', dose: same })
  // At set times nobody typed a gap. Less than half of the shortest between two is worth a word, but no more is said about it.
  const { plan } = medicine
  const typed = plan.how === 'every' ? plan.minutes : plan.how === 'needed' ? plan.gap : null
  const half = shortest(medicine)
  const near = typed !== null ? typed * MINUTE : half !== null ? half / 2 : DOSE_TWICE
  const away = (it) => Math.abs(it.at - at)
  const [nearest] = taken.filter((it) => it !== same && away(it) < near).sort((a, b) => away(a) - away(b) || order(a.id, b.id))
  if (nearest) found.push({ is: 'near', dose: nearest, gap: typed })
  if (plan.how === 'needed' && plan.most !== null) {
    // Any 24 hours that it would fall into: those that end with it, or with one after it.
    const ends = [at, ...taken.map((it) => it.at).filter((it) => it > at && it < at + DAY)]
    const fullest = Math.max(...ends.map((end) => taken.filter((it) => it.at > end - DAY && it.at <= end).length))
    if (fullest >= plan.most) found.push({ is: 'many', taken: fullest, most: plan.most })
  }
  if (hearing.others && (hearing.heard === null || now - hearing.heard > UNHEARD)) found.push({ is: 'unheard', since: hearing.heard })
  return found
}

export const samePlan = (/** @type {Plan} */ a, /** @type {Plan} */ b) => JSON.stringify(planJson(a)) === JSON.stringify(planJson(b))

/** The same medicine with another plan, from [now] on. What is due stays due, if the new plan has that time as well. @returns {Medicine} */
export function planned(/** @type {Medicine} */ medicine, /** @type {Plan} */ plan, /** @type {Dose[]} */ doses, /** @type {number} */ now) {
  if (samePlan(plan, medicine.plan)) return medicine
  const { due } = standing(medicine, doses, now)
  const kept = plan.how === 'times' && due?.name && slots({ ...medicine, plan }, plan, due.at, due.at + 1).some((it) => it.name === due.name)
  const since = kept ? due.was ?? due.at : now
  return { ...medicine, plan, since, zone: zoneHere(), earlier: before(medicine, since, false) }
}

/** [medicine.earlier] with the set times that count until [to], now that others will. @returns {Earlier[]} */
export function before(/** @type {Medicine} */ medicine, /** @type {number} */ to, /** @type {boolean} */ still) {
  const start = Math.max(medicine.from, medicine.since)
  const all = still ? medicine.earlier : medicine.earlier.map((it) => ({ ...it, still: false }))
  return medicine.plan.how === 'times' && start < to ? [...all, { plan: medicine.plan, from: start, to, still }] : all
}

/** Which of its set times in the last [days] days have nothing logged, for its own page. Newest first. @returns {Slot[]} */
export function unlogged(/** @type {Medicine} */ medicine, /** @type {Dose[]} */ doses, /** @type {number} */ now, /** @type {number} */ days) {
  if (medicine.plan.how !== 'times') return []
  const done = namesOf(dosesOf(doses, medicine))
  const { due } = standing(medicine, doses, now)
  return slotsEver(medicine, medicine.plan, now - days * DAY, Math.min(now, medicine.stopped ?? now), true).filter((it) => !done.has(it.name) && it.name !== due?.name).reverse()
}

/** Every set time of the whole plan, to hold against the box. Null if it has no end or none are set. @returns {Slot[]|null} */
export const timesInAll = (/** @type {Medicine} */ medicine) => (medicine.plan.how === 'times' && medicine.until !== null ? slots(medicine, medicine.plan, medicine.from, medicine.until) : null)

/** By the clock, so many days after [from]. */
export function daysAfter(/** @type {number} */ from, /** @type {number} */ days) {
  const [day, at] = [addDays(dateOf(from), days), new Date(from)]
  return momentOf(day, timeOf(from)) + at.getSeconds() * 1000 + at.getMilliseconds()
}

// As documents

const blank = (text) => (text.trim() ? text : undefined)
function planJson(plan) {
  if (plan.how === 'every') return { how: 'every', minutes: plan.minutes }
  if (plan.how === 'needed') return { how: 'needed', gap: plan.gap ?? undefined, most: plan.most ?? undefined }
  const parts = Object.entries(plan.parts).map(([minutes, word]) => [timeName(Number(minutes)), word])
  return { how: 'times', times: plan.times.map(timeName), days: plan.days.length ? [...plan.days].sort((a, b) => a - b) : undefined, ...(plan.each > 1 && { each: plan.each, first: plan.first }), parts: parts.length ? Object.fromEntries(parts) : undefined }
}
/**
 * Whether whoever only knows the first version of these documents would remind at the wrong time, or not say what matters. Then it is version 2, which they can't read, and say so. A name for
 * a time or how many days it lasts does no harm if it is passed over.
 */
const needsSecond = (it) => it.plan.each > 1 || Object.keys(it.moved).length > 0 || it.earlier.some((one) => one.still) || it.box?.ends === true || it.after !== null || it.apart.length > 0
const canRead = (json) => isObject(json) && (json.v === 1 || json.v === 2)
/** Over [before], so that what a newer version added to it stays. What isn't there any more goes. */
const over = (before, parts) => JSON.parse(JSON.stringify({ ...(canRead(before) ? before : {}), ...parts }))

/** @param {Medicine} it @param {object|null} [before] the document it was read from */
export const medicineJson = (it, before = null) => over(before, {
  v: needsSecond(it) ? 2 : 1, name: it.name, strength: blank(it.strength), amount: blank(it.amount), why: blank(it.why), toldBy: blank(it.toldBy), note: blank(it.note), zone: blank(it.zone), plan: planJson(it.plan),
  from: it.from, until: it.until ?? undefined, since: it.since === it.from ? undefined : it.since, checkedAt: it.checkedAt || undefined, checkedBy: it.checkedAt ? blank(it.checkedBy) : undefined, stopped: it.stopped ?? undefined, archived: it.archived ?? undefined,
  moved: Object.keys(it.moved).length ? it.moved : undefined, earlier: it.earlier.length ? it.earlier.map((one) => ({ plan: planJson(one.plan), from: one.from, to: one.to, still: one.still })) : undefined,
  box: it.box ? { count: it.box.count, each: it.box.each, at: it.box.at, ends: it.box.ends } : undefined, after: it.after ?? undefined, lasts: it.lasts ?? undefined, apart: it.apart.length ? it.apart : undefined, look: lookJson(it.look ?? null, canRead(before) ? before.look : undefined),
})
/** @param {Dose} it @param {object|null} [before] */
export const doseJson = (it, before = null) => over(before, { v: 1, medicine: it.medicine, what: it.taken ? 'taken' : 'skipped', at: it.at, slot: it.slot ?? undefined, due: it.due ?? undefined, by: blank(it.by), note: blank(it.note) })

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value)
const words = (o, name) => (typeof o[name] === 'string' ? o[name] : '')
const whole = (value) => (Number.isInteger(value) ? value : null)
const moment = (o, name) => (whole(o[name]) > 0 ? o[name] : null)
const within = (value, most) => whole(value) !== null && value >= 1 && value <= most
/** "08:00" */
export const minuteOf = (text) => (typeof text === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(text) ? Number(text.slice(0, 2)) * 60 + Number(text.slice(3)) : null)
export const isDate = (text) => /^\d{4}-\d\d-\d\d$/.test(text) && new Date(`${text}T00:00Z`).getTime() === new Date(`${text}T00:00Z`).getTime() && new Date(`${text}T00:00Z`).toISOString().startsWith(text)
const isSlot = (text) => typeof text === 'string' && text.length === 16 && text[10] === 'T' && isDate(text.slice(0, 10)) && minuteOf(text.slice(11)) !== null

/** @returns {Plan|null} */
function planFrom(plan) {
  if (!isObject(plan)) return null
  if (plan.how === 'times') {
    const times = Array.isArray(plan.times) ? plan.times.map(minuteOf) : []
    const days = Array.isArray(plan.days) ? plan.days : []
    if (!times.length || times.includes(null) || days.some((it) => !within(it, 7))) return null
    const each = plan.each ?? 1
    if (!within(each, MOST_DAYS_BETWEEN) || (each > 1 && (days.length || typeof plan.first !== 'string' || !isDate(plan.first)))) return null
    const parts = Object.entries(isObject(plan.parts) ? plan.parts : {}).filter(([name, word]) => times.includes(minuteOf(name)) && typeof word === 'string' && word.trim()).map(([name, word]) => [minuteOf(name), word])
    return { how: 'times', times: [...new Set(times)].sort((a, b) => a - b), days: [...new Set(days)].sort((a, b) => a - b), each, first: each > 1 ? plan.first : null, parts: Object.fromEntries(parts) }
  }
  if (plan.how === 'every') return within(plan.minutes, LONGEST_GAP) ? { how: 'every', minutes: plan.minutes } : null
  if (plan.how !== 'needed') return null
  const [gap, most] = [plan.gap ?? null, plan.most ?? null]
  // What was typed and can't be read mustn't look as if nothing had been.
  return (gap !== null && !within(gap, LONGEST_GAP)) || (most !== null && !within(most, MOST_TIMES)) ? null : { how: 'needed', gap, most }
}

// What is there but can't be read makes the whole unreadable, as it may be what matters: then these give undefined.

const list = (value, read) => { if (value == null) return []; const all = Array.isArray(value) ? value.map((it) => (isObject(it) ? read(it) : null)) : [null]; return all.includes(null) ? undefined : all }
function movedFrom(json) {
  if (json == null) return {}
  const isNear = ([name, to]) => isSlot(name) && isSlot(to) && Math.abs(Date.parse(`${to}Z`) - Date.parse(`${name}Z`)) <= DAY
  return isObject(json) && Object.entries(json).every(isNear) ? { ...json } : undefined
}
function earlierFrom(json) {
  const [plan, from, to] = [planFrom(json.plan), moment(json, 'from'), moment(json, 'to')]
  return plan?.how === 'times' && from !== null && to !== null ? { plan, from, to, still: json.still === true } : null
}
function boxFrom(json) {
  if (json == null) return null
  if (!isObject(json)) return undefined
  const { count, each } = json
  return Number.isFinite(count) && count >= 0 && count <= MOST_IN_BOX && Number.isFinite(each) && each > 0 && each <= MOST_IN_BOX && moment(json, 'at') !== null ? { count, each, at: json.at, ends: json.ends === true } : undefined
}

/** Null if this version can't tell all that matters of it, perhaps because a newer one wrote it. The screen has to say so: it is never just left out. @returns {Medicine|null} */
export function medicineFrom(/** @type {string} */ id, json) {
  if (!canRead(json)) return null
  // One that has ended or was stopped mustn't come back to life because the moment can't be read.
  if (['from', 'until', 'since', 'checkedAt', 'stopped', 'archived'].some((name) => (json[name] ?? null) !== null && moment(json, name) === null)) return null
  const from = moment(json, 'from')
  const plan = planFrom(json.plan)
  const name = words(json, 'name')
  if (from === null || !plan || !name.trim()) return null
  const [moved, earlier, box] = [movedFrom(json.moved), list(json.earlier, earlierFrom), boxFrom(json.box)]
  const apart = list(json.apart, (it) => (words(it, 'from').trim() && within(it.minutes, LONGEST_GAP) ? { from: it.from, minutes: it.minutes } : null))
  const [after, lasts] = [json.after ?? null, json.lasts ?? null]
  if (!moved || !earlier || box === undefined || !apart || (after !== null && !words(json, 'after').trim()) || (lasts !== null && !within(lasts, LONGEST_COURSE))) return null
  return {
    id, name, strength: words(json, 'strength'), amount: words(json, 'amount'), why: words(json, 'why'), toldBy: words(json, 'toldBy'), note: words(json, 'note'), plan, from,
    until: moment(json, 'until'), since: moment(json, 'since') ?? from, zone: words(json, 'zone'), checkedAt: moment(json, 'checkedAt') ?? 0, checkedBy: words(json, 'checkedBy'), stopped: moment(json, 'stopped'),
    moved, earlier, box, after, lasts, apart, archived: moment(json, 'archived'), look: lookFrom(json.look),
  }
}

/** @returns {Dose|null} */
export function doseFrom(/** @type {string} */ id, json) {
  if (!isObject(json) || json.v !== 1) return null
  const [medicine, what, slot, at] = [words(json, 'medicine'), words(json, 'what'), words(json, 'slot'), moment(json, 'at')]
  if (!medicine.trim() || (what !== 'taken' && what !== 'skipped') || at === null || (slot.trim() && !isSlot(slot))) return null
  return { id, medicine, taken: what === 'taken', at, slot: slot.trim() ? slot : null, due: moment(json, 'due'), by: words(json, 'by'), note: words(json, 'note') }
}
