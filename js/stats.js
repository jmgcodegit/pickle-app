/**
 * Averages, and a bar for every day, over any stretch of the log: exactly as in the Android app (domain/Averages.kt), whose own numbers are in test/stats-cases.json.
 * Pure functions, like domain.js, which this stands on. Plain facts only: no targets, no judgement.
 *
 * @typedef {import('./format.js').Entry} Entry
 * @typedef {'LAST_DAY'|'TODAY'|'YESTERDAY'|'DAYS_3'|'DAYS_7'|'DAYS_14'|'DAYS_30'|'ALL'} Span
 * @typedef {{ count: number, average: number|null, shortest: number|null, longest: number|null, leftOut: number }} Mean  The average is null if there are too few
 *   to average; leftOut are gaps so long that something probably wasn't logged.
 * @typedef {{ count: number, withoutAmount: number, withAmount: number, ml: number, averageMl: number|null }} Bottles `ml` is all that was drunk in the period. The rest is
 *   about the whole feeds that had a bottle: the average is what one of them came to, and those `withoutAmount` had a bottle whose amount nobody wrote down, so they aren't in it.
 * @typedef {{ from: string, to: string, logged: boolean, feeds: number, ml: number, feedMl: number|null, feedGap: number|null, wet: number, dirty: number, sleepMillis: number }} Bar
 *   `feedMl`: what a feed with a bottle came to, on average, however few there were. Null if none had one with its amount.
 */
import { DAY, HOUR, MILKS, MINUTE, addDays, capital, clock, dateOf, dayName, daysBetween, duration, feedingTime, isFeed, isRunning, label, longDayName, ml, momentOf, noteHeading } from './format.js'
import { dayWindow, details, periodText, summarise } from './domain.js'
import { noteWords } from './counting.js'
import { sittings, timeFed } from './sittings.js'
import { isPumping } from './pumping.js'

export const SPANS = /** @type {{ id: Span, label: string, days?: number }[]} */ ([
  { id: 'LAST_DAY', label: '24 hours', days: 1 }, { id: 'TODAY', label: 'Today' }, { id: 'YESTERDAY', label: 'Yesterday' },
  { id: 'DAYS_3', label: '3 days', days: 3 }, { id: 'DAYS_7', label: '7 days', days: 7 }, { id: 'DAYS_14', label: '14 days', days: 14 }, { id: 'DAYS_30', label: '30 days', days: 30 },
  { id: 'ALL', label: 'All' }])
const spanOf = (id) => SPANS.find((it) => it.id === id)

/** Long enough for "a day" to mean something, and for charts. */
export const isLong = (/** @type {Span} */ id) => SPANS.indexOf(spanOf(id)) > 2

/** After this long something probably wasn't logged. */
export const LONGEST_GAP = 12 * HOUR
/** Fewer things than this say nothing about an average. */
const ENOUGH = 2
const MOST_DAYS = 31
const MOST_WEEKS = 53

const sum = (list, of = (x) => x) => list.reduce((total, x) => total + of(x), 0)
/** The place of the first that is at that moment or later, in a list in the order of [at]. */
function firstAt(list, moment, at) {
  let [low, high] = [0, list.length]
  while (low < high) {
    const middle = (low + high) >> 1
    if (at(list[middle]) < moment) low = middle + 1; else high = middle
  }
  return low
}
/** Of a list in the order of [at]. A long log is asked about each of its days, so it mustn't be gone through each time. */
const within = (list, { from, to }, at = (x) => x.start) => list.slice(firstAt(list, from, at), firstAt(list, to, at))

function mean(lengths) {
  const of = (which) => lengths.length ? which(...lengths) : null
  return { count: lengths.length, average: lengths.length < ENOUGH ? null : Math.floor(sum(lengths) / lengths.length), shortest: of(Math.min), longest: of(Math.max), leftOut: 0 }
}

