/**
 * What the other parent needs to know when they take over, by itself after a few hours away or when asked for. Facts from the log only.
 * Exactly as in the Android app (domain/Handover.kt), whose own examples are in test/handover-cases.json. Pure, like domain.js.
 *
 * @typedef {import('./format.js').Entry} Entry
 * @typedef {{ last: number, since: number, shown: number }} Visits When this phone had the app open: `last` left, and `since` when it was away until the word about that was first `shown`. 0 is never.
 * @typedef {{ label: string, value: string }} Row
 * @typedef {{ heading: string, total: string, list: Row[], earlier: string|null }} Feeds "Feeds since 10:20 am", all of them in one line, the latest one by one, oldest first, and "and 3 earlier".
 *   A feed in parts is one of them, with only the parts that are new.
 * @typedef {{ title: string, written: string, since: string, rows: Row[], feeds: Feeds|null, notes: Row[], questions: string[] }} Handover `questions` are the open ones, however old.
 */
import {
  DAY, HOUR, MILKS, MINUTE, SIDES, babyAndAge, clock, dateOf, dayAndTime, duration, elapsed, expectedFeed, feedingTime, isAhead, isPaused, isRunning, label, lastSide, lastWhole, ml, suggestedSide,
} from './domain.js'
import { agoAndWhen } from './ago.js'
import { noteWords } from './counting.js'
import { questionOf } from './marked.js'
import { pumpedLine } from './pump.js'
import { isPumping, nextPumps, nextWords, pumpedIn, pumps } from './pumping.js'
import { SHORT_MILK, partsInWords, sittings } from './sittings.js'

/** Away for this long is worth a word about what happened since. */
export const LONG_AWAY = 3 * HOUR
/** How long that word stays, unless it is put away. Long enough to come back to after a feed. */
const WORD_STAYS = HOUR
/** How far back a handover asked for by hand goes. */
const BY_HAND = 12 * HOUR
/** An entry this much older that was added or changed since belongs to it as well. */
const ADDED_LATE = DAY
/** More feeds than this are too many to read one by one. */
const FEEDS_LISTED = 8

export const opened = (/** @type {Visits} */ it, /** @type {number} */ now) => (it.last > 0 && now - it.last >= LONG_AWAY ? { ...it, since: it.last, shown: now } : it)
export const closed = (/** @type {Visits} */ it, /** @type {number} */ now) => ({ ...it, last: now })
export const putAway = (/** @type {Visits} */ it) => ({ ...it, since: 0, shown: 0 })
/** Since when to say what happened, or null. */
export const awaySince = (/** @type {Visits} */ it, /** @type {number} */ now) => (it.since > 0 && now >= it.shown && now - it.shown < WORD_STAYS ? it.since : null)
export const visitsText = (/** @type {Visits} */ it) => `${it.last} ${it.since} ${it.shown}`
export function visitsFrom(/** @type {string|null} */ text) {
  const found = /^(\d+) (\d+) (\d+)$/.exec(text ?? '')
  return found ? { last: Number(found[1]), since: Number(found[2]), shown: Number(found[3]) } : { last: 0, since: 0, shown: 0 }
}

/** Who takes over, and so how far back a handover asked for by hand goes: a parent by feeds, as they take turns, a midwife by the shift. */
export const HAND_TO = /** @type {{ id: 'ONE_FEED'|'TWO_FEEDS'|'MIDWIFE', feeds: number }[]} */ ([{ id: 'ONE_FEED', feeds: 1 }, { id: 'TWO_FEEDS', feeds: 2 }, { id: 'MIDWIFE', feeds: 0 }])
/** Since when. Null is the last 12 hours, also for a parent if nothing has been fed yet. @param {string} to one of HAND_TO's ids @param {Entry[]} entries @param {number} now @returns {number|null} */
export function sinceFor(to, entries, now) {
  const { feeds } = HAND_TO.find((it) => it.id === to) ?? HAND_TO[1]
  return feeds === 0 ? null : sittings(entries.filter((e) => !isAhead(e, now))).slice(-feeds)[0]?.start ?? null
}

