/**
 * One feed as the baby had it, though it was logged in parts: 50 ml expressed, a little break, 15 ml formula. Worked out whenever it is needed and never
 * stored, so the entries stay as they are. Exactly as in the Android app (domain/Sittings.kt, SittingWords.kt), whose own examples are in
 * test/sittings-cases.json. Pure, like domain.js.
 *
 * @typedef {import('./format.js').Entry} Entry
 * @typedef {{ parts: Entry[], first: Entry, last: Entry, start: number, end: number|null, ended: number, isRunning: boolean, isInParts: boolean, breast: Entry[], bottles: Entry[],
 *   ml: number, bottlesWithoutAmount: number, size: number|null }} Sitting
 *   `parts` are breastfeeds and bottles in the order in which they began, at least one, and `last` the one that began last. `end` is when the last of them was over, null while
 *   one is running. `ml` is all that was given by bottle, as far as it was written down. `size` is null without a bottle, and also if one has no amount: then nobody knows.
 */
import { HOUR, MINUTE, SIDES, capital, clock, clockRange, duration, feedingTime, isFeed, isPaused, isRunning, label, lastSide, ml } from './format.js'
import { counted, countingOf } from './counting.js'

/** A part that starts at most this long after the one before ended goes with it. */
export const SAME_FEED = 30 * MINUTE
/** From the beginning of a whole feed to the start of its last part, at most. After that a new one begins, however short the break. */
export const LONGEST_SITTING = 2 * HOUR
/** How much earlier than the time that matters entries have to go back, so that a feed is taken apart in the same places wherever it is shown. */
export const SITTINGS_LOOK_BACK = 24 * HOUR

const sum = (list, of) => list.reduce((all, it) => all + of(it), 0)
const lower = (name) => label(name).toLowerCase()

/** @param {Entry[]} parts @returns {Sitting} */
function sitting(parts) {
  const running = parts.some(isRunning)
  const ended = Math.max(...parts.map(fedUntil))
  const bottles = parts.filter((e) => e.kind === 'BOTTLE')
  const total = sum(bottles, (e) => e.amountMl ?? 0)
  const without = bottles.filter((e) => e.amountMl == null).length
  return {
    parts, first: parts[0], last: parts.at(-1), start: parts[0].start, end: running ? null : ended, ended, isRunning: running, isInParts: parts.length > 1,
    breast: parts.filter((e) => e.kind === 'BREAST'), bottles, ml: total, bottlesWithoutAmount: without, size: !bottles.length || without ? null : total,
  }
}

/** What is running hasn't ended, so whatever starts meanwhile belongs to it. A bottle is over at its time. */
const fedUntil = (e) => (isRunning(e) ? Infinity : e.end ?? e.start)

/** The whole feeds among [entries], oldest first. What hasn't happened yet should be left out before, see isAhead. @param {Entry[]} entries @returns {Sitting[]} */
export function sittings(entries) {
  const whole = []
  let parts = []
  let ended = 0
  for (const feed of entries.filter(isFeed).sort((a, b) => a.start - b.start || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))) {
    const how = countingOf(feed)
    const goesOn = parts.length > 0 && feed.start - parts[0].start <= LONGEST_SITTING && how !== 'separate' && (how === 'joined' || feed.start - ended <= SAME_FEED)
    if (!goesOn) {
      if (parts.length) whole.push(sitting(parts))
      parts = []
      ended = -Infinity
    }
    parts.push(feed)
    ended = Math.max(ended, fedUntil(feed))
  }
  if (parts.length) whole.push(sitting(parts))
  return whole
}

/** At the breast, without the pauses. @param {Sitting} whole @param {number} now @param {import('./format.js').Side|null} [side] */
export const timeFed = (whole, now, side = null) => sum(whole.breast, (e) => feedingTime(e, now, side))

/**
 * How one feed stands to the others, for its editor: the `whole` it is counted in now, and the one `before`, if this one begins `whole` and could belong to that instead.
 * Null if there is no such feed. @param {Entry[]} entries @param {string} id @returns {{ whole: Sitting, before: Sitting|null, canSeparate: boolean }|null}
 */
export function partOf(entries, id) {
  const all = sittings(entries)
  const at = all.findIndex((whole) => whole.parts.some((e) => e.id === id))
  if (at < 0) return null
  const whole = all[at]
  const begins = whole.first.id === id
  return { whole, before: begins && at > 0 && whole.start - all[at - 1].start <= LONGEST_SITTING ? all[at - 1] : null, canSeparate: !begins }
}

/** The entry, to be counted as a feed of its own from now on, or to go with the one before. A marker is only written if the rule alone says otherwise. @param {Entry[]} entries @param {Entry} entry @param {boolean} apart @returns {Entry} */
export function countedApart(entries, entry, apart) {
  const plain = counted(entry, null)
  const begins = sittings([...entries.filter((e) => e.id !== entry.id), plain]).some((it) => it.first.id === entry.id)
  return begins === apart ? plain : counted(entry, apart ? 'separate' : 'joined')
}