/** [inFeeds] are the bottles of each whole feed, perhaps none, and [drunk] those of the period itself. */
function amounts(inFeeds, drunk) {
  const count = inFeeds.filter((it) => it.length).length
  const known = inFeeds.filter((it) => it.length && it.every((e) => e.amountMl != null)).map((it) => sum(it, (e) => e.amountMl))
  return { count, withoutAmount: count - known.length, withAmount: known.length, ml: sum(drunk, (e) => e.amountMl ?? 0), averageMl: known.length < ENOUGH ? null : sum(known) / known.length }
}

/** The log, sorted out once for every question about it. What starts after `now` hasn't happened yet, so it isn't there. @param {Entry[]} entries @param {number} now */
export function records(entries, now) {
  const past = entries.filter((e) => e.start <= now && !isPumping(e)).sort((a, b) => a.start - b.start)
  const feeds = past.filter(isFeed)
  const nappies = past.filter((e) => e.kind === 'NAPPY')
  const gaps = (starts) => starts.slice(1).map((at, i) => ({ at, length: at - starts[i] }))
  /** What is only another part of a feed neither ends a gap nor starts one. */
  const whole = sittings(feeds)
  const feedStarts = whole.map((it) => it.start)
  const wetStarts = nappies.filter((e) => e.wet).map((e) => e.start)
  const pooStarts = nappies.filter((e) => e.dirty).map((e) => e.start)
  const feedGaps = gaps(feedStarts)
  const wetGaps = gaps(wetStarts)
  const first = past[0]?.start ?? null
  const today = dateOf(now)

  /** Overlapping ones as one, because two parents may both log a nap. */
  const sleeps = []
  for (const e of past) {
    if (e.kind !== 'SLEEP') continue
    const next = { start: e.start, end: Math.min(e.end ?? now, now), finished: e.end != null && e.end <= now }
    if (next.start >= next.end) continue
    const last = sleeps.at(-1)
    if (last && next.start < last.end) Object.assign(last, { end: Math.max(last.end, next.end), finished: last.finished && next.finished })
    else sleeps.push(next)
  }

  /** The longest that is over, the first of them if there are two. */
  const longestSleep = sleeps.filter((it) => it.finished).reduce((most, it) => (!most || it.end - it.start > most.end - most.start ? it : most), null)

  const meanGap = (list, moments) => {
    const lengths = within(list, moments, (it) => it.at).map((it) => it.length)
    const likely = lengths.filter((it) => it <= LONGEST_GAP)
    return { ...mean(likely), leftOut: lengths.length - likely.length }
  }
  const slept = (from, to) => sum(sleeps.slice(firstAt(sleeps, from, (it) => it.end), firstAt(sleeps, to, (it) => it.start)), (it) => Math.max(Math.min(it.end, to) - Math.max(it.start, from), 0))
  const daysCovered = (from, to) => Math.max((to - Math.max(from, first ?? to)) / DAY, 1)

  /** A number is a moment, for everything since then. `from` and `to` are its edges; whatever starts, or for sleep ends, within `moments` (`to` exclusive) belongs to it. */
  function stretch(/** @type {Span|number} */ span) {
    if (typeof span === 'number') return { from: span, to: now, moments: { from: span, to: now + 1 } }
    const { days } = spanOf(span)
    if (days) return { from: now - days * DAY, to: now, moments: { from: now - days * DAY + 1, to: now + 1 } }
    if (span === 'YESTERDAY') { const day = dayWindow(addDays(today, -1)); return { ...day, moments: day } }
    const from = span === 'TODAY' ? dayWindow(today).from : first ?? now
    return { from, to: now, moments: { from, to: now + 1 } }
  }

  function averages(/** @type {Span|number} */ span) {
    const { from, to, moments } = stretch(span)
    const inside = within(feeds, moments)
    const begun = within(whole, moments)
    const breast = begun.filter((it) => it.breast.length)
    const finished = inside.filter((e) => e.kind === 'BREAST' && e.end != null)
    const fed = sum(finished, (e) => feedingTime(e, now))
    const bottles = inside.filter((e) => e.kind === 'BOTTLE')
    const changed = within(nappies, moments)
    return {
      days: daysCovered(from, to),
      /** When the log began, if the span would go back further, and always for ALL. */
      since: first !== null && (span === 'ALL' || ((typeof span === 'number' || spanOf(span).days) && first > from)) ? first : null,
      feeds: begun.length, feedGaps: meanGap(feedGaps, moments), breastfeeds: breast.length,
      breast: mean(breast.filter((it) => !it.breast.some(isRunning)).map((it) => timeFed(it, now))),
      leftPercent: fed === 0 ? null : Math.floor((200 * sum(finished, (e) => feedingTime(e, now, 'LEFT')) + fed) / (2 * fed)),
      bottles: amounts(begun.map((it) => it.bottles), bottles),
      byMilk: MILKS.map((milk) => { const of = (list) => list.filter((e) => e.milk === milk); return { milk, ...amounts(begun.map((it) => of(it.bottles)), of(bottles)) } }).filter((it) => it.count > 0 || it.ml > 0),
      wet: changed.filter((e) => e.wet).length, dirty: changed.filter((e) => e.dirty).length, wetGaps: meanGap(wetGaps, moments),
      sleepMillis: slept(from, to), sleeps: mean(within(sleeps.filter((it) => it.finished), moments, (it) => it.end).map((it) => it.end - it.start)),
    }
  }

  /**
   * Oldest first, up to today. Whole days, so that the first isn't lower only for having been cut off, but none from before the log began.
   * Weeks, if there would be too many: each ends on the weekday that today is. Numbers are for one day, on average if there are more.
   * `logged` is whether there was anything but sleep: nothing at all more likely means nobody logged than that nothing happened.
   */
  function bars(/** @type {Span} */ span) {
    if (!isLong(span) || first === null) return []
    const oldest = dateOf(Math.max(stretch(span).from, first))
    const count = daysBetween(oldest, today) + 1
    const back = (many) => Array.from({ length: many }, (_, i) => many - 1 - i)
    if (count <= MOST_DAYS) return back(count).map((ago) => bar(addDays(today, -ago), addDays(today, -ago)))
    return back(Math.min(Math.ceil(count / 7), MOST_WEEKS)).map((ago) => {
      const to = addDays(today, -7 * ago)
      const from = addDays(to, -6)
      return bar(from < oldest ? oldest : from, to)
    })
  }

  function bar(day, last) {
    const moments = { from: momentOf(day), to: momentOf(addDays(last, 1)) }
    const fed = within(feeds, moments)
    const begun = within(whole, moments)
    const sizes = begun.map((it) => it.size).filter((it) => it !== null)
    const changed = within(nappies, moments)
    const days = day === last ? 1 : daysCovered(moments.from, Math.min(moments.to, now))
    return {
      from: day, to: last, logged: within(past, moments).some((e) => e.kind !== 'SLEEP'),
      feeds: begun.length / days, ml: sum(fed, (e) => e.amountMl ?? 0) / days, feedMl: sizes.length ? sum(sizes) / sizes.length : null, feedGap: meanGap(feedGaps, moments).average,
      wet: changed.filter((e) => e.wet).length / days, dirty: changed.filter((e) => e.dirty).length / days, sleepMillis: Math.floor(slept(moments.from, moments.to) / days),
    }
  }

  /** Between feeds, as in `averages`, for the gaps that end within `moments`. */
  const gapsIn = (moments) => meanGap(feedGaps, moments)

  /**
   * The longest gap that ends in `span`, however long, or the one still going on, if now belongs to `span` and that is longer: { length, soFar }.
   * Null if there is neither. While she is feeding, nobody is waiting for a feed.
   */
  function longest(/** @type {Span|number} */ span) {
    const { moments } = stretch(span)
    const of = (starts, isOver = false) => {
      const length = within(gaps(starts), moments, (it) => it.at).reduce((most, it) => Math.max(most, it.length), -1)
      const waiting = starts.length && !isOver && now >= moments.from && now < moments.to ? now - starts.at(-1) : -1
      return waiting > Math.max(length, 0) ? { length: waiting, soFar: true } : length < 0 ? null : { length, soFar: false }
    }
    return { feeds: of(feedStarts, feeds.some(isRunning)), wet: of(wetStarts), poos: of(pooStarts) }
  }

  /** One whole day. @param {string} date @returns {Bar} */
  const day = (date) => bar(date, date)

  return { first, stretch, averages, bars, day, gapsIn, longest, longestSleep }
}

