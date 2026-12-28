/**
 * Reading an entry and putting it into words, exactly as the Android app does (domain/Format.kt, ui/timeline/Words.kt, ui/components/BannerRows.kt).
 * Nothing here changes anything or looks at the clock: whoever calls passes `now`. Times are shown in the phone's own time zone.
 * Moments are milliseconds since 1970, dates are 'YYYY-MM-DD', times of day 'HH:MM' (what <input type=date|time> gives and takes).
 *
 * @typedef {'BREAST'|'BOTTLE'|'SLEEP'|'NAPPY'|'NOTE'} Kind
 * @typedef {'LEFT'|'RIGHT'} Side
 * @typedef {'COLOSTRUM'|'EXPRESSED'|'FORMULA'} Milk
 * @typedef {'MECONIUM'|'TRANSITIONAL'|'YELLOW'|'GREEN'|'BROWN'|'PALE'} Stool
 * @typedef {{ side: Side, start: number, end: number|null }} Segment
 * @typedef {{ id: string, kind: Kind, start: number, end: number|null, segments: Segment[], amountMl: number|null, milk: Milk|null, wet: boolean,
 *   dirty: boolean, stool: Stool|null, note: string|null, transcript: string|null, updatedAt: number, addedBy: string|null }} Entry
 * @typedef {{ name: string, born: string|null }} Baby
 */

import { noteWords } from './counting.js'

export const MINUTE = 60_000
export const HOUR = 60 * MINUTE
export const DAY = 24 * HOUR
/** Further ahead than this, an entry was saved while a phone's clock was wrong. */
export const AHEAD = 5 * MINUTE

/** In the order buttons show them. */
export const SIDES = /** @type {Side[]} */ (['LEFT', 'RIGHT'])
export const MILKS = /** @type {Milk[]} */ (['COLOSTRUM', 'EXPRESSED', 'FORMULA'])
export const STOOLS = /** @type {Stool[]} */ (['MECONIUM', 'TRANSITIONAL', 'YELLOW', 'GREEN', 'BROWN', 'PALE'])
/** Behind "Other". */
export const isRareStool = (/** @type {Stool|null} */ stool) => stool === 'PALE'

const LABELS = {
  LEFT: 'Left', RIGHT: 'Right',
  COLOSTRUM: 'Colostrum', EXPRESSED: 'Expressed milk', FORMULA: 'Formula',
  MECONIUM: 'Meconium', TRANSITIONAL: 'Transitional', YELLOW: 'Yellow', GREEN: 'Green',
  BROWN: 'Brown', PALE: 'Pale or white',
  BREAST: 'Breastfeed', BOTTLE: 'Bottle', SLEEP: 'Sleep', NAPPY: 'Nappy', NOTE: 'Note',
}

/** "Left", "Expressed milk", "Meconium", "Breastfeed": what a side, milk, stool colour or kind is called. */
export const label = (/** @type {string} */ name) => LABELS[name]
export const otherSide = (/** @type {Side} */ side) => /** @type {Side} */ (side === 'LEFT' ? 'RIGHT' : 'LEFT')

const lower = (name) => label(name).toLowerCase()
const isBlank = (text) => !text?.trim()
export const capital = (/** @type {string} */ text) => text.charAt(0).toUpperCase() + text.slice(1)

// Reading an entry

/** Breastfeeds and sleep take time; the others are moments. */
export const isSpan = (/** @type {Entry} */ e) => e.kind === 'BREAST' || e.kind === 'SLEEP'
export const isRunning = (/** @type {Entry} */ e) => isSpan(e) && e.end == null
/** A running feed whose last stretch has ended. */
export const isPaused = (/** @type {Entry} */ e) => e.kind === 'BREAST' && e.end == null && e.segments.at(-1)?.end != null
export const isFeed = (/** @type {Entry} */ e) => e.kind === 'BREAST' || e.kind === 'BOTTLE'
/** The side being used now, or used last. @returns {Side|null} */
export const lastSide = (/** @type {Entry} */ e) => e.segments.at(-1)?.side ?? null
/** Such an entry isn't the "last" anything until its time comes. */
export const isAhead = (/** @type {Entry} */ e, /** @type {number} */ now) => e.start > now + AHEAD
/** Start to end, up to now if running. 0 for moments. */
export const elapsed = (/** @type {Entry} */ e, /** @type {number} */ now) => isSpan(e) ? Math.max((e.end ?? now) - e.start, 0) : 0