export const QUESTIONS_TO_ASK = 'Questions to ask'
export const ONLY_LOGGED = 'This is only what was logged. Something may be missing.'
const NONE_YET = 'None logged yet'

const MARKER = /^[ \t\r\n\u00A0]*(question|answered|visit)[ \t\u00A0]*:[ \t\r\n\u00A0]*[^ \t\r\n\u00A0]/i
/** What a note that begins with a marker stands for. */
const mark = (e) => (e.kind === 'NOTE' ? MARKER.exec(e.note ?? '')?.[1].toLowerCase() ?? null : null)

const KINDS = ['BREAST', 'BOTTLE', 'SLEEP', 'NAPPY', 'NOTE']
const byId = (a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
/** Whatever began, or was added or changed, since then, whoever did it. By start. */
const newsOf = (entries, since, now, sleep) => entries
  .filter((e) => !isAhead(e, now) && !isPumping(e) && (sleep || e.kind !== 'SLEEP' || isRunning(e)) && (e.start >= since || (e.updatedAt >= since && e.start >= since - ADDED_LATE)))
  .sort((a, b) => a.start - b.start || KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind) || byId(a, b))

/** What there is of whole feeds among [news], oldest first: only the parts that are new. A feed that had begun before counts all the same, or a top-up would be passed over. */
function newParts(past, news) {
  const ids = new Set(news.map((e) => e.id))
  return sittings(past).map((it) => it.parts.filter((e) => ids.has(e.id))).filter((it) => it.length)
}

/** "2 feeds, 1 wet", or null if there is nothing. A mixed nappy is wet and dirty. */
function counted(entries, feeds) {
  const count = (test, one, many) => { const n = entries.filter(test).length; return n > 0 && `${n} ${n === 1 ? one : many}` }
  return [
    feeds > 0 && `${feeds} ${feeds === 1 ? 'feed' : 'feeds'}`, count((e) => e.wet, 'wet', 'wet'), count((e) => e.dirty, 'dirty', 'dirty'), count((e) => e.kind === 'SLEEP', 'sleep', 'sleeps'),
    count((e) => e.kind === 'NOTE' && !mark(e), 'note', 'notes'), count((e) => mark(e) === 'visit', 'visit', 'visits'),
    count((e) => mark(e) === 'question', 'question', 'questions'), count((e) => mark(e) === 'answered', 'question answered', 'questions answered'),
  ].filter(Boolean).join(', ') || null
}

const moment = (at, now) => (now - at < DAY ? clock(at) : dayAndTime(at))

/** "Since 2:10 am: 2 feeds, 1 wet", or null if there is nothing new. @param {Entry[]} entries @param {number} since @param {number} now @param {{ sleep?: boolean }} [settings] */
export function sinceLine(entries, since, now, { sleep = false } = {}) {
  const all = newsOf(entries, since, now, sleep)
  const news = counted(all, newParts(entries.filter((e) => !isAhead(e, now)), all).length)
  return news && `Since ${moment(since, now)}: ${news}`
}

/**
 * [entries] are all there are, because a question can be old. Without [since] it is about the last 12 hours.
 * @param {Entry[]} entries @param {{ now: number, since: number|null, baby: import('./format.js').Baby, sleep?: boolean, gapMinutes?: number, countFromStart?: boolean, pumping?: boolean, tasks?: string[] }} about  tasks: what is to be done, a line each. Only a parent is told.
 *   pumping: whether this phone shows that. Only a parent is told then, never a midwife, who takes over the baby. @returns {Handover}
 */
