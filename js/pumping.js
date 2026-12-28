/**
 * What the log says about pumping, and when the next one is planned. Facts and her own plan only: nothing here says how often it should be or how much, and nothing here goes into
 * any figure about the baby. Exactly as in the Android app (domain/Pumping.kt): test/pump/cases.json holds both to it. Pure, like domain.js.
 *
 * @typedef {import('./format.js').Entry} Entry
 * @typedef {import('./pump.js').PumpPlan} PumpPlan
 * @typedef {{ plan: PumpPlan, due: number|null, later: number[] }} NextPumps  due: the next one, perhaps already past, or null if the plan counts from one to the next and there
 *   was none in the last 24 hours. later: those after it in the 24 hours from now, if it is done by then, or else now.
 * @typedef {{ count: number, ml: number|null, left: number|null, right: number|null, withoutAmount: number, minutes: number|null, given: number|null }} PumpFigures
 *   ml: all of it, as far as it was written down. left, right: what of that was told apart by side. given: bottles of expressed milk and colostrum in the same time. Null: not known.
 */
import { DAY, HOUR, MINUTE, addDays, clock, dateOf, daysBetween, duration, isAhead, ml, momentOf } from './format.js'
import { markedOf } from './marked.js'
import { isPlanned, minutesOf, mlOf } from './pump.js'

/** A pump this shortly before a fixed time was for that time. */
const COUNTS_FOR = HOUR
/** After this long without one, the time after the last one says nothing any more. */
const FORGOTTEN = DAY
/** A feed and a pump this near to each other are worth a word. */
const CLOSE_TOGETHER = 30 * MINUTE
/** Longer than this between two, one probably wasn't logged. As between feeds (stats.js). */
const LONGEST_GAP = 12 * HOUR

export const pumpedIn = (/** @type {Entry} */ e) => { const it = markedOf(e); return it?.type === 'pumped' ? it : null }
export const pumpPlanIn = (/** @type {Entry} */ e) => { const it = markedOf(e); return it?.type === 'pumpPlan' ? it : null }
/** About the mother, not about the baby: kept as a note, but no figure about the baby and no page about her may know of it. */
export const isPumping = (/** @type {Entry} */ e) => pumpedIn(e) !== null || pumpPlanIn(e) !== null
export const withoutPumping = (/** @type {Entry[]} */ entries) => entries.filter((e) => !isPumping(e))

const byStart = (a, b) => a.start - b.start || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
const total = (list) => { const known = list.filter((it) => it != null); return known.length ? known.reduce((a, b) => a + b) : null }

/** The times she pumped, oldest first, without those whose time is still to come. @param {Entry[]} entries @param {number} now */
export const pumps = (entries, now) => entries.filter((e) => !isAhead(e, now) && pumpedIn(e)).sort(byStart)
/** The note with the plan that counts, if there is one, also if it says that there is no plan. @param {Entry[]} entries @returns {Entry|null} */
export const pumpPlanNote = (entries) => entries.filter(pumpPlanIn).sort(byStart).at(-1) ?? null

/** Null without a plan. @param {Entry[]} entries @param {number} now @returns {NextPumps|null} */
export function nextPumps(entries, now) {
  const note = pumpPlanNote(entries)
  const plan = note && pumpPlanIn(note)
  if (!plan || !isPlanned(plan)) return null
  const last = pumps(entries, now).at(-1)?.start ?? null
  const until = now + DAY
  if (plan.every === null) {
    const done = Math.max(last === null ? note.start : last + COUNTS_FOR, note.start)
    const times = timesBetween(plan, Math.min(done, now) - DAY, Math.max(done, now) + 2 * DAY)
    const due = times.findLast((it) => it > done && it <= now) ?? times.find((it) => it > Math.max(done, now))
    return { plan, due, later: times.filter((it) => it > Math.max(due, now) && it <= until) }
  }
  if (last === null || now - last > FORGOTTEN) return { plan, due: null, later: [] }
  const due = after(plan, last)
  const later = []
  for (let at = after(plan, Math.max(due, now)); at <= until; at = after(plan, at)) later.push(at)
  return { plan, due, later }
}

const timeOn = (day, minutes) => momentOf(day, `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`)