// ---- In words. The parts are always named, because one may be expressed milk and the other formula. ----

/** @type {Record<string, string>} By milk; null is a bottle whose milk nobody said. */
export const SHORT_MILK = { COLOSTRUM: 'colostrum', EXPRESSED: 'expressed', FORMULA: 'formula', null: 'not said which' }

/** All of it at a glance: "65 ml", "20m", "20m + 30 ml". A bottle whose amount nobody wrote down is a question mark. @param {Sitting} whole @param {number} now */
export const totalOf = (whole, now) => [
  whole.breast.length > 0 && duration(timeFed(whole, now)), whole.bottles.length > whole.bottlesWithoutAmount && ml(whole.ml), whole.bottlesWithoutAmount > 0 && '?',
].filter(Boolean).join(' + ')

/**
 * [parts] of one feed in the order she had them: "65 ml: 50 expressed, 15 formula", "left 12m, right 8m, then 30 ml formula". Breastfeeds or
 * bottles that follow each other are taken together, and [one] says what a single one was.
 * @param {Entry[]} parts @param {(e: Entry) => string} one
 */
export function partsInWords(parts, one) {
  const runs = []
  for (const part of parts) if (runs.at(-1)?.[0].kind === part.kind) runs.at(-1).push(part); else runs.push([part])
  return runs.map((run) => (run.length === 1 ? one(run[0]) : run[0].kind === 'BREAST' ? one(asOne(run)) : bottlesInWords(run))).join(', then ')
}

/** Only to be put into words: the times of each side add up. */
const asOne = (run) => ({
  ...run[0], end: run.some(isRunning) ? null : Math.max(...run.map((e) => e.end ?? e.start)), segments: run.flatMap((e) => e.segments).sort((a, b) => { const [x, y] = [a.end ?? Infinity, b.end ?? Infinity]; return x < y ? -1 : x > y ? 1 : 0 }),
})

function bottlesInWords(run) {
  const given = run.filter((e) => e.amountMl != null)
  const unknown = run.length - given.length
  const bare = (list) => ml(sum(list, (e) => e.amountMl)).replace(/ ml$/, '')
  // In the order she had them.
  const milks = [...new Set(given.map((e) => e.milk))]
  const all = `${bare(given)} ml`
  const named = [all, given[0]?.milk && lower(given[0].milk)].filter(Boolean).join(' ')
  const known = !given.length ? null : given.length === 1 ? named : milks.length === 1 ? `${named} (${given.map((e) => bare([e])).join(', ')})`
    : `${all}: ${milks.map((milk) => `${bare(given.filter((e) => e.milk === milk))} ${SHORT_MILK[milk]}`).join(', ')}`
  return [known, unknown > 0 && `${unknown} ${unknown === 1 ? 'bottle' : 'bottles'} with no amount`].filter(Boolean).join(' and ')
}

/** "left 12m, right 8m", "30 ml formula". While it is running, only the side. @param {Entry} e @param {number} now */
export function fed(e, now) {
  if (e.kind === 'BOTTLE') return e.amountMl != null ? [ml(e.amountMl), e.milk && lower(e.milk)].filter(Boolean).join(' ') : e.milk ? lower(e.milk) : 'bottle'
  if (isRunning(e)) return [lastSide(e) ? lower(lastSide(e)) : 'breastfeed', isPaused(e) && 'paused'].filter(Boolean).join(', ')
  const first = (side) => e.segments.findIndex((s) => s.side === side)
  return SIDES.filter((side) => first(side) >= 0).sort((a, b) => first(a) - first(b)).map((side) => `${lower(side)} ${duration(feedingTime(e, now, side))}`).join(', ') || 'breastfeed'
}

/** "2:05 to 2:10 am", "11:55 pm to 12:10 am", "since 2:05 am", "at 2:05 am". */
export function timesOf(/** @type {Sitting} */ { start, end }) {
  if (end === null) return `since ${clock(start)}`
  return clock(end) === clock(start) ? `at\u00A0${clock(start)}` : clockRange(start, end).replace('\u00A0–\u00A0', '\u00A0to\u00A0')
}

/** The same, in words that begin a line: "65 ml: 50 expressed, 15 formula, 2:05 to 2:10 am". @param {Sitting} whole @param {number} now */
export const wholeInWords = (whole, now) => `${capital(partsInWords(whole.parts, (e) => fed(e, now)))}, ${timesOf(whole)}`

/** All of it in one sentence, before its parts, for screen readers. @param {Sitting} whole @param {number} now */
export const spokenWhole = (whole, now) => `One feed in ${whole.parts.length} parts, ${timesOf(whole)}: ${partsInWords(whole.parts, (e) => fed(e, now))}`

/** After something was saved: "Added to the feed at 2:05 am: 65 ml in all". Null if it is a feed of its own. @param {Sitting} whole @param {string} id @param {number} now */
export function addedTo(whole, id, now) {
  const other = whole.parts.find((e) => e.id !== id)
  return other ? `Added to the feed at ${clock(other.start)}: ${totalOf(whole, now)} in all` : null
}