/** Time actually feeding, without pauses; of one side if given. @param {Entry} e @param {number} now @param {Side|null} [side] */
export const feedingTime = (e, now, side = null) =>
  e.segments.filter((s) => side == null || s.side === side).reduce((sum, s) => sum + Math.max((s.end ?? now) - s.start, 0), 0)

/** The sides with any feeding time, left first. */
const sidesFed = (e, now) => SIDES.filter((side) => feedingTime(e, now, side) > 0)

// Dates, by the phone's own time zone

const two = (number) => String(number).padStart(2, '0')
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const parts = (date) => date.split('-').map(Number)
const wholeDays = (date) => { const [y, m, d] = parts(date); return Date.UTC(y, m - 1, d) / DAY }

/** The date a moment falls on. */
export function dateOf(/** @type {number} */ at) {
  const d = new Date(at)
  return `${String(d.getFullYear()).padStart(4, '0')}-${two(d.getMonth() + 1)}-${two(d.getDate())}`
}

/** "02:14", for <input type=time>. */
export function timeOf(/** @type {number} */ at) {
  const d = new Date(at)
  return `${two(d.getHours())}:${two(d.getMinutes())}`
}

/** When the clock showed `time` on `date`: the first of the two if it did so twice, and as much later as the clocks jumped if it never did. */
export function momentOf(/** @type {string} */ date, time = '00:00') {
  const [y, m, d] = parts(date)
  const [hour, minute] = time.split(':').map(Number)
  return new Date(y, m - 1, d, hour, minute).getTime()
}

export const addDays = (/** @type {string} */ date, /** @type {number} */ days) => new Date((wholeDays(date) + days) * DAY).toISOString().slice(0, 10)
export const daysBetween = (/** @type {string} */ from, /** @type {string} */ to) => wholeDays(to) - wholeDays(from)

/** Whole months only. */
export function monthsBetween(/** @type {string} */ from, /** @type {string} */ to) {
  const [y, m, d] = parts(from)
  const [y2, m2, d2] = parts(to)
  const months = (y2 - y) * 12 + m2 - m
  return months > 0 && d2 < d ? months - 1 : months < 0 && d2 > d ? months + 1 : months
}

const weekday = (date) => DAYS[new Date(wholeDays(date) * DAY).getUTCDay()]
// Not three letters each: that is how the British write September.
const month = (date) => MONTHS[parts(date)[1] - 1]
const shortMonth = (date) => month(date) === 'September' ? 'Sept' : month(date).slice(0, 3)

/** "Tue 23 Dec" */
export const dayName = (/** @type {string} */ date) => `${weekday(date).slice(0, 3)} ${parts(date)[2]} ${shortMonth(date)}`
/** "Tuesday 23 December" */
export const longDayName = (/** @type {string} */ date) => `${weekday(date)} ${parts(date)[2]} ${month(date)}`
/** "Tue 23", for the table of the last seven days. */
export const briefDayName = (/** @type {string} */ date) => `${weekday(date).slice(0, 3)} ${parts(date)[2]}`

/** "Today", "Yesterday" or "Tue 23 Dec". @param {string} date @param {number} now */
export function shortDay(date, now) {
  const today = dateOf(now)
  return date === today ? 'Today' : date === addDays(today, -1) ? 'Yesterday' : dayName(date)
}

/** "yesterday" or "Tue 23 Dec", when `at` falls on another day than `reference`, else null. @param {number} at @param {number} reference @param {number} now */
export function dayAside(at, reference, now) {
  const day = dateOf(at)
  if (day === dateOf(reference)) return null
  const name = shortDay(day, now)
  return day >= addDays(dateOf(now), -1) ? name.toLowerCase() : name
}

// Times and amounts

/** Keeps "2:14" and "am" on one line. */
const NBSP = '\u00A0'
const half = (d) => d.getHours() < 12 ? 'am' : 'pm'
const hour12 = (d) => d.getHours() % 12 || 12