export function handover(entries, { now, since, baby, sleep = false, gapMinutes = 180, countFromStart = true, pumping = false, tasks = [] }) {
  const past = entries.filter((e) => !isAhead(e, now)).sort((a, b) => a.start - b.start || byId(a, b))
  const last = (test) => past.findLast(test)
  const from = since ?? now - BY_HAND
  const news = newsOf(past, from, now, sleep)
  const feeding = last((e) => e.kind === 'BREAST' && isRunning(e))
  const asleep = last((e) => e.kind === 'SLEEP' && isRunning(e))
  const lastFeed = lastWhole(past, now)
  const wet = last((e) => e.wet)
  const poo = last((e) => e.dirty)
  const side = suggestedSide(past, now)
  const feeds = newParts(past, news)
  const hadIn = (parts) => partsInWords(parts, (e) => had(e, now))
  const forParent = pumping && since !== null
  const pumped = forParent ? pumps(past, now).findLast((e) => now - e.start < DAY) : null
  const pumpNext = forParent ? nextPumps(past, now) : null
  const next = !feeding && lastFeed && nextFeedIn(lastFeed, { gapMinutes, countFromStart }, now)
  return {
    title: babyAndAge(baby, dateOf(now)),
    written: dayAndTime(now),
    since: `${since === null ? 'Last 12 hours' : `Since ${moment(from, now)}`}: ${counted(news, feeds.length) ?? 'nothing logged'}`,
    rows: [
      feeding && ['Feeding now', [lastSide(feeding) && label(lastSide(feeding)).toLowerCase(), isPaused(feeding) && 'paused', `since ${moment(feeding.start, now)}`, `${duration(feedingTime(feeding, now))} so far`].filter(Boolean).join(', ')],
      feeding && lastFeed?.isInParts && lastFeed.parts.includes(feeding) && ['This feed so far', hadIn(lastFeed.parts)],
      asleep && ['Asleep now', `since ${moment(asleep.start, now)}, ${duration(elapsed(asleep, now))} so far`],
      !feeding && ['Last feed', lastFeed ? `${agoAndWhen(lastFeed.start, now)} · ${hadIn(lastFeed.parts)}` : NONE_YET],
      side && ['Next side', label(side).toLowerCase()],
      next && ['Next feed', next],
      ['Last wet nappy', wet ? agoAndWhen(wet.start, now) : NONE_YET],
      ['Last poo', poo ? agoAndWhen(poo.start, now) + (poo.stool ? ` · ${label(poo.stool).toLowerCase()}` : '') : NONE_YET],
      since !== null && tasks.length > 0 && ['To do', tasks.join('\n')],
      pumped && ['Last pump', [agoAndWhen(pumped.start, now), pumpedLine(pumpedIn(pumped))].filter(Boolean).join(' · ')],
      pumpNext && ['Next pump', nextWords(pumpNext, now).replace(/^Next pump:? /, '')],
    ].filter(Boolean).map(([name, value]) => ({ label: name, value })),
    feeds: feeds.length === 0 ? null : {
      heading: since === null ? 'Feeds in the last 12 hours' : `Feeds since ${moment(from, now)}`, total: total(feeds.flat(), feeds.length, now),
      list: feeds.slice(-FEEDS_LISTED).map((parts) => ({ label: moment(parts[0].start, now), value: hadIn(parts) })), earlier: feeds.length > FEEDS_LISTED ? `and ${feeds.length - FEEDS_LISTED} earlier` : null,
    },
    notes: news.filter((e) => noteWords(e)?.trim() && !['question', 'answered'].includes(mark(e)))
      .map((e) => ({ label: moment(e.start, now) + (e.kind === 'NOTE' ? '' : `, ${label(e.kind).toLowerCase()}`), value: noteWords(e).trim() })),
    questions: past.map(questionOf).filter((it) => it && !it.answered).map((it) => it.text.trim()),
  }
}