// ---- In words ----

const NOT_ENOUGH = 'not enough yet'
/** "8.3", "8". */
export const number = (/** @type {number} */ value) => ml(value).replace(/(\.0)? ml$/, '')

/** What is asked for first, as { id, label, value, basis }. There is nothing about the breast or the bottle if she had none. @param {ReturnType<ReturnType<typeof records>['averages']>} a */
export function firstAverages(a) {
  const average = (id, name, value, count, of) => ({ id, label: name, value: value ?? '–', basis: value === null ? NOT_ENOUGH : `average of ${count} ${of}` })
  return [
    average('gap', 'Between feeds', a.feedGaps.average === null ? null : duration(a.feedGaps.average), a.feedGaps.count, 'gaps'),
    a.breastfeeds > 0 && average('breast', 'Breastfeed', a.breast.average === null ? null : duration(a.breast.average), a.breast.count, 'feeds'),
    a.bottles.count > 0 && average('bottle', 'Bottle', a.bottles.averageMl === null ? null : ml(a.bottles.averageMl), a.bottles.withAmount, 'feeds'),
  ].filter(Boolean)
}

const leftOut = (gaps) => gaps.leftOut === 0 ? null : `${gaps.leftOut} longer than 12 hours, probably not logged`

/** The rest as [label, value], in reading order: feeds, nappies, and sleep last, if wanted. @returns {[string, string][]} */
export function moreAverages(a, /** @type {Span} */ span, /** @type {boolean} */ sleep) {
  const lines = []
  const add = (name, value) => value !== null && lines.push([name, value])
  const { feedGaps, breast, leftPercent, byMilk, bottles, wetGaps, sleeps, days } = a
  if (feedGaps.average !== null) add('Shortest and longest between feeds', `${duration(feedGaps.shortest)} and ${duration(feedGaps.longest)}`)
  add('Left out between feeds', leftOut(feedGaps))
  if (breast.average !== null && leftPercent !== null) add('Left and right', `${leftPercent}% and ${100 - leftPercent}% of feeding time`)
  if (byMilk.length > 1) {
    const parts = byMilk.filter((it) => it.averageMl !== null).map((it) => `${label(it.milk).toLowerCase()} ${ml(it.averageMl)}`)
    if (parts.length) add('Of each milk in a feed', capital(parts.join(', ')))
  }
  if (bottles.averageMl !== null && bottles.withoutAmount > 0) add('Feeds with an amount missing', `${bottles.withoutAmount}, not in the average`)
  if (isLong(span)) {
    add('Feeds a day', number(a.feeds / days))
    if (bottles.ml > 0) add('By bottle a day', ml(bottles.ml / days))
    add('Wet nappies a day', number(a.wet / days))
    add('Dirty nappies a day', number(a.dirty / days))
  }
  if (a.wet > 0) add('Between wet nappies', wetGaps.average === null ? `– (${NOT_ENOUGH})` : `${duration(wetGaps.average)}, average of ${wetGaps.count}`)
  add('Left out between wet nappies', leftOut(wetGaps))
  if (sleep) {
    if (isLong(span)) add('Sleep a day', duration(a.sleepMillis / days))
    if (sleeps.average !== null) add('One sleep', `${duration(sleeps.average)}, average of ${sleeps.count}, longest ${duration(sleeps.longest)}`)
  }
  return lines
}

