/**
 * How much milk is usual in 24 hours at the baby's age and weight, and where the log stands in it. The numbers and words are in js/targetwords.js, each checked against its page.
 * It is never something to reach: babies are fed when they ask, and what they have at the breast can't be measured. Exactly as in the Android app (domain/Targets.kt), whose own
 * examples are in test/targets-cases.json. Pure, like domain.js.
 *
 * @typedef {import('./format.js').Entry} Entry
 * @typedef {'FORMULA'|'EXPRESSED'|'MIXED'} BottleMilk What all the bottles of a time were. Colostrum is expressed, and a bottle whose milk wasn't said could be either.
 * @typedef {{ low: number, middle: number, high: number }} Band Millilitres in 24 hours.
 * @typedef {{ band: Band, weighing: import('./weights.js').Weighing, oldBy: number|null, words: string }} Target A band and the weight it goes by: "for 3.42 kg, weighed Thu 24 Dec.".
 *   `oldBy` is how many days ago the last weighing was, if that is too long.
 * @typedef {'BELOW'|'LOWER_END'|'WITHIN'|'ABOVE'} Place Where 24 hours of bottles stand. LOWER_END is within the range as well.
 * @typedef {'BREAST'|'NO_BIRTH_DATE'|'NO_WEIGHT'|'TOO_OLD'|'WATCHED'|'SMALL'|'NO_AMOUNT'|'NOT_COVERED'|'OLD_WEIGHT'|'LONG_PERIOD'|'FIRST_DAYS'|'FIRST_WEEK'} NoPlace
 *   Why nothing is said about where they stand. The first that holds is said.
 * @typedef {{ ml: number, low: number, high: number, feeds: number, anyWeight: boolean, words: string }} OneFeed What an average feed came to, and what is usual for one. `anyWeight`: from a
 *   page that gives it by age alone, or else the band shared out over `feeds`.
 * @typedef {{ ml: number, shownMl: number, byMilk: { milk: import('./format.js').Milk|null, ml: number }[], shownByMilk: { milk: import('./format.js').Milk|null, ml: number }[], isAverage: boolean,
 *   target: Target|null, place: Place|null, noPlace: NoPlace|null, feeds: number, oneFeed: OneFeed|null, aFeed: string|null }} Drunk
 *   What was given by bottle in 24 hours, or in an average 24 hours of a longer time. `byMilk` has only what has an amount; a null milk wasn't said. The bar and the words go by whole
 *   millilitres: `shownByMilk` adds up to `shownMl`. `feeds`: whole ones in 24 hours, to divide by. `oneFeed` is null if a feed was at the breast or has no amount, or if the log can't tell how many.
 */
import { DAY, MILKS, dateOf, dayName, daysBetween, isFeed, label, ml as inMl } from './domain.js'
import { LONGEST_GAP, isLong, records } from './stats.js'
import { targetText, usualAtMost, usualEachFeed, usualFeeds, usualPerKilo, weightOldAfter } from './targetwords.js'
import { latestOf, lostPercent, toGoBy, untilDay, weighingInWords, weightWords, weights as weightsOf } from './weights.js'

const sum = (list, of = (x) => x) => list.reduce((all, it) => all + of(it), 0)
const on = (rows, day) => rows.find((it) => day >= it.fromDays && day <= it.toDays) ?? null
/** To the nearest 5: more would look as if anyone knew. */
const toFive = (ml) => Math.round(ml / 5) * 5

const limitOf = (day, milk) => on(usualAtMost.filter((it) => it.milk === milk), day)
const forWeight = (perKilo, grams, limit) => Math.min((perKilo * grams) / 1000, limit ?? Infinity)

function exactBand(day, grams, milk) {
  const need = on(usualPerKilo, day)
  const most = limitOf(day, milk)
  return need && { low: forWeight(need.low, grams, most?.low), middle: forWeight(need.middle, grams, most?.middle), high: forWeight(need.high, grams, most?.high) }
}
/** Null at an age for which there are no numbers. @param {number} dayOfLife @param {number} grams @param {BottleMilk} milk @returns {Band|null} */
export function bandOn(dayOfLife, grams, milk) {
  const it = exactBand(dayOfLife, grams, milk)
  return it && { low: toFive(it.low), middle: toFive(it.middle), high: toFive(it.high) }
}

/** What these bottles were. @param {Entry[]} bottles @returns {BottleMilk} */
export const bottleMilk = (bottles) => !bottles.length ? 'MIXED' : bottles.every((e) => e.milk === 'FORMULA') ? 'FORMULA' : bottles.every((e) => e.milk === 'EXPRESSED' || e.milk === 'COLOSTRUM') ? 'EXPRESSED' : 'MIXED'

/**
 * For the 24 hours up to `to`, or an average of those since `from`. Each 24 hours go by the day on which they began: nobody has said at what hour the baby was born, so the day
 * may be one out. @param {number} from @param {number} to @param {string} born @param {import('./weights.js').Weights} weights @param {BottleMilk} milk @returns {Target|null}
 */
