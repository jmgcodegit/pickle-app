/**
 * How the days of a chart compare with those before, and what the guidance says for each of them. The numbers are always told. That they go up or down is only said when it is more
 * than chance, and never that nothing has changed: over so few days most real changes can't be told from chance. More isn't better here, and what is low for the age is the business
 * of "Worth a call". Exactly as in the Android app (domain/Trends.kt), whose own examples are in test/trends-cases.json; the rules are in js/targetwords.js. Pure, like domain.js.
 *
 * @typedef {import('./format.js').Entry} Entry
 * @typedef {'FEEDS'|'GAP'|'ML'|'SIZE'|'WET'|'POOS'} TrendOf The charts that have a trend.
 * @typedef {{ now: number, before: number, way: 'UP'|'DOWN'|null, days: number, daysBefore: number, isPeriodBefore: boolean, period: number }} Trend Averages of the days counted. `way` is null if it
 *   may be chance, which doesn't mean that nothing has changed. `isPeriodBefore`: compared with the time before the chart, `period` days long, or else with its own first half.
 * @typedef {{ low: number, high: number|null }} Level At least `low`, or from there to `high`.
 * @typedef {{ levels: (Level|null)[], words: (string|null)[], isBand: boolean }} ChartGuide A level for each bar and the words for it, null where there is none for that age.
 * @typedef {{ trends: Record<TrendOf, Trend|null>, words: Record<TrendOf, string>, guides: Partial<Record<TrendOf, ChartGuide>>, isTooFew: boolean }} Trends
 */
import { HOUR, MINUTE, addDays, dateOf, dayWindow, daysBetween, duration, isFeed } from './domain.js'
import { LONGEST_GAP, SPANS, number } from './stats.js'
import { bandOn, bottleMilk } from './targets.js'
import { TREND_FACTOR, UP_IN_THE_FIRST_WEEK, guideRules, trendLines, trendMinDays } from './targetwords.js'
import { allOf, toGoBy, untilDay } from './weights.js'

export const TOO_FEW_DAYS = 'Too few days to compare'
/** A day has to have this much of a long silence to be left out for it. */
const SILENT = 6 * HOUR

const sum = (list, of = (x) => x) => list.reduce((all, it) => all + of(it), 0)
const average = (list) => sum(list) / list.length
const record = (pairs) => /** @type {any} */ (Object.fromEntries(pairs))

const VALUES = { FEEDS: (bar) => bar.feeds, GAP: (bar) => (bar.feedGap === null ? null : bar.feedGap / MINUTE), ML: (bar) => bar.ml, SIZE: (bar) => bar.feedMl, WET: (bar) => bar.wet, POOS: (bar) => bar.dirty }

/**
 * [bars] are those of [span] in [log]. Null if it has none.
 * @param {Entry[]} entries @param {ReturnType<typeof import('./stats.js').records>} log @param {import('./stats.js').Bar[]} bars
 * @param {{ born: string|null, weights: import('./weights.js').Weights, span: import('./stats.js').Span, now: number }} about @returns {Trends|null}
 */
export function trends(entries, log, bars, { born, weights, span, now }) {
  const all = entries.filter((e) => e.kind !== 'NOTE' && e.start <= now).sort((a, b) => a.start - b.start)
  if (!bars.length || !all.length) return null
  const today = dateOf(now)
  const begins = dateOf(all[0].start)
  const silent = silences(all, now)

  /** Whole days with nothing plainly missing. The one on which the log begins isn't whole. */
  const counted = (from, count) => Array.from({ length: count }, (_, i) => addDays(from, i)).filter((day) => {
    if (day <= begins || day >= today) return false
    const whole = dayWindow(day)
    return !silent.some((it) => Math.min(it.to, whole.to) - Math.max(it.from, whole.from) >= SILENT)
  }).map(log.day).filter((it) => it.feeds > 0)

  const { days } = SPANS.find((it) => it.id === span)
  const length = days ?? Math.max(daysBetween(begins, today) - 1, 0)
  const [, least] = trendMinDays.find(([most]) => length <= most) ?? trendMinDays.at(-1)
  const these = counted(addDays(today, -length), length)
  const before = days ? counted(addDays(today, -2 * length), length) : []
  const unknown = new Set(all.filter((e) => e.kind === 'BOTTLE' && e.amountMl == null).map((e) => dateOf(e.start)))
  const compared = trendLines.map((line) => {
    const isMilk = line.of === 'ML' || line.of === 'SIZE'
    const values = (list) => list.filter((it) => !isMilk || !unknown.has(it.from)).map(VALUES[line.of]).filter((it) => it !== null)
    return [line.of, compare(line, values(these), values(before), least, length)]
  })
  const inFirstWeek = Boolean(born) && these.length > 0 && daysBetween(born, these[0].from) <= 7 && daysBetween(born, these.at(-1).to) <= 14
  return {
    trends: record(compared), words: record(compared.map(([of, it]) => [of, trendWords(of, it, inFirstWeek)])), guides: guidesFor(all, bars, born, weights, today), isTooFew: compared.every(([, it]) => it === null),
  }
}