/** The span in words that still make sense when read later. @param {Span} span @param {number} now @param {import('./format.js').Baby} baby @param {number|null} [since] when the log began, if that says more */
export function spanText(span, now, baby, since = null) {
  if (span === 'TODAY' || span === 'YESTERDAY') return periodText(span, now, baby)
  const today = dateOf(now)
  const until = `to ${clock(now)} ${dayName(today)}`
  const day = since === null ? null : dateOf(since)
  const from = day && dayName(day) + (day.slice(0, 4) === today.slice(0, 4) ? '' : ` ${Number(day.slice(0, 4))}`)
  if (span === 'ALL') return from ? `Everything since ${from}, ${until}` : 'Everything'
  return [`Last ${spanOf(span).label}`, from && `since ${from}`, until].filter(Boolean).join(', ')
}

const dateOnly = (date) => dayName(date).replace(/^\S+ /, '')
/** "Fri 25 Dec", or "9 Nov – 15 Nov" for a week. */
export const barName = (bar) => bar.from === bar.to ? dayName(bar.from) : `${dateOnly(bar.from)} – ${dateOnly(bar.to)}`
export const longBarName = (bar) => bar.from === bar.to ? longDayName(bar.from) : `${longDayName(bar.from)} to ${longDayName(bar.to)}, a day on average`