/** The one after a pump at [at]. */
function after({ every, night }, at) {
  const next = at + every * MINUTE
  if (!night) return next
  const day = dateOf(next)
  for (const evening of [addDays(day, -1), day]) {
    const from = timeOn(evening, night.from)
    const to = timeOn(night.to > night.from ? evening : addDays(evening, 1), night.to)
    // The one that may fall into the night has been, or is what comes next.
    if (next >= from && next < to) return night.once && at < from ? next : to
  }
  return next
}

function timesBetween({ times }, from, to) {
  const all = new Set()
  for (let day = dateOf(from); momentOf(day) <= to; day = addDays(day, 1)) for (const it of times) all.add(timeOn(day, it))
  return [...all].sort((a, b) => a - b)
}

/** "Next pump about 5:20 pm". Never late, never missed: the time has been, and it can be whenever suits. @param {NextPumps} next @param {number} now */
export const nextWords = ({ plan, due }, now) => due === null ? `Next pump: ${duration(plan.every * MINUTE)} after the one you log next` : due > now ? `Next pump about ${clock(due)}` : 'Next pump whenever suits'

/** "Close to the next feed, about 5:10 pm", or null. @param {NextPumps} next @param {number|null} feedDue @param {number} now */
export function withFeed({ due }, feedDue, now) {
  // A feed that was expected hours ago has probably not been logged.
  if (due === null || feedDue === null || now - feedDue > HOUR || Math.abs(Math.max(due, now) - Math.max(feedDue, now)) > CLOSE_TOGETHER) return null
  return feedDue > now ? `Close to the next feed, about ${clock(feedDue)}` : due > now ? 'A feed is expected about now' : 'A feed is expected about now too'
}

/** "left 40 ml, right 35 ml, side not logged 80 ml". Null if no side was told. @param {PumpFigures} it */
export function bySide({ ml: all, left, right }) {
  if (left === null && right === null) return null
  const rest = all - (left ?? 0) - (right ?? 0)
  return [left !== null && `left ${ml(left)}`, right !== null && `right ${ml(right)}`, rest > 0.05 && `side not logged ${ml(rest)}`].filter(Boolean).join(', ')
}

const given = (entries, now) => entries.filter((e) => e.kind === 'BOTTLE' && !isAhead(e, now) && (e.milk === 'EXPRESSED' || e.milk === 'COLOSTRUM'))

/** @returns {PumpFigures} */
function figures(done, bottles) {
  const those = done.map(pumpedIn)
  return {
    count: those.length, ml: total(those.map(mlOf)), left: total(those.map((it) => it.left?.ml)), right: total(those.map((it) => it.right?.ml)),
    withoutAmount: those.filter((it) => mlOf(it) === null).length, minutes: total(those.map(minutesOf)), given: total(bottles.map((e) => e.amountMl)),
  }
}

/** Plain facts about the pumps that began `from` (inclusive) `to` (exclusive). @param {Entry[]} entries @param {{ from: number, to: number }} moments @param {number} now */
export function pumpFigures(entries, { from, to }, now) {
  const inside = (e) => e.start >= from && e.start < to
  return figures(pumps(entries, now).filter(inside), given(entries, now).filter(inside))
}

/** From the start of one to the start of the next, for those in the last 7 days. @param {Entry[]} entries @param {number} now @returns {import('./stats.js').Mean} */
export function pumpGaps(entries, now) {
  const starts = pumps(entries, now).map((e) => e.start)
  const gaps = starts.slice(1).map((at, i) => [at, at - starts[i]]).filter(([at]) => at > now - 7 * DAY).map(([, length]) => length)
  const likely = gaps.filter((it) => it <= LONGEST_GAP)
  const of = (which) => (likely.length ? which(...likely) : null)
  return { count: likely.length, average: likely.length < 2 ? null : Math.floor(total(likely) / likely.length), shortest: of(Math.min), longest: of(Math.max), leftOut: gaps.length - likely.length }
}

/** The last so many days up to today, midnight to midnight, oldest first, but none from before the first pump. @param {Entry[]} entries @param {number} days @param {number} now @returns {{ date: string, figures: PumpFigures }[]} */
export function pumpDays(entries, days, now) {
  const all = pumps(entries, now)
  if (!all.length) return []
  const today = dateOf(now)
  const count = Math.min(days, Math.max(daysBetween(dateOf(all[0].start), today), 0) + 1)
  const bottles = given(entries, now)
  return Array.from({ length: count }, (_, i) => addDays(today, i + 1 - count)).map((date) => ({ date, figures: figures(all.filter((e) => dateOf(e.start) === date), bottles.filter((e) => dateOf(e.start) === date)) }))
}