export function targetFor(from, to, born, weights, milk) {
  const today = dateOf(to - 1)
  const known = untilDay(weights, today)
  const weighing = toGoBy(known)
  if (!weighing) return null
  const bands = []
  let end = to
  do {
    const start = end - DAY
    // Nobody drank before the birth.
    const band = exactBand(Math.max(daysBetween(born, dateOf(start)), 0), weighing.grams, milk)
    if (!band) return null
    bands.push([band, Math.max(end - Math.max(start, from), 1)])
    end = start
  } while (end > from)
  const length = sum(bands, (it) => it[1])
  const mean = (name) => toFive(sum(bands, ([band, long]) => band[name] * long) / length)
  const latest = latestOf(known)
  const ago = daysBetween(latest.day, today)
  const isOld = ago > (on(weightOldAfter, daysBetween(born, today))?.value ?? 0)
  const isRegained = !known.birth || latest.grams >= known.birth.grams
  return {
    band: { low: mean('low'), middle: mean('middle'), high: mean('high') }, weighing, oldBy: isOld ? ago : null,
    words: `for ${weighingInWords(weighing)}${!weighing.atBirth ? `, weighed ${dayName(weighing.day)}.` : isRegained ? ', the birth weight.' : `. ${targetText.byBirthWeight}`}`,
  }
}

export const KIND_NOT_SAID = 'Kind not said'
const milkName = (milk) => (milk ? label(milk) : KIND_NOT_SAID).toLowerCase()

/** Under this at birth, in grams, these numbers aren't meant. */
const SMALL_AT_BIRTH = 2500
/** Per cent of the weight at birth. */
const LOST_A_LOT = 10
/** Fewer or more feeds a day than this are more likely gaps in the log, or sips. */
const believable = (feeds) => feeds >= 4 && feeds <= 14
const NO_FEED_SIZE = ['BREAST', 'NO_BIRTH_DATE', 'TOO_OLD', 'WATCHED', 'SMALL', 'NO_AMOUNT', 'NOT_COVERED']
const FIRST_DAYS = 2
const FIRST_WEEK = 7

/** In whole millilitres that add up to [shown]: what is left over goes to those that lost most by rounding down. */
function inWhole(byMilk, shown) {
  const down = byMilk.map((it) => ({ ...it, ml: Math.trunc(it.ml) }))
  const lost = byMilk.map((it, i) => [it.ml - down[i].ml, i]).sort((a, b) => b[0] - a[0] || a[1] - b[1])
  for (const [, i] of lost.slice(0, Math.max(shown - sum(down, (it) => it.ml), 0))) down[i].ml++
  return down
}

/**
 * For the period if that is long enough for an average day, else for the last 24 hours: "today" alone would be held against a whole day before it is over. They are only placed
 * if every feed was a bottle with an amount, and nothing seems to be missing. Null if there was no bottle.
 * @param {Entry[]} entries @param {{ born: string|null, span: import('./stats.js').Span, now: number, weights?: import('./weights.js').Weights, log?: ReturnType<typeof records> }} about @returns {Drunk|null}
 */
export function drunk(entries, { born: said, span, now, weights = weightsOf(entries, said, now), log = records(entries, now) }) {
  const asked = isLong(span) ? span : 'LAST_DAY'
  const stretch = log.stretch(asked)
  const averages = log.averages(asked)
  const fed = entries.filter((e) => isFeed(e) && e.start >= stretch.moments.from && e.start < stretch.moments.to).sort((a, b) => a.start - b.start)
  const bottles = fed.filter((e) => e.kind === 'BOTTLE')
  if (!bottles.length) return null
  const begins = entries.reduce((first, e) => (e.kind !== 'NOTE' && e.start <= now ? Math.min(first, e.start) : first), now)
  const isAverage = isLong(span) && averages.days > 1
  const from = isAverage ? Math.max(stretch.from, begins) : now - DAY
  const milk = bottleMilk(bottles)
  const today = dateOf(now)
  const born = said && said <= today ? said : null
  const target = born && targetFor(from, now, born, weights, milk)
  const ml = averages.bottles.ml / averages.days
  const day = born ? Math.max(daysBetween(born, dateOf(now - DAY)), 0) : 0
  const times = [from, ...fed.map((e) => e.start), now]
  const lost = (weights.birth && lostPercent(weights.birth, latestOf(weights))) ?? 0
  // "In the usual range" mustn't stand beside "ring today".
  const isWatched = lost >= LOST_A_LOT || (weightWords(weights, born, today)?.level ?? 0) > 1
  const why = bottles.length < fed.length ? 'BREAST' : !born ? 'NO_BIRTH_DATE' : !on(usualPerKilo, day) ? 'TOO_OLD' : !target ? 'NO_WEIGHT' : isWatched ? 'WATCHED'
    : (weights.birth?.grams ?? SMALL_AT_BIRTH) < SMALL_AT_BIRTH ? 'SMALL' : bottles.some((e) => e.amountMl == null) ? 'NO_AMOUNT'
      : begins > from || times.some((at, i) => i > 0 && at - times[i - 1] > LONGEST_GAP) ? 'NOT_COVERED' : target.oldBy !== null ? 'OLD_WEIGHT' : isAverage ? 'LONG_PERIOD' : null
  const place = why ? null : placeOf(ml, day, target.weighing.grams, milk)
  const aDay = averages.feeds / averages.days
  const counted = believable(Math.round(aDay)) && why !== 'NOT_COVERED' ? Math.round(aDay) : null
  const byMilk = [...MILKS, null].map((it) => ({ milk: it, ml: sum(bottles.filter((e) => e.milk === it && e.amountMl != null), (e) => e.amountMl) / averages.days })).filter((it) => it.ml > 0)
  const noPlace = why ?? (place ? null : day <= FIRST_DAYS ? 'FIRST_DAYS' : 'FIRST_WEEK')
  const feeds = counted ?? (on(usualFeeds, day) ?? usualFeeds[0]).value
  const shownMl = Math.round(ml)
  return {
    ml, shownMl, byMilk, shownByMilk: inWhole(byMilk, shownMl), isAverage, target: target || null, place, noPlace, feeds,
    oneFeed: counted === null || NO_FEED_SIZE.includes(why) ? null : oneFeedOf(Math.round(ml / aDay), isAverage ? null : on(usualEachFeed, day), target, counted),
    // Not beside breastfeeds, or it would read as what to give after each.
    aFeed: target && !['BREAST', 'WATCHED', 'SMALL'].includes(noPlace) ? `The middle is about ${toFive(target.band.middle / feeds)} ml a feed at ${feeds} feeds a day.` : null,
  }
}