/** The finer points of domain.js, with sleep last or not at all, and without what the averages beside them say better. @param {import('./domain.js').Summary} s @param {boolean} sleep */
export function finerPoints(s, sleep, averages = null) {
  const lines = details(s).filter(([name]) => !(name === 'Longest gap between these feeds' && averages?.feedGaps.average != null))
  const isSleep = ([name]) => name === 'Longest sleep'
  return [...lines.filter((it) => !isSleep(it)), ...(sleep && averages?.sleeps.average == null ? lines.filter(isSleep) : [])]
}

/** "8 feeds, 60 ml by bottle, 5 wet, 3 dirty". @param {import('./domain.js').Summary} s @param {boolean} sleep */
export const countsInWords = (s, sleep) => [s.feeds === 1 ? '1 feed' : `${s.feeds} feeds`, s.bottleMl > 0 && `${ml(s.bottleMl)} by bottle`, `${s.wet} wet`, `${s.dirty} dirty`,
  sleep && `${duration(s.sleepMillis)} sleep`].filter(Boolean).join(', ')

/**
 * To read out, share or copy. The last 24 hours stay as short as a midwife needs them, with one line more.
 * @param {{ heading: string, period: string, span: Span, sums: import('./domain.js').Summary, averages: ReturnType<ReturnType<typeof records>['averages']>, sleep: boolean }} about
 */
export function shareText({ heading, period, span, sums, averages: a, sleep }) {
  const lines = [heading, period, '', `Feeds: ${sums.feeds}`, `Wet nappies: ${sums.wet}`, `Dirty nappies: ${sums.dirty}`]
  if (sleep) lines.push(`Sleep: ${duration(sums.sleepMillis)}`)
  const isShort = span === 'LAST_DAY'
  const finer = finerPoints(sums, sleep, isShort ? null : a)
  if (finer.length) lines.push('', ...finer.map(([name, value]) => `${name}: ${value}`))
  if (isShort) {
    const said = [a.feedGaps.average !== null && `Average time between feeds: ${duration(a.feedGaps.average)}`, a.bottles.averageMl !== null && `Average bottle in a feed: ${ml(a.bottles.averageMl)}`].filter(Boolean)
    if (said.length) lines.push(said.join('. '))
  } else {
    lines.push('', 'Averages', ...firstAverages(a).map((it) => `${it.label}: ${it.value === '–' ? '' : `${it.value}, `}${it.basis}`), ...moreAverages(a, span, sleep).map(([name, value]) => `${name}: ${value}`))
  }
  if (sums.notes.length) lines.push('', 'Notes', ...sums.notes.map((e) => `${noteHeading(e)}: ${noteWords(e).trim()}`))
  // An unbreakable space makes a text message cost more and is awkward to search for.
  return lines.join('\n').trimEnd().replaceAll('\u00A0', ' ')
}