/** "left 8m, right 12m", with "so far" while it is running, or "30 ml formula". It always says how much, or that nobody said. */
function had(e, now) {
  if (e.kind === 'BOTTLE') return e.amountMl === null ? 'bottle, amount not logged' : [ml(e.amountMl), e.milk && label(e.milk).toLowerCase()].filter(Boolean).join(' ')
  const first = (side) => e.segments.findIndex((s) => s.side === side)
  const sides = SIDES.filter((side) => first(side) >= 0).sort((a, b) => first(a) - first(b)).map((side) => `${label(side).toLowerCase()}\u00A0${duration(feedingTime(e, now, side))}`).join(', ')
  return (sides || 'breastfeed') + (isRunning(e) ? ' so far' : '')
}

const sum = (list, of) => list.reduce((all, it) => all + of(it), 0)

/** All that these [count] feeds had in one line, with only what there was. Of a single side or milk the whole says it all. */
function total(feeds, count, now) {
  const breast = feeds.filter((e) => e.kind === 'BREAST')
  const sides = SIDES.filter((side) => breast.some((e) => e.segments.some((s) => s.side === side)))
  // As in the summary: the sides add up to the whole, whatever became of the seconds.
  const minutes = (side) => Math.floor(sum(breast, (e) => feedingTime(e, now, side)) / MINUTE)
  const [all, left] = [minutes(), minutes('LEFT')]
  const name = (side) => label(side).toLowerCase()
  const bySide = sides.length === 1 ? name(sides[0]) : sides.map((side) => `${name(side)}\u00A0${duration((side === 'LEFT' ? left : all - left) * MINUTE)}`).join(', ')
  const given = feeds.filter((e) => e.kind === 'BOTTLE' && e.amountMl !== null)
  const unknown = feeds.filter((e) => e.kind === 'BOTTLE' && e.amountMl === null).length
  const amount = (list) => ml(sum(list, (e) => e.amountMl))
  const milks = [...MILKS, null].map((milk) => [milk, given.filter((e) => e.milk === milk)]).filter(([, list]) => list.length)
  const byMilk = milks.length === 1 ? milks[0][0] && SHORT_MILK[milks[0][0]] : milks.map(([milk, list]) => `${amount(list).replace(/ ml$/, '')} ${SHORT_MILK[milk]}`).join(', ')
  return `${count === 1 ? '1 feed' : `${count} feeds`}: ${[
    breast.length > 0 && `breastfed ${duration(all * MINUTE)}${bySide && ` (${bySide})`}`,
    given.length > 0 && `bottles ${amount(given)}${byMilk ? ` (${byMilk})` : ''}`,
    unknown > 0 && `${unknown} ${unknown === 1 ? 'bottle' : 'bottles'} with no amount logged`,
  ].filter(Boolean).join(', ')}`
}

/** By the time they set themselves. Not after half a day: then something more likely wasn't logged. */
function nextFeedIn(last, settings, now) {
  const due = expectedFeed(last, settings)
  // Whoever takes over may go by another time.
  const gap = `${duration(settings.gapMinutes * MINUTE)} after the last one ${settings.countFromStart ? 'began' : 'ended'}`
  return due > now ? `about ${clock(due)}, ${gap}` : now - last.start < 12 * HOUR ? `any time now, it was expected about ${clock(due)}, ${gap}` : null
}

/** For a message. An unbreakable space makes a text message cost more. */
export function handoverText(/** @type {Handover} */ { title, written, since, rows, feeds, notes, questions }) {
  const lines = (list) => list.map((it) => `${it.label}: ${it.value}`)
  return [title, written, '', since, ...lines(rows), ...(feeds ? ['', feeds.heading, feeds.total, ...lines(feeds.list), ...(feeds.earlier ? [feeds.earlier] : [])] : []), ...(notes.length ? ['', 'Notes', ...lines(notes)] : []), ...(questions.length ? ['', QUESTIONS_TO_ASK, ...questions.map((it) => `- ${it}`)] : []), '', ONLY_LOGGED].join('\n').replaceAll('\u00A0', ' ')
}