/** Half a day or longer without anything logged. */
function silences(all, now) {
  const found = []
  let until = all[0].start
  for (const e of all) {
    if (e.start - until >= LONGEST_GAP) found.push({ from: until, to: e.start })
    until = Math.max(until, e.end ?? e.start)
  }
  if (now - until >= LONGEST_GAP) found.push({ from: until, to: now })
  return found
}

/** With the days before, if there are [least] of them, or else the later half of [these] with the earlier. An odd one in the middle is left out. @returns {Trend|null} */
function compare(line, these, before, least, period) {
  if (these.length < least) return null
  const isPeriodBefore = before.length >= least
  const half = Math.floor(these.length / 2)
  const a = isPeriodBefore ? before : these.slice(0, half)
  const b = isPeriodBefore ? these : these.slice(these.length - half)
  const middle = (average(a) + average(b)) / 2
  const change = average(b) - average(a)
  const squares = (list) => { const mean = average(list); return sum(list, (it) => (it - mean) * (it - mean)) }
  const usual = Math.max(line.scatterMin, line.scatterRoot ? Math.sqrt(middle) : line.scatterShare * middle)
  const own = a.length + b.length > 2 ? Math.sqrt((squares(a) + squares(b)) / (a.length + b.length - 2)) : 0
  const isMore = Math.abs(change) >= TREND_FACTOR * Math.max(usual, own) * Math.sqrt(1 / a.length + 1 / b.length) && Math.abs(change) >= Math.max(line.change, line.changeShare * middle)
  return { now: average(b), before: average(a), way: !isMore ? null : change > 0 ? 'UP' : 'DOWN', days: b.length, daysBefore: a.length, isPeriodBefore, period }
}

/** "Up: 410 ml a day, 380 the 7 days before", "8.3 a day in the last 3 full days, 7.7 in the first 3". */
function trendWords(of, trend, inFirstWeek) {
  if (!trend) return TOO_FEW_DAYS
  const amount = (value) => (of === 'GAP' ? duration(Math.trunc(value * MINUTE)) : of === 'ML' || of === 'SIZE' ? String(Math.round(value)) : number(value))
  const oneDay = !trend.isPeriodBefore && trend.days === 1
  const unit = of === 'ML' ? (oneDay ? ' ml' : ' ml a day') : of === 'SIZE' ? ' ml a feed' : of === 'GAP' || oneDay ? '' : ' a day'
  const [now, before] = [amount(trend.now) + unit, amount(trend.before)]
  const words = trend.isPeriodBefore ? `${now}, ${before} the ${trend.period} days before` : oneDay ? `${now} on the last full day, ${before} on the first`
    : `${now} in the last ${trend.days} full days, ${before} in the first\u00A0${trend.daysBefore}`
  const way = { UP: 'Up: ', DOWN: 'Down: ' }[trend.way] ?? ''
  return way + words + (trend.way === 'UP' && inFirstWeek && (of === 'ML' || of === 'WET') ? `. ${UP_IN_THE_FIRST_WEEK}` : '')
}

/** @returns {Trends['guides']} */
function guidesFor(all, bars, born, weights, today) {
  if (!born) return {}
  const { from } = dayWindow(bars[0].from)
  const fed = all.filter((e) => isFeed(e) && e.start >= from)
  const milk = !fed.length ? null : fed.every((e) => e.kind === 'BOTTLE' && e.milk === 'FORMULA') ? 'onlyFormula' : 'anyBreastMilk'

  /** An average, like the bar, if that is of more than one day. */
  const levels = (on) => bars.map((bar) => {
    const days = Array.from({ length: daysBetween(bar.from, bar.to > today ? today : bar.to) + 1 }, (_, i) => addDays(bar.from, i)).map((day) => on(day, daysBetween(born, day)))
    return days.includes(null) ? null : { low: average(days.map((it) => it.low)), high: days.some((it) => it.high === null) ? null : average(days.map((it) => it.high)) }
  })
  const guide = (of, list, words) => (list.some(Boolean) ? [[of, { levels: list, words, isBand: list.some((it) => it && it.high !== null) }]] : [])
  const rules = guideRules.filter((it) => it.milk === 'any' || it.milk === milk)
  const counts = [...new Set(rules.map((it) => it.of))].flatMap((of) => {
    const rule = (day) => rules.find((it) => it.of === of && day >= it.fromDays && day <= it.toDays) ?? null
    return guide(of, levels((_, day) => { const it = rule(day); return it && { low: it.atLeast, high: null } }), bars.map((bar) => rule(daysBetween(born, bar.to))?.words ?? null))
  })
  const bottles = fed.filter((e) => e.kind === 'BOTTLE')
  // Beside breastfeeds the bars aren't all there was, so there is nothing to hold against a range.
  if (!bottles.length || bottles.length < fed.length || !allOf(weights).length) return record(counts)
  const kind = bottleMilk(bottles)
  const band = levels((date, day) => { const it = bandOn(day, (toGoBy(untilDay(weights, date)) ?? allOf(weights)[0]).grams, kind); return it && { low: it.low, high: it.high } })
  return record([...counts, ...guide('ML', band, band.map((it) => it && 'Usual range for the age and weight'))])
}