/** "2:14 am", "12:05 am", "12:30 pm". The space never breaks. */
export const clock = (/** @type {number} */ at) => clockDigits(at) + NBSP + half(new Date(at))
/** "2:14". Only where something beside it already says am or pm. */
export function clockDigits(/** @type {number} */ at) {
  const d = new Date(at)
  return `${hour12(d)}:${two(d.getMinutes())}`
}
/** "2 am" on the hour, for a scale. */
export function clockHour(/** @type {number} */ at) {
  const d = new Date(at)
  return d.getMinutes() === 0 ? hour12(d) + NBSP + half(d) : clock(at)
}
/** The same, but "noon" and "midnight". */
export function clockHourName(/** @type {number} */ at) {
  const d = new Date(at)
  return d.getMinutes() !== 0 || d.getHours() % 12 !== 0 ? clockHour(at) : d.getHours() === 0 ? 'midnight' : 'noon'
}
/** "1:15 – 1:25 pm", "11:50 pm – 12:10 am". @param {number} from @param {number} to */
export function clockRange(from, to) {
  const shared = half(new Date(from)) === half(new Date(to)) && dateOf(from) === dateOf(to)
  return `${shared ? clockDigits(from) : clock(from)}${NBSP}–${NBSP}${clock(to)}`
}
/** "Fri 25 Dec, 2:10 am" */
export const dayAndTime = (/** @type {number} */ at) => `${dayName(dateOf(at))}, ${clock(at)}`

const whole = (millis, unit) => Math.floor(Math.max(millis, 0) / unit)

/** "0m", "18m", "2h", "2h 05m". */
export function duration(/** @type {number} */ millis) {
  const minutes = whole(millis, MINUTE)
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return h === 0 ? `${m}m` : m === 0 ? `${h}h` : `${h}h ${two(m)}m`
}
/** "6h 18" from an hour up, so that a column of them stays narrow. */
export const narrowDuration = (/** @type {number} */ millis) =>
  millis < HOUR ? duration(millis) : `${whole(millis, HOUR)}h ${two(whole(millis % HOUR, MINUTE))}`
/** "4:07" or "1:04:07", for a running timer. */
export function stopwatch(/** @type {number} */ millis) {
  const s = whole(millis, 1000)
  const minutes = Math.floor(s / 60) % 60
  return s >= 3600 ? `${Math.floor(s / 3600)}:${two(minutes)}:${two(s % 60)}` : `${minutes}:${two(s % 60)}`
}

/** "3.5" from 3.45: one decimal, a half rounded up from the number as it is written. */
function oneDecimal(value) {
  const text = String(value)
  if (text.includes('e')) return value < 1 ? '0.0' : `${Math.trunc(value)}.0`
  const [ones, rest = '0'] = text.split('.')
  const tenths = Number(ones) * 10 + Number(rest[0]) + (Number(rest[1] ?? 0) >= 5 ? 1 : 0)
  return `${Math.floor(tenths / 10)}.${tenths % 10}`
}
/** "30 ml", "2.5 ml". */
export const ml = (/** @type {number} */ amount) => `${amount % 1 === 0 ? amount : oneDecimal(amount)} ml`

// An entry in words

/** "Wet", "Dirty" or "Mixed". */
export const nappyName = (/** @type {Entry} */ e) => e.wet && e.dirty ? 'Mixed' : e.dirty ? 'Dirty' : 'Wet'
/** "Breastfeed", "Formula", "Sleep", "Wet nappy", "Note". */
export const title = (/** @type {Entry} */ e) =>
  e.kind === 'NAPPY' ? `${nappyName(e)} nappy` : e.kind === 'BOTTLE' && e.milk ? label(e.milk) : label(e.kind)

/** What kind and time don't say: "Left 12m, right 8m", "30 ml", "Yellow", "1h 05m so far". Null if there is nothing to add. @param {Entry} e @param {number} now */
export function detail(e, now) {
  switch (e.kind) {
    case 'SLEEP': return duration(elapsed(e, now)) + (isRunning(e) ? ' so far' : '')
    case 'BREAST': {
      const sides = sidesFed(e, now).map((side) => `${lower(side)} ${duration(feedingTime(e, now, side))}`).join(', ')
      return capital(sides) + (isPaused(e) ? ', paused' : isRunning(e) ? ' so far' : '') || null
    }
    case 'BOTTLE': return e.amountMl == null ? null : ml(e.amountMl)
    case 'NAPPY': return e.stool ? label(e.stool) : null
    default: return null
  }
}

/** The whole entry in one sentence, for screen readers. `by` is the name of who added it, if that needs saying. @param {Entry} e @param {number} now @param {string|null} [by] */
export function spoken(e, now, by = null) {
  const time = !isSpan(e) ? `at ${clock(e.start)}` : isRunning(e) ? `since ${clock(e.start)}, still running` : `${clock(e.start)} to ${clock(e.end)}`
  return [`${title(e)} ${time}`, detail(e, now), isBlank(noteWords(e)) ? null : noteWords(e), by && `added by ${by}`].filter(Boolean).join(', ')
}