function oneFeedOf(ml, known, target, feeds) {
  if (known) return { ml, low: known.low, high: known.high, feeds, anyWeight: true, words: "Usual for one feed at this age, from an NHS hospital leaflet. It doesn't go by weight." }
  return target ? { ml, low: toFive(target.band.low / feeds), high: toFive(target.band.high / feeds), feeds, anyWeight: false, words: `Usual for one feed: the 24-hour range shared over ${feeds} feeds.` } : null
}

/** "expressed milk 380 ml, formula 125 ml". @param {Drunk} it */
export const milksInWords = ({ shownByMilk }) => shownByMilk.map(({ milk, ml }) => `${milkName(milk)} ${ml} ml`).join(', ')

/** Null where the numbers climb so fast that only what is far below, or above, can be told. @returns {Place|null} */
function placeOf(ml, day, grams, milk) {
  const need = on(usualPerKilo, day)
  const most = limitOf(day, milk)
  if (!need) return null
  if (need.placeBelow !== null && ml < forWeight(need.placeBelow, grams, most?.low)) return 'BELOW'
  if (need.placeAbove !== null && ml > forWeight(need.placeAbove, grams, most?.high)) return 'ABOVE'
  if (day <= FIRST_WEEK) return null
  // Under the 150 ml for each kilogram that the NHS begins with.
  return ml < forWeight(need.middle, grams) && (!most || (need.low * grams <= most.low * 1000 && need.middle * grams <= most.middle * 1000)) ? 'LOWER_END' : 'WITHIN'
}

/**
 * In the first week, when milkWords doesn't place it, where the amount is beside the numbers under the bar. Someone who reads "375, High" under 470 ml has to be told what that
 * means. @param {Drunk} drunk
 */
export function besideTheBand({ target, noPlace, shownMl }) {
  if (!target || noPlace !== 'FIRST_WEEK') return null
  const { low, high } = target.band
  return shownMl > high ? `${inMl(shownMl - high)} over the high end for this day. Some babies do take more. Let them stop when they show they've had enough. Often sick after feeds, or you're not sure? Ask your midwife.`
    : shownMl < low ? `${inMl(low - shownMl)} under the low end for this day. Is everything logged? If so, tell your midwife today.` : 'Between the low and the high end for this day.'
}

const t = targetText
const PLACES = { BELOW: [t.below, t.belowUrgent], LOWER_END: [t.lowerEnd], WITHIN: [t.inRange], ABOVE: [t.above, t.aboveMore] }
const NO_PLACES = {
  BREAST: t.breast, NO_WEIGHT: t.noWeight, WATCHED: t.lostTooMuch, NO_AMOUNT: t.missingAmount, NOT_COVERED: t.notCovered, LONG_PERIOD: t.notAGoal, FIRST_DAYS: t.firstDays, FIRST_WEEK: t.firstWeek,
}
/** Under the band. The first line is what matters. @param {Drunk} drunk @param {number|null} dayOfLife @returns {string[]} */
export function milkWords({ place, noPlace, target }, dayOfLife) {
  return [
    ...(place ? PLACES[place] : [NO_PLACES[noPlace]]),
    target?.oldBy != null && t.oldWeight.replace('{n}', target.oldBy),
    target?.oldBy != null && (dayOfLife ?? 0) >= 14 && t.noExtraWeighing,
    // Whoever these numbers aren't meant for has to see that beside them.
    target && t.earlyOrIll,
  ].filter(Boolean)
}