/** For the confirmation strip: "30 ml formula", "Mixed nappy", "Breastfeed". */
export const headline = (/** @type {Entry} */ e) => e.amountMl == null ? title(e) : `${ml(e.amountMl)} ${e.milk ? lower(e.milk) : 'bottle'}`
/** "1:15 – 1:25 pm", "since 1:15 pm", "yesterday 1:20 pm". @param {Entry} e @param {number} now */
export function whenText(e, now) {
  const time = !isSpan(e) ? clock(e.start) : isRunning(e) ? `since ${clock(e.start)}` : clockRange(e.start, e.end)
  return [dayAside(e.start, now, now), time].filter(Boolean).join(' ')
}
/** What the time doesn't say: ["10m", "right?"], ["2h 05m"], ["yellow"], [the note]. Join with " · ". `guessed`: the side is a guess. @param {Entry} e @param {number} now @param {boolean} [guessed] @returns {string[]} */
export function facts(e, now, guessed = false) {
  const length = (time) => !isRunning(e) ? duration(time) : time >= MINUTE ? `${duration(time)} so far` : null
  switch (e.kind) {
    case 'BREAST': {
      const sides = SIDES.filter((side) => e.segments.some((s) => s.side === side))
      const which = sides.length === 1 ? lower(sides[0]) + (guessed ? '?' : '') : detail(e, now)
      return [length(feedingTime(e, now)), which && which.charAt(0).toLowerCase() + which.slice(1)].filter(Boolean)
    }
    case 'SLEEP': return [length(elapsed(e, now))].filter(Boolean)
    case 'NAPPY': return e.stool ? [lower(e.stool)] : []
    case 'NOTE': return isBlank(e.note) ? [] : [e.note]
    default: return []
  }
}
/** "45m ago", where that is easier to check than the time, else null. @param {Entry} e @param {number} now */
export const agoText = (e, now) =>
  isRunning(e) || e.kind === 'SLEEP' || now - e.start < MINUTE || now - e.start >= 12 * HOUR ? null : `${duration(now - e.start)} ago`

/** The last feed on the first screen: "Left 12m, Right 8m at 2:14 am", "Formula 30 ml at 2:14 am". Sides in the order they were used. */
export function describeFeed(/** @type {Entry} */ feed) {
  const at = ` at${NBSP}${clock(feed.start)}`
  if (feed.kind === 'BOTTLE') return [feed.milk ? label(feed.milk) : 'Bottle', feed.amountMl == null ? null : ml(feed.amountMl)].filter(Boolean).join(' ') + at
  const end = feed.end ?? feed.start
  const first = (side) => feed.segments.findIndex((s) => s.side === side)
  return sidesFed(feed, end).sort((a, b) => first(a) - first(b)).map((side) => `${label(side)} ${duration(feedingTime(feed, end, side))}`).join(', ') + at
}

/** Over a note in the summary: "Fri 25 Dec, 2:10 am", and what the words were written on unless that is just a note. */
export const noteHeading = (/** @type {Entry} */ e) => dayAndTime(e.start) + (e.kind === 'NOTE' ? '' : `, ${lower(e.kind)}`)

// The baby

/** The day of birth is day 0, as UK midwives count. Null before birth or if unset. @param {Baby} baby @param {string} date @returns {number|null} */
export function dayOfLife(baby, date) {
  const days = baby.born ? daysBetween(baby.born, date) : -1
  return days >= 0 ? days : null
}
/** "Day 4" for the first four weeks, else null. @param {Baby} baby @param {string} date */
export function earlyDay(baby, date) {
  const day = dayOfLife(baby, date)
  return day != null && day < 28 ? `Day ${day}` : null
}
/** "Day 4", then "6 weeks", then from three months "4 months". Null before birth or if unset. @param {Baby} baby @param {string} date */
export function age(baby, date) {
  const days = dayOfLife(baby, date)
  if (days == null) return null
  const months = monthsBetween(baby.born, date)
  return earlyDay(baby, date) ?? (months < 3 ? `${Math.floor(days / 7)} weeks` : `${months} months`)
}
/** The baby's name, or "Baby". */
export const babyName = (/** @type {Baby} */ baby) => isBlank(baby.name) ? 'Baby' : baby.name
/** "Pickle, day 4". @param {Baby} baby @param {string} date */
export const babyAndAge = (baby, date) => [babyName(baby), age(baby, date)?.toLowerCase()].filter(Boolean).join(', ')
