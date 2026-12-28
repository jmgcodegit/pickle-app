/**
 * The rules, exactly as in the Android app (domain/*.kt, data/Repository.kt, ui/editor/Drafts.kt).
 * Everything is a pure function: the log's entries and `now` go in, new entries come out, and nothing that was passed in is changed.
 * All of format.js and guide.js can be imported from here too.
 *
 * A tap goes like this:
 *   const change = perform(log.entries, [{ type: 'startFeed', side: 'LEFT' }], Date.now(), { me: log.me.id })
 *   for (const id of change.remove) await log.remove(id)
 *   if (change.save.length) await log.saveAll(change.save)
 *   show(change.message, change.undo, change.focus, ...)
 * and its Undo button, later:
 *   const back = undoing(change.undo, log.entries, Date.now())   // save and remove in the same way, then show back.message
 *
 * @typedef {import('./format.js').Entry} Entry
 * @typedef {import('./format.js').Segment} Segment
 * @typedef {import('./format.js').Side} Side
 * @typedef {import('./format.js').Milk} Milk
 * @typedef {import('./format.js').Stool} Stool
 * @typedef {import('./format.js').Kind} Kind
 * @typedef {import('./format.js').Baby} Baby
 *
 * What the buttons and words can ask for. Without `at` it is now; without `side` the suggested one, the opposite of last time.
 * @typedef {{ type: 'startFeed', side?: Side|null, at?: number|null }
 *   | { type: 'switchSide', to?: Side|null, at?: number|null }
 *   | { type: 'pauseFeed', at?: number|null }
 *   | { type: 'resumeFeed', side?: Side|null, at?: number|null }
 *   | { type: 'stopFeed', at?: number|null }
 *   | { type: 'logFeed', side?: Side|null, start: number, end: number }
 *   | { type: 'logBottle', amountMl: number|null, milk?: Milk|null, at?: number|null }
 *   | { type: 'startSleep', at?: number|null }
 *   | { type: 'stopSleep', at?: number|null }
 *   | { type: 'logSleep', start: number, end: number }
 *   | { type: 'logNappy', wet: boolean, dirty: boolean, stool?: Stool|null, at?: number|null }
 *   | { type: 'logNote', text: string, at?: number|null }} Action
 *
 * @typedef {{ restore: Entry[], remove: string[], left: Entry[], what: string }} Undo
 *
 * What a tap comes to. Nothing has been written yet.
 * @typedef {{
 *   save: Entry[],              rows to write, new and changed
 *   remove: string[],           ids of rows to delete
 *   message: string,            for the confirmation strip: "Feeding on the left; sleep ended (1h 05m)"
 *   undo: Undo|null,            null if nothing was written
 *   focus: Entry|null,          what an Edit button should open
 *   draft: Entry|null,          not saved: a suggestion for "Add it", for a stop when nothing was running
 *   created: Entry[],           which of `save` are new
 *   sideGuessed: Entry|null,    a new breastfeed whose side nobody gave
 *   also: string[],             what else happened: "sleep ended (1h 05m)"
 * }} Change
 *
 * @typedef {{ moveTo?: number|null, start?: number|null, end?: number|null }} TimeEdit  First the whole entry moves, then either end.
 * @typedef {{ countFromStart?: boolean, gapMinutes?: number }} FeedSettings  As on Android, from the start of a feed and 180 minutes unless said otherwise.
 */
import { markLetters } from './people.js'
import {
  AHEAD, DAY, HOUR, MINUTE, MILKS, SIDES, addDays, babyAndAge, capital, clock, dateOf, dayName, detail, duration, earlyDay, elapsed, feedingTime, isAhead,
  isFeed, isPaused, isRunning, isSpan, label, lastSide, ml, momentOf, nappyName, noteHeading, otherSide, timeOf,
} from './format.js'
import { LONGEST_SITTING, SITTINGS_LOOK_BACK, addedTo, sittings, totalOf } from './sittings.js'
import { noteWords } from './counting.js'
import { isPumping } from './pumping.js'
import { minutesOf, pumpNote, pumpedLine } from './pump.js'

export * from './format.js'
export * from './guide.js'

const lower = (name) => label(name).toLowerCase()
const isBlank = (text) => !text?.trim()
const byStart = (a, b) => a.start - b.start || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
const latest = (entries, which) => entries.reduce((best, e) => which(e) && (!best || byStart(best, e) < 0) ? e : best, null)

/** A new random name for an entry. */
export function newId() {
  if (crypto.randomUUID) return crypto.randomUUID()
  // Missing where the page isn't served over https, such as a test on the home network.
  const b = crypto.getRandomValues(new Uint8Array(16))
  b[6] = b[6] & 0x0f | 0x40
  b[8] = b[8] & 0x3f | 0x80
  return [...b].map((x) => x.toString(16).padStart(2, '0')).join('').replace(/^(.{8})(.{4})(.{4})(.{4})/, '$1-$2-$3-$4-')
}

/** An entry with everything it doesn't say left empty. @param {Partial<Entry> & { kind: Kind, start: number }} parts @returns {Entry} */
export const entry = (parts) => ({
  id: newId(), end: null, segments: [], amountMl: null, milk: null, wet: false, dirty: false, stool: null, note: null, transcript: null,
  updatedAt: 0, addedBy: null, ...parts,
})

/** The same in everything a parent can see, so not by when it was saved. */
export const sameEntry = (/** @type {Entry} */ a, /** @type {Entry} */ b) =>
  a === b || ['id', 'kind', 'start', 'end', 'amountMl', 'milk', 'wet', 'dirty', 'stool', 'note', 'transcript'].every((k) => (a[k] ?? null) === (b[k] ?? null)) &&
  a.segments.length === b.segments.length && a.segments.every((s, i) => s.side === b.segments[i].side && s.start === b.segments[i].start && s.end === b.segments[i].end)

// ---- What is going on ----

/** The timers that are running. @param {Entry[]} entries @returns {{ feed: Entry|null, sleep: Entry|null }} */
export const running = (entries) => ({
  feed: latest(entries, (e) => e.kind === 'BREAST' && e.end == null),
  sleep: latest(entries, (e) => e.kind === 'SLEEP' && e.end == null),
})
/** The latest feed of any kind, perhaps still running, or null. @param {Entry[]} entries @param {number} now */
export const lastFeed = (entries, now) => latest(entries, (e) => isFeed(e) && !isAhead(e, now))
/** All of the latest feed, with every part, or null. @param {Entry[]} entries @param {number} now @returns {import('./sittings.js').Sitting|null} */
export function lastWhole(entries, now) {
  const last = lastFeed(entries, now)
  return last && sittings(entries.filter((e) => e.start >= last.start - SITTINGS_LOOK_BACK && !isAhead(e, now))).at(-1)
}
/** The whole feeds of a window, with enough on either side to know what is one feed. What is ahead of now isn't one yet. @param {Entry[]} entries @param {{ from: number, to: number }} window @param {number} now */
export const feedsAround = (entries, { from, to }, now) => sittings(entries.filter((e) => e.start >= from - SITTINGS_LOOK_BACK && e.start <= to + LONGEST_SITTING && !isAhead(e, now)))
/** @param {Entry[]} entries @param {number} now */
export const lastBreastfeed = (entries, now) => latest(entries, (e) => e.kind === 'BREAST' && !isAhead(e, now))
const breastfeedBefore = (entries, at) => latest(entries, (e) => e.kind === 'BREAST' && e.start < at)

/** Milk and amount to begin a new bottle with: those of the one given last by either parent. @param {Entry[]} entries @returns {{ milk: Milk, amountMl: number }} */
export function usualBottle(entries) {
  return {
    milk: latest(entries, (e) => e.kind === 'BOTTLE' && e.milk != null)?.milk ?? 'COLOSTRUM',
    amountMl: latest(entries, (e) => e.kind === 'BOTTLE' && e.amountMl != null)?.amountMl ?? 5,
  }
}

/** Which side to suggest, or null if breastfeeding isn't, or is no longer, part of the day. @param {Entry[]} entries @param {number} now @returns {Side|null} */
export function suggestedSide(entries, now) {
  const last = lastBreastfeed(entries, now)
  return last && now - last.start < 72 * HOUR && last.segments.length ? otherSide(lastSide(last)) : null
}

/** The moment "since last feed" counts from: when the whole of it began, or when its last part was over. @param {import('./sittings.js').Sitting} feed @param {FeedSettings} [settings] */
export const sinceLastFeed = (feed, { countFromStart = true } = {}) => countFromStart ? feed.start : Math.max(...feed.parts.map((e) => e.end ?? e.start))
/** When the next feed is expected, possibly already past. @param {import('./sittings.js').Sitting} feed @param {FeedSettings} [settings] */
export const expectedFeed = (feed, { countFromStart = true, gapMinutes = 180 } = {}) => sinceLastFeed(feed, { countFromStart }) + gapMinutes * MINUTE

/**
 * The next feed for the first screen: { due: ms, isDue, text: "Next feed about 5:14 am" | "Feed due since 5:14 am" }.
 * Null while feeding, before the first feed, or if there was none for a day (a clock still counting would say nothing true).
 * @param {Entry[]} entries @param {number} now @param {FeedSettings} [settings]
 */
export function nextFeed(entries, now, settings) {
  const last = lastWhole(entries, now)
  if (!last || running(entries).feed || now - last.start >= DAY) return null
  const due = expectedFeed(last, settings)
  // From five seconds before, it counts as due, as in Android's widget.
  const isDue = due - now <= 5_000
  return { due, isDue, text: `${isDue ? 'Feed due since' : 'Next feed about'} ${clock(due)}` }
}

// ---- Timers and moments ----

/** A feed still running after this long was almost certainly forgotten. */
export const FORGOTTEN_FEED = 2 * HOUR
/** What a forgotten feed is assumed to have lasted when a new one starts. */
const ASSUMED_FEED = 30 * MINUTE
/** A side corrected this soon was a slip of the thumb. */
const MISTAKE = 15_000
/** When to ask "Still feeding?" (not while it is paused) and "Still asleep?". */
export const ASK_FEED_AFTER = 1 * HOUR
export const ASK_SLEEP_AFTER = 5 * HOUR

/** Commands are about the past or present; a time in the future becomes now. */
const orNow = (at, now) => Math.min(at ?? now, now)
const since = (at, now) => now - at >= MINUTE ? ` since ${clock(at)}` : ''
const atTime = (at, now) => now - at >= MINUTE ? ` at ${clock(at)}` : ''
const sentence = (main, extra) => [main, ...extra].join('; ')
const saying = (message, focus = null) => ({ saves: [], message, focus })
const segment = (side, start, end = null) => ({ side, start, end })
const finishedFeed = (side, start, end) => entry({ kind: 'BREAST', start, end, segments: [segment(side, start, end)] })

/** What one action comes to, given { feed, sleep, lastBreastfeed, milk }: { saves, message, focus, draft, also }. For most uses see perform. */
export function plan(state, action, now) {
  const at = orNow(action.at, now)
  switch (action.type) {
    case 'startFeed': return startFeed(state, action, now)
    case 'switchSide': return switchSide(state, action.to, at, now)
    case 'pauseFeed': return pauseFeed(state, at)
    case 'resumeFeed': return resumeFeed(state, action, now)
    case 'stopFeed': return stopFeed(state, at, now)
    case 'logFeed': return logFeed(state, action, now)
    case 'logBottle': return logBottle(state, action, now)
    case 'startSleep': return startSleep(state, action, now)
    case 'stopSleep': return stopSleep(state, at, now)
    case 'logSleep': return logSleep(action, now)
    case 'logNappy': return logNappy(action, now)
    case 'logNote': return { saves: [], message: 'Note saved', ...one(entry({ kind: 'NOTE', start: at, note: action.text.trim() })) }
    case 'logPump': return logPump(action, now)
    default: throw new Error(`Unknown action: ${action.type}`)
  }
}
const one = (e) => ({ saves: [e], focus: e })

function startFeed(state, action, now) {
  const at = orNow(action.at, now)
  const feed = state.feed
  const saves = []
  const extra = []
  if (feed) {
    if (now - feed.start < FORGOTTEN_FEED) {
      if (isPaused(feed)) return resumeFeed(state, action, now)
      if (action.side && action.side !== lastSide(feed)) return switchSide(state, action.side, at, now)
      if (action.at != null && feed.segments.length === 1) {
        const moved = withStart(feed, at, now)
        return { message: `Feed start changed to ${clock(moved.start)}`, ...one(moved) }
      }
      return saying(`Already feeding on the ${lower(lastSide(feed))}`, feed)
    }
    const closed = closeForgotten(feed, at)
    saves.push(closed)
    extra.push(`earlier feed was left running, saved as ${duration(elapsed(closed, now))}`)
  }
  const side = action.side ?? (feed ? otherSide(lastSide(feed)) : nextSide(state))
  const fresh = entry({ kind: 'BREAST', start: at, segments: [segment(side, at)] })
  if (state.sleep && state.sleep.start < at) {
    const woke = withEnd(state.sleep, at, now)
    saves.push(woke)
    extra.push(`sleep ended (${duration(elapsed(woke, now))})`)
  }
  saves.push(fresh)
  return { saves, message: sentence(`Feeding on the ${lower(side)}${since(at, now)}`, extra), focus: fresh, also: extra }
}

const nextSide = (state) => {
  const last = state.lastBreastfeed && lastSide(state.lastBreastfeed)
  return last ? otherSide(last) : 'LEFT'
}

function closeForgotten(feed, before) {
  const last = feed.segments.at(-1)
  const end = last.end ?? Math.min(last.start + ASSUMED_FEED, Math.max(before, last.start + MINUTE))
  return withEnd(feed, end, Math.max(end, before))
}

/** Paused, or on one side, for this long: feeding now is another feed, whichever button says so. */
const isForgotten = (feed, at) => { const last = feed.segments.at(-1); return at - (last.end ?? last.start) >= FORGOTTEN_FEED }

function switchSide(state, to, at, now) {
  const feed = state.feed
  if (!feed) return startFeed(state, { side: to, at }, now)
  const side = to ?? otherSide(lastSide(feed))
  if (isForgotten(feed, at)) return startFeed(state, { side, at }, now)
  const last = feed.segments.at(-1)
  if (last.end == null && last.side === side) return saying(`Already feeding on the ${lower(side)}`, feed)
  // Even if the phone's clock was put back since, a stretch never ends before it began.
  const moment = Math.max(at, last.end ?? last.start)
  // A side tapped by mistake and corrected within seconds shouldn't leave a sliver behind.
  const mistake = last.end == null && moment - last.start < MISTAKE
  const before = feed.segments.slice(0, -1)
  const closed = last.end != null ? feed.segments : mistake ? before : [...before, { ...last, end: moment }]
  const from = mistake ? last.start : moment
  const joins = closed.length > 0 && closed.at(-1).side === side && closed.at(-1).end === from
  const segments = joins ? [...closed.slice(0, -1), { ...closed.at(-1), end: null }] : [...closed, segment(side, from)]
  return { message: `Switched to the ${lower(side)}`, ...one({ ...feed, segments }) }
}

function pauseFeed({ feed }, at) {
  if (!feed) return saying('No feed is running')
  if (isPaused(feed)) return saying('Already paused', feed)
  const last = feed.segments.at(-1)
  return { message: 'Feed paused', ...one({ ...feed, segments: [...feed.segments.slice(0, -1), { ...last, end: Math.max(at, last.start + 1000) }] }) }
}

function resumeFeed(state, action, now) {
  const feed = state.feed
  if (!feed) return startFeed(state, action, now)
  if (!isPaused(feed)) {
    return action.side && action.side !== lastSide(feed) ? switchSide(state, action.side, orNow(action.at, now), now)
      : saying(`Already feeding on the ${lower(lastSide(feed))}`, feed)
  }
  const side = action.side ?? lastSide(feed)
  if (isForgotten(feed, orNow(action.at, now))) return startFeed(state, { side, at: action.at }, now)
  const at = Math.max(orNow(action.at, now), feed.segments.at(-1).end)
  return { message: `Feeding again on the ${lower(side)}`, ...one({ ...feed, segments: [...feed.segments, segment(side, at)] }) }
}

function stopFeed(state, at, now) {
  const feed = state.feed
  if (!feed) return { ...saying('No feed was running'), draft: finishedFeed(nextSide(state), at - 20 * MINUTE, at) }
  // If it was paused, feeding really finished when the pause began.
  const latestEnd = isPaused(feed) ? feed.segments.at(-1).end : now
  const done = withEnd(feed, at <= feed.start ? latestEnd : Math.min(at, latestEnd), Math.max(now, feed.start + MINUTE))
  const sides = SIDES.filter((side) => feedingTime(done, now, side) > 0).map((side) => `${side[0]} ${duration(feedingTime(done, now, side))}`).join(' · ')
  return { message: `Feed saved, ${sides}`, ...one(done) }
}

function logFeed(state, action, now) {
  const end = Math.min(action.end, now)
  const feed = finishedFeed(action.side ?? nextSide(state), Math.min(action.start, end - MINUTE), end)
  return { message: `Feed saved, ${duration(elapsed(feed, now))} on the ${lower(lastSide(feed))}`, ...one(feed) }
}

function logBottle(state, action, now) {
  const at = orNow(action.at, now)
  const milk = action.milk ?? state.milk
  const amountMl = action.amountMl ?? null
  const text = capital(`${amountMl == null ? '' : `${ml(amountMl)} `}${lower(milk)}`)
  return { message: `${text} saved${atTime(at, now)}`, ...one(entry({ kind: 'BOTTLE', start: at, amountMl, milk })) }
}

function startSleep(state, action, now) {
  const at = orNow(action.at, now)
  if (state.sleep) {
    if (action.at == null) return saying(`Already asleep since ${clock(state.sleep.start)}`, state.sleep)
    const moved = withStart(state.sleep, at, now)
    return { message: `Sleep start changed to ${clock(moved.start)}`, ...one(moved) }
  }
  const saves = []
  const extra = []
  const feed = state.feed
  if (feed && feed.start < at) {
    // Fell asleep while feeding: the feed ends when sleep starts, or when it was paused if earlier.
    const end = isPaused(feed) ? Math.min(at, feed.segments.at(-1).end) : at
    const done = withEnd(feed, end, Math.max(now, feed.start + MINUTE))
    saves.push(done)
    extra.push(`feed ended (${duration(feedingTime(done, now))})`)
  }
  const sleep = entry({ kind: 'SLEEP', start: at })
  saves.push(sleep)
  return { saves, message: sentence(`Asleep${since(at, now)}`, extra), focus: sleep, also: extra }
}

function stopSleep({ sleep }, at, now) {
  if (!sleep) return { ...saying('No sleep was running'), draft: entry({ kind: 'SLEEP', start: at - HOUR, end: at }) }
  const done = withEnd(sleep, at <= sleep.start ? now : at, Math.max(now, sleep.start + MINUTE))
  return { message: `Awake after ${duration(elapsed(done, now))}`, ...one(done) }
}

function logSleep(action, now) {
  const end = Math.min(action.end, now)
  const sleep = entry({ kind: 'SLEEP', start: Math.min(action.start, end - MINUTE), end })
  return { message: `Sleep saved, ${duration(elapsed(sleep, now))}`, ...one(sleep) }
}

function logNappy(action, now) {
  const at = orNow(action.at, now)
  const nappy = entry({ kind: 'NAPPY', start: at, wet: action.wet, dirty: action.dirty, stool: action.dirty ? action.stool ?? null : null })
  return { message: `${nappyName(nappy)} nappy${nappy.stool ? `, ${lower(nappy.stool)}` : ''} saved${atTime(at, now)}`, ...one(nappy) }
}

/** The mother pumped, see js/pump.js. Without a time she has just finished, so it began as long ago as it took. */
function logPump({ pumped, at = null }, now) {
  const line = pumpedLine(pumped)
  const start = orNow(at ?? now - (minutesOf(pumped) ?? 0) * MINUTE, now)
  return { message: `Pumping saved${line && `, ${line}`}${at === null ? '' : atTime(start, now)}`, ...one(entry({ kind: 'NOTE', start, note: pumpNote(pumped) })) }
}

/**
 * Two parents can each start a timer before their phones have heard from each other. This leaves one of each kind.
 * It follows from the rows alone, stamps included, so that both phones come to the same by themselves: save the rows as they are.
 * @param {Entry[]} entries  anything else among them is ignored
 * @returns {{ saves: Entry[], gone: { id: string, at: number }[] }}
 */
export function settle(entries) {
  const saves = []
  const gone = []
  for (const kind of ['BREAST', 'SLEEP']) {
    const timers = entries.filter((e) => e.kind === kind && isRunning(e))
    if (timers.length < 2) continue
    const stamp = Math.max(...timers.map((e) => e.updatedAt)) + 1
    timers.sort(byStart)
    let kept = timers[0]
    for (const later of timers.slice(1)) {
      const last = kept.segments.at(-1)
      if (later.start - (last ? last.end ?? last.start : kept.start) >= FORGOTTEN_FEED) {
        const closed = kind === 'BREAST' ? closeForgotten(kept, later.start) : withEnd(kept, later.start, later.start)
        saves.push({ ...closed, updatedAt: stamp })
        kept = later
      } else {
        const taps = replay(kept.segments, later.segments)
        kept = {
          ...kept, segments: taps.length ? taps : kept.segments, note: bothTexts(kept.note, later.note),
          transcript: bothTexts(kept.transcript, later.transcript), updatedAt: stamp,
        }
        gone.push({ id: later.id, at: stamp })
      }
    }
    if (!timers.includes(kept)) saves.push(kept)
  }
  return { saves, gone }
}

/** Every start, switch and pause of both feeds in the order they happened, so no minute counts twice. */
function replay(first, later) {
  // At the same moment the later feed's taps go first, so the earlier feed has the last word.
  const taps = [later, first].flatMap((list) => list.filter((s) => s.end !== s.start)
    .flatMap((s) => [{ at: s.start, side: s.side }, ...(s.end == null ? [] : [{ at: s.end, side: null }])])).sort((a, b) => a.at - b.at)
  const result = []
  for (const tap of taps) {
    const last = result.at(-1)
    const open = last && last.end == null ? last : null
    if ((open?.side ?? null) === tap.side) continue
    if (open) {
      result.pop()
      if (tap.at > open.start) result.push({ ...open, end: tap.at })
    }
    if (tap.side == null) continue
    const before = result.at(-1)
    if (before && before.end === tap.at && before.side === tap.side) result[result.length - 1] = { ...before, end: null }
    else result.push(segment(tap.side, tap.at))
  }
  // Both tapped Start at once, but different sides: the second tap corrects the first, as in switchSide.
  const [a, b] = result
  return b && a.end === b.start && b.start - a.start < MISTAKE ? [{ ...b, start: a.start }, ...result.slice(2)] : result
}

const bothTexts = (a, b) => isBlank(a) ? b : isBlank(b) || a.includes(b) ? a : `${a}\n${b}`

// ---- Changing the log ----

const nothing = (message) => ({ save: [], remove: [], message, undo: null, focus: null, draft: null, created: [], sideGuessed: null, also: [] })

/**
 * Runs one or more actions as one, with a single undo. Give it the log as it is at the moment of the tap: a timer that the other parent
 * or another tab has started is then switched, paused or stopped like one's own.
 * @param {Entry[]} entries  in any order
 * @param {Action[]} actions
 * @param {number} now
 * @param {{ me?: string|null, transcript?: string|null, replacing?: Entry|null, milk?: Milk|null }} [options]
 *   transcript: what was said, kept with the rows it created. replacing: a note that turned out to mean this, and goes.
 *   milk: for a bottle that doesn't say; otherwise the milk given last.
 * @returns {Change|null} null only with `replacing`: the note has been changed since, or a timer has, so nothing should happen
 */
export function perform(entries, actions, now, { me = null, transcript = null, replacing = null, milk = null } = {}) {
  const rows = new Map(entries.map((e) => [e.id, e]))
  const before = new Map()
  const removed = []
  if (replacing) {
    const there = rows.get(replacing.id)
    if (!there || !sameEntry(there, replacing)) return null
    before.set(there.id, there)
    rows.delete(there.id)
    removed.push(there.id)
  }
  let created = []
  let guessed = null
  const also = []
  const plans = []
  for (const action of actions) {
    const all = [...rows.values()]
    const state = {
      ...running(all), milk: milk ?? usualBottle(all).milk,
      lastBreastfeed: action.type === 'logFeed' ? breastfeedBefore(all, action.start) : lastBreastfeed(all, now),
    }
    const next = plan(state, action, now)
    if (replacing && !next.saves.length) return null
    const saves = next.saves.map((e) => {
      const old = rows.get(e.id) ?? null
      if (!before.has(e.id)) before.set(e.id, old)
      return old ? { ...e, updatedAt: Math.max(now, old.updatedAt + 1) } : { ...e, transcript, addedBy: me, updatedAt: now }
    })
    for (const e of saves) rows.set(e.id, e)
    // A later action may go on to change what an earlier one made.
    created = created.map((e) => rows.get(e.id))
    const fresh = saves.filter((e) => before.get(e.id) == null && !created.some((c) => c.id === e.id))
    created.push(...fresh)
    if ((action.type === 'startFeed' || action.type === 'logFeed') && !action.side) guessed = fresh.find((e) => e.kind === 'BREAST')?.id ?? guessed
    also.push(...(fresh.length ? next.also ?? [] : [next.message]))
    plans.push({ ...next, focus: saves.find((e) => e.id === next.focus?.id) ?? next.focus })
  }
  const message = plans.map((p) => p.message).join('. ')
  const save = [...before.keys()].filter((id) => rows.has(id)).map((id) => rows.get(id))
  // "Add it" beside something that was just logged would look as if that still had to be added.
  const draft = created.length ? null : plans.find((p) => p.draft)?.draft
  return addedUp({
    save, remove: removed, message, undo: before.size ? undoFor(before, save, message) : null, focus: plans.findLast((p) => p.focus)?.focus ?? null,
    draft: draft ? { ...draft, transcript } : null, created, sideGuessed: guessed ? rows.get(guessed) : null, also,
  }, rows.values(), now)
}

/** Whoever tops up a feed hears what it comes to. While a timer is running there is nothing to add up yet. @param {Change} change @param {Iterable<Entry>} rows the log after it @param {number} now @returns {Change} */
function addedUp(change, rows, now) {
  const part = change.undo && (change.created.findLast(isFeed) ?? change.focus)
  if (!part || !isFeed(part) || isRunning(part)) return change
  const whole = feedsAround([...rows], { from: part.start, to: part.start }, now).find((it) => it.parts.some((e) => e.id === part.id))
  const added = whole && addedTo(whole, part.id, now)
  return added ? { ...change, message: change.created.length > 1 ? change.message : added, also: [...change.also, added] } : change
}

const undoFor = (before, left, what = '') => ({
  restore: [...before.values()].filter(Boolean), remove: [...before].filter(([, old]) => old == null).map(([id]) => id), left, what,
})

/**
 * Saves what the editor made of a new entry, or puts a whole entry in place of the old one. For editing one that is there, see changeEntry.
 * @param {Entry[]} entries @param {Entry} edited @param {number} now
 * @param {{ me?: string|null, replacing?: Entry|null }} [options] @returns {Change}
 */
export function saveEntry(entries, edited, now, { me = null, replacing = null } = {}) {
  const old = entries.find((e) => e.id === edited.id) ?? null
  const note = replacing && entries.find((e) => e.id === replacing.id && sameEntry(e, replacing))
  const saved = { ...edited, addedBy: old ? old.addedBy : edited.addedBy ?? me, updatedAt: Math.max(now, (old?.updatedAt ?? 0) + 1) }
  const before = new Map([[edited.id, old]])
  if (note) before.set(note.id, note)
  const change = {
    ...nothing(old ? 'Changes saved' : 'Saved'), save: [saved], remove: note ? [note.id] : [], undo: undoFor(before, [saved]), focus: saved, created: old ? [] : [saved],
  }
  return old ? change : addedUp(change, [...entries.filter((e) => e.id !== note?.id), saved], now)
}

/**
 * Changes the row as it is now, so that a timer stopped meanwhile stays stopped. The editor's Save button:
 *   changeEntry(log.entries, original.id, (row) => mergeEdit(original, tidied(draft), row, now), now)
 * @param {Entry[]} entries @param {string} id @param {(row: Entry) => Entry} change @param {number} now
 * @returns {Change|null} null if it made no difference. With nothing to save but a message if the entry has gone.
 */
export function changeEntry(entries, id, change, now) {
  const row = entries.find((e) => e.id === id)
  if (!row) return nothing('Not saved. It has been deleted, or joined with another entry, on the other phone')
  const next = change(row)
  if (sameEntry(next, row)) return null
  const saved = { ...next, addedBy: row.addedBy, updatedAt: Math.max(now, row.updatedAt + 1) }
  return { ...nothing('Changes saved'), save: [saved], undo: undoFor(new Map([[id, row]]), [saved]), focus: saved }
}

/** @param {Entry[]} entries @param {string} id @returns {Change} */
export function deleteEntry(entries, id) {
  const row = entries.find((e) => e.id === id)
  return row ? { ...nothing('Deleted'), remove: [id], undo: undoFor(new Map([[id, row]]), []) } : nothing('Deleted')
}

/**
 * Takes a change back. If anyone has changed any of it since, nothing is touched: theirs may be the better one.
 * @param {Undo} undo @param {Entry[]} entries @param {number} now
 * @returns {{ done: boolean, save: Entry[], remove: string[], message: string }}
 */
export function undoing(undo, entries, now) {
  const rows = new Map(entries.map((e) => [e.id, e]))
  const untouched = undo.left.every((e) => rows.has(e.id) && sameEntry(rows.get(e.id), e)) &&
    undo.restore.every((e) => undo.left.some((l) => l.id === e.id) || !rows.has(e.id))
  if (!untouched) return { done: false, save: [], remove: [], message: 'Not undone. It has been changed on the other phone since' }
  for (const id of undo.remove) rows.delete(id)
  const back = undo.restore.map((e) => ({ ...e, updatedAt: Math.max(now, (rows.get(e.id)?.updatedAt ?? e.updatedAt) + 1) }))
  for (const e of back) rows.set(e.id, e)
  // The other parent may have started a timer since this one was stopped.
  const { saves, gone } = settle([...rows.values()])
  const save = new Map([...back, ...saves].map((e) => [e.id, e]))
  for (const { id } of gone) save.delete(id)
  return { done: true, save: [...save.values()], remove: [...undo.remove, ...gone.map((g) => g.id)], message: 'Undone' }
}

/** One undo for two changes, the second made to what the first left. @param {Undo} first @param {Undo|null} second @returns {Undo} */
export function joinUndo(first, second) {
  if (!second) return first
  const known = new Set([...first.restore.map((e) => e.id), ...first.remove])
  const redone = new Set([...second.left.map((e) => e.id), ...second.restore.map((e) => e.id), ...second.remove])
  return {
    restore: [...first.restore, ...second.restore.filter((e) => !known.has(e.id))], remove: [...first.remove, ...second.remove.filter((id) => !known.has(id))],
    left: [...first.left.filter((e) => !redone.has(e.id)), ...second.left], what: first.what,
  }
}

/** Answers "Which side?" for a feed whose first side was a guess. Pass the undo of its change on through joinUndo. @param {Side} side @returns {(row: Entry) => Entry} for changeEntry */
export const answerSide = (side) => (row) =>
  ({ ...row, segments: row.segments.map((s) => ({ ...s, side: s.side === row.segments[0].side ? side : otherSide(side) })) })

/** Lengths to offer for "How long was the feed?": none that would run past now. @param {number} start @param {number} now */
export const likelyLengths = (start, now) => [5, 10, 15, 20, 30].filter((minutes) => start + minutes * MINUTE <= now)

/** A second tap straight after the first is a shaky thumb, not another nappy. @param {Action|null} previous @param {Action} action @param {number} millis since the previous one */
export const isShakyTap = (previous, action, millis) =>
  previous != null && millis < (JSON.stringify(previous) === JSON.stringify(action) ? 3_000 : 400)

// ---- Editing. All return a new entry; none can make a time that hasn't come yet. ----

/** The whole entry, `delta` ms later. @param {Entry} e @param {number} delta @returns {Entry} */
export const movedBy = (e, delta) => ({
  ...e, start: e.start + delta, end: e.end == null ? null : e.end + delta,
  segments: e.segments.map((s) => ({ ...s, start: s.start + delta, end: s.end == null ? null : s.end + delta })),
})

/**
 * Moves only the start. The first stretch grows or is trimmed; at least a minute remains. Landing in a pause (here or in withEnd)
 * keeps the time chosen, but a pause never becomes feeding.
 * @param {Entry} e @param {number} newStart @param {number} now @returns {Entry}
 */
export function withStart(e, newStart, now) {
  if (!isSpan(e)) return { ...e, start: Math.min(newStart, now) }
  // A paused feed has no end yet, but its last stretch does; and a feed may end in a pause.
  const limit = e.segments.at(-1)?.end ?? e.end
  const start = Math.min(newStart, limit == null ? now : limit - MINUTE)
  if (!e.segments.length) return { ...e, start }
  let kept = e.segments.filter((s) => (s.end ?? Infinity) > start)
  if (!kept.length) kept = [e.segments.at(-1)]
  const [first, ...rest] = kept
  return { ...e, start, segments: [{ ...first, start: first.start === e.start ? start : Math.max(first.start, start) }, ...rest] }
}

/** Moves or sets the end, finishing a running timer. Never later than now or within a minute of the start. @param {Entry} e @param {number} newEnd @param {number} now @returns {Entry} */
export function withEnd(e, newEnd, now) {
  if (!isSpan(e)) return e
  const end = Math.max(Math.min(newEnd, now), e.start + MINUTE)
  if (!e.segments.length) return { ...e, end }
  let kept = e.segments.filter((s) => s.start < end)
  if (!kept.length) kept = [e.segments[0]]
  const last = kept.at(-1)
  const until = last.end == null || last.end === e.end ? end : Math.min(last.end, end)
  return { ...e, end, segments: [...kept.slice(0, -1), { ...last, end: until }] }
}

/** One stretch longer or shorter by `delta`; the later ones and the end move along. @param {Entry} e @param {number} index @param {number} delta @param {number} now @returns {Entry} */
export function withSegmentLength(e, index, delta, now) {
  const target = e.segments[index]
  if (target?.end == null) return e
  const last = e.segments.at(-1)
  const finish = e.end ?? last.end ?? last.start
  const change = Math.min(Math.max(delta, MINUTE - (target.end - target.start)), Math.max(now - finish, 0))
  return {
    ...e, end: e.end == null ? null : e.end + change,
    segments: e.segments.map((s, i) => i < index ? s : i === index ? { ...s, end: target.end + change }
      : { ...s, start: s.start + change, end: s.end == null ? null : s.end + change }),
  }
}

/** @param {Entry} e @param {number} index @param {Side} side @returns {Entry} */
export const withSegmentSide = (e, index, side) => ({ ...e, segments: e.segments.map((s, i) => i === index ? { ...s, side } : s) })

/** A finished feed with another stretch at its end. To make room first: withExtraSegment(withRoomFor(e, length, now), side, length, now). @param {Entry} e @param {Side} side @param {number} length @param {number} now @returns {Entry} */
export function withExtraSegment(e, side, length, now) {
  if (e.end == null) return e
  const to = Math.min(e.end + length, now)
  return to <= e.end ? e : { ...e, end: to, segments: [...e.segments, segment(side, e.end, to)] }
}

/** Without one stretch, closing the gap it leaves. The last remaining one can't be removed, nor any of a running feed. @param {Entry} e @param {number} index @returns {Entry} */
export function withoutSegment(e, index) {
  const removed = e.segments[index]
  if (e.segments.length < 2 || !removed || e.end == null) return e
  const next = e.segments[index + 1]
  if (!next) {
    const rest = e.segments.slice(0, -1)
    return { ...e, end: rest.at(-1).end, segments: rest }
  }
  const gap = next.start - removed.start
  return {
    ...e, end: e.end - gap,
    segments: [...e.segments.slice(0, index), ...e.segments.slice(index + 1).map((s) => ({ ...s, start: s.start - gap, end: s.end == null ? null : s.end - gap }))],
  }
}

/** A finished feed moved earlier, if it couldn't grow by `length` without running into the future. @param {Entry} e @param {number} length @param {number} now @returns {Entry} */
export const withRoomFor = (e, length, now) => e.end == null ? e : movedBy(e, Math.min(now - e.end - length, 0))

/** Moves the entry to begin at `newStart`, or as near as the present allows. A running one keeps running. @param {Entry} e @param {number} newStart @param {number} now @returns {Entry} */
export const movedTo = (e, newStart, now) => isRunning(e) ? withStart(e, newStart, now) : movedBy(e, Math.min(newStart, now - elapsed(e, now)) - e.start)

/** Applies a TimeEdit. Twice is harmless. The − and + beside a time: withTimes(draft, { start: draft.start + 5 * MINUTE }, now). @param {Entry} e @param {TimeEdit} edit @param {number} now @returns {Entry} */
export function withTimes(e, { moveTo = null, start = null, end = null }, now) {
  const moved = moveTo == null ? e : movedTo(e, moveTo, now)
  const toStart = (x) => start == null ? x : withStart(x, start, now)
  const toEnd = (x) => end == null ? x : withEnd(x, end, now)
  // Whichever end moves outwards goes first, so the other never trips over the old one.
  return start != null && start <= moved.start ? toEnd(toStart(moved)) : toStart(toEnd(moved))
}

/** The edit that ends a running timer. If it was paused, feeding really finished when the pause began. @param {Entry} e @param {number} now @returns {TimeEdit} */
export const ending = (e, now) => ({ end: isPaused(e) ? e.segments.at(-1).end : now })

const SNAP = 5 * MINUTE
/** `original` dragged by `delta`, landing on a five-minute mark. A tiny drag changes nothing. @param {number} original @param {number} delta */
export const snapped = (original, delta) => Math.abs(delta) <= SNAP / 2 ? original : Math.floor((original + delta + SNAP / 2) / SNAP) * SNAP

// What someone means when they pick only a clock time or only a date. Null means "That time hasn’t happened yet".

export const NOT_YET = 'That time hasn’t happened yet'

/** Longer than this and a time picked "across midnight" more likely means the whole entry should move. */
const longestLikely = (e) => (e.kind === 'SLEEP' ? 16 : 4) * HOUR
/** The last time the clock showed `time`, no later than `limit`. */
function lastTime(time, limit) {
  const day = dateOf(limit)
  const sameDay = momentOf(day, time)
  return sameDay <= limit ? sameDay : momentOf(addDays(day, -1), time)
}

const nearest = (/** @type {number[]} */ moments, /** @type {number} */ to) => moments.sort((a, b) => Math.abs(a - to) - Math.abs(b - to))[0]

/**
 * A new start, or the time of a moment, picked as 'HH:MM'. Later than the end is taken as the evening before; if that would make an absurdly
 * long entry, the end wasn't corrected yet and the whole entry moves instead.
 * @param {Entry} e @param {string} time @param {number} now @returns {TimeEdit|null} for withTimes
 */
export function startAt(e, time, now) {
  if (isRunning(e)) return { start: lastTime(time, now) }
  if (!isSpan(e)) {
    const sameDay = momentOf(dateOf(e.start), time)
    return { moveTo: sameDay <= now ? sameDay : lastTime(time, now) }
  }
  const before = lastTime(time, e.end - MINUTE)
  if (e.end - before <= Math.max(longestLikely(e), e.end - e.start)) return { start: before }
  // One that runs over midnight has two days to choose from: the one that moves it least, if that has happened yet.
  const moved = nearest([dateOf(e.start), dateOf(e.end)].map((day) => momentOf(day, time)).filter((at) => at + (e.end - e.start) <= now), e.start)
  return moved === undefined ? null : { moveTo: moved }
}

/** A new end picked as 'HH:MM'. Earlier than the start is taken as the next day, or else the whole entry moves. @param {Entry} e @param {string} time @param {number} now @returns {TimeEdit|null} */
export function endAt(e, time, now) {
  if (!isSpan(e)) return null
  const day = dateOf(e.start)
  const sameDay = momentOf(day, time)
  const nextDay = momentOf(addDays(day, 1), time)
  if (sameDay > e.start) return sameDay <= now ? { end: sameDay } : null
  if (nextDay <= now && nextDay - e.start <= Math.max(longestLikely(e), elapsed(e, now))) return { end: nextDay }
  // Only a finished entry has a length to keep; a running one can't have ended before it began.
  if (e.end == null) return null
  return { moveTo: nearest([day, dateOf(e.end)].map((it) => momentOf(it, time)).filter((at) => at <= now), e.end) - (e.end - e.start) }
}

/** The same clock time on another date, 'YYYY-MM-DD'. @param {Entry} e @param {string} date @param {number} now @returns {TimeEdit|null} */
export function onDate(e, date, now) {
  const moved = momentOf(date, timeOf(e.start)) + (e.start % MINUTE + MINUTE) % MINUTE
  if (moved + (isRunning(e) ? 0 : elapsed(e, now)) > now) return null
  return isRunning(e) ? { start: moved } : { moveTo: moved }
}

/**
 * Only what was changed from `original` to `edited` is applied to `row`, so a timer stopped or switched while the editor was open keeps its state.
 * @param {Entry} original @param {Entry} edited @param {Entry} row  as it is in the log now @param {number} now @returns {Entry}
 */
export function mergeEdit(original, edited, row, now) {
  const times = (e) => JSON.stringify([e.start, e.end, e.segments.map((s) => [s.side, s.start, s.end])])
  let timed
  if (times(edited) === times(original)) timed = row
  else if (times(row) === times(original) || edited.end !== original.end) timed = edited
  else {
    timed = withStart(row, edited.start, now)
    const sides = edited.segments.map((s) => s.side)
    if (sides.join() !== original.segments.map((s) => s.side).join()) timed = { ...timed, segments: timed.segments.map((s, i) => ({ ...s, side: sides[i] ?? s.side })) }
  }
  const merged = { ...row, start: timed.start, end: timed.end, segments: timed.segments }
  for (const field of ['amountMl', 'milk', 'wet', 'dirty', 'stool', 'note']) if (edited[field] !== original[field]) merged[field] = edited[field]
  return merged
}

/** What a new entry begins with in the editor. @param {Entry[]} entries @param {Kind} kind @param {number} at @param {number} now @returns {Entry} */
export function newEntry(entries, kind, at, now) {
  const length = kind === 'BREAST' ? 20 * MINUTE : kind === 'SLEEP' ? HOUR : 0
  const start = Math.min(at, now - length)
  switch (kind) {
    case 'BREAST': return finishedFeed(nextSide({ lastBreastfeed: breastfeedBefore(entries, start) }), start, start + length)
    case 'SLEEP': return entry({ kind, start, end: start + length })
    case 'BOTTLE': return entry({ kind, start, ...usualBottle(entries) })
    case 'NAPPY': return entry({ kind, start, wet: true })
    default: return entry({ kind, start, note: '' })
  }
}

/** Drops what can't be seen in the editor: blank notes, and a stool colour on a nappy that is only wet. @param {Entry} e @returns {Entry} */
export const tidied = (e) => ({ ...e, note: e.note?.trim() || null, stool: e.dirty ? e.stool : null })
/** A note needs words ("Write something first"); anything else can always be saved. @param {Entry} e */
export const isReady = (e) => e.kind !== 'NOTE' || !isBlank(e.note)
/** Whether closing the editor now would lose something worth keeping: "Save the changes?" @param {Entry} original @param {Entry} draft */
export const isChanged = (original, draft) => isReady(draft) && !sameEntry(tidied(draft), tidied(original))
/** What − and + change an amount by: colostrum comes in drops, bottles don't. @param {number} amount @param {boolean} up */
export const amountStep = (amount, up) => (up ? amount < 5 : amount <= 5) ? 0.5 : (up ? amount < 20 : amount <= 20) ? 1 : 5

// ---- Summaries ----

/**
 * Counts for one window. Plain facts only: no targets, no judgement. A mixed nappy counts in both wet and dirty, but once in nappies.
 * `feeds` are the whole ones (js/sittings.js) that began in the window, `breastfeeds` and `bottles` those of them with any time at the breast and with any bottle: one with
 * both is in both. `breastParts` and `bottleParts` are what was logged in the window itself, which can be there without `feeds`, if the feed began before it.
 * @typedef {{ from: number, to: number, feeds: number, breastfeeds: number, bottles: number, breastParts: number, bottleParts: number, breastMillis: number, leftMillis: number, rightMillis: number,
 *   bottleMl: number, mlByMilk: { milk: Milk, amountMl: number }[], bottlesWithoutAmount: number, longestFeedGap: number|null,
 *   sleeps: number, sleepMillis: number, longestSleep: number, wet: number, dirty: number, nappies: number, stools: Stool[], notes: Entry[], isEmpty: boolean }} Summary
 *
 * Feeds, nappies and notes belong to the window they start in (`from` inclusive, `to` exclusive). A whole feed is counted where it began, but every breastfeed's time and
 * bottle's amount where it was: so days always add up. Sleep is cut at the window's edges, and
 * overlapping sleeps are counted once. What is ahead of now hasn't happened yet, so it isn't counted, and when she pumped is none of the baby's: js/pumping.js.
 * @param {Entry[]} entries @param {{ from: number, to: number }} window @param {number} now @returns {Summary}
 */
export function summarise(entries, { from, to }, now) {
  const inside = entries.filter((e) => e.start >= from && e.start < to && !isAhead(e, now) && !isPumping(e)).sort(byStart)
  const breast = inside.filter((e) => e.kind === 'BREAST')
  const bottles = inside.filter((e) => e.kind === 'BOTTLE')
  const nappies = inside.filter((e) => e.kind === 'NAPPY')
  const whole = feedsAround(entries, { from, to }, now).filter((it) => it.start >= from && it.start < to)
  const starts = whole.map((it) => it.start)
  const gaps = starts.slice(1).map((start, i) => start - starts[i])
  const sleeps = mergedSleeps(entries, from, Math.min(to, Math.max(now, from)), now).map(([a, b]) => b - a)
  const notes = inside.filter((e) => !isBlank(noteWords(e)))
  const sum = (list, of) => list.reduce((total, x) => total + of(x), 0)
  return {
    from, to, feeds: whole.length, breastfeeds: whole.filter((it) => it.breast.length).length, bottles: whole.filter((it) => it.bottles.length).length,
    breastParts: breast.length, bottleParts: bottles.length,
    breastMillis: sum(breast, (e) => feedingTime(e, now)),
    leftMillis: sum(breast, (e) => feedingTime(e, now, 'LEFT')),
    rightMillis: sum(breast, (e) => feedingTime(e, now, 'RIGHT')),
    bottleMl: sum(bottles, (e) => e.amountMl ?? 0),
    mlByMilk: MILKS.map((milk) => bottles.filter((e) => e.milk === milk && e.amountMl != null)).filter((list) => list.length)
      .map((list) => ({ milk: list[0].milk, amountMl: sum(list, (e) => e.amountMl) })),
    bottlesWithoutAmount: bottles.filter((e) => e.amountMl == null).length,
    longestFeedGap: gaps.length ? Math.max(...gaps) : null,
    sleeps: sleeps.length, sleepMillis: sum(sleeps, (x) => x), longestSleep: Math.max(0, ...sleeps),
    wet: nappies.filter((e) => e.wet).length, dirty: nappies.filter((e) => e.dirty).length, nappies: nappies.length,
    stools: [...new Set(nappies.map((e) => e.stool).filter(Boolean))], notes,
    isEmpty: whole.length + breast.length + bottles.length + sleeps.length + nappies.length + notes.length === 0,
  }
}

/** Sleep stretches cut to the window, with overlapping ones joined (two parents may both log a nap). */
function mergedSleeps(entries, from, to, now) {
  const merged = []
  const cut = entries.filter((e) => e.kind === 'SLEEP').map((e) => [Math.max(e.start, from), Math.min(e.end ?? now, to)]).filter(([a, b]) => a < b)
  for (const [a, b] of cut.sort((x, y) => x[0] - y[0])) {
    const last = merged.at(-1)
    if (last && a < last[1]) last[1] = Math.max(last[1], b)
    else merged.push([a, b])
  }
  return merged
}

/** Local midnight to local midnight, which is 23 or 25 hours when the clocks change. @param {string} date */
export const dayWindow = (date) => ({ from: momentOf(date), to: momentOf(addDays(date, 1)) })
/** The last 24 hours, up to and including this very moment. @param {number} now */
export const lastDayWindow = (now) => ({ from: now - DAY, to: now + 1 })

/** "4 breast, 2 bottle, 1 both", which adds up to `feeds`. @param {Summary} s */
export function kindsOfFeed({ feeds, breastfeeds, bottles }) {
  const both = breastfeeds + bottles - feeds
  return [[breastfeeds - both, 'breast'], [bottles - both, 'bottle'], [both, 'both']].filter(([count]) => count > 0).map((it) => it.join(' ')).join(', ')
}

/** The finer points as [label, value], in reading order. Leaves out whatever didn't happen. @param {Summary} s @returns {[string, string][]} */
export function details(s) {
  const lines = []
  if (s.breastfeeds > 0 && s.bottles > 0) lines.push(['Feeds', kindsOfFeed(s)])
  if (s.breastParts > 0) {
    // Dropping the seconds from each on its own would leave sides that don't add up to the whole.
    const right = Math.floor(s.breastMillis / MINUTE) - Math.floor(s.leftMillis / MINUTE)
    lines.push(['Breastfeeding', `${duration(s.breastMillis)} (left ${duration(s.leftMillis)}, right ${duration(right * MINUTE)})`])
  }
  if (s.bottleParts > 0) {
    const parts = s.mlByMilk.map(({ milk, amountMl }) => `${ml(amountMl)} ${lower(milk)}`)
    if (s.bottlesWithoutAmount > 0) parts.push(`${s.bottlesWithoutAmount} with no amount`)
    const all = parts.join(', ')
    lines.push(['Bottle', s.mlByMilk.length === 1 && parts.length === 1 ? all : s.bottleMl > 0 ? `${ml(s.bottleMl)} (${all})` : all])
  }
  if (s.longestFeedGap != null) lines.push(['Longest gap between these feeds', `${duration(s.longestFeedGap)}, start to start`])
  if (s.sleeps > 0) lines.push(['Longest sleep', duration(s.longestSleep) + (s.sleeps === 1 ? '' : `, of ${s.sleeps} sleeps`)])
  if (s.nappies > 0) {
    const mixed = s.wet + s.dirty - s.nappies
    lines.push(['Nappy changes', `${s.nappies}${mixed > 0 ? ` (${mixed} mixed, counted as wet and dirty)` : ''}`])
  }
  if (s.stools.length) lines.push(['Colours seen', s.stools.map(lower).join(', ')])
  return lines
}

/** "8 feeds, 60 ml by bottle, 13h 20m sleep, 5 wet, 3 dirty". @param {Summary} s */
export const inWords = (s) => [
  s.feeds === 1 ? '1 feed' : `${s.feeds} feeds`, s.bottleMl > 0 && `${ml(s.bottleMl)} by bottle`, `${duration(s.sleepMillis)} sleep`, `${s.wet} wet`, `${s.dirty} dirty`,
].filter(Boolean).join(', ')

/** @typedef {'LAST_DAY'|'TODAY'|'YESTERDAY'} Period */
export const PERIODS = /** @type {{ id: Period, label: string }[]} */ (
  [{ id: 'LAST_DAY', label: '24 hours' }, { id: 'TODAY', label: 'Today' }, { id: 'YESTERDAY', label: 'Yesterday' }])

/** @param {Period} period @param {number} now */
export const periodWindow = (period, now) =>
  period === 'LAST_DAY' ? lastDayWindow(now) : dayWindow(period === 'TODAY' ? dateOf(now) : addDays(dateOf(now), -1))

/** The period in words that still make sense when read later. @param {Period} period @param {number} now @param {Baby} baby */
export function periodText(period, now, baby) {
  const today = dateOf(now)
  if (period === 'LAST_DAY') return `Last 24 hours, to ${clock(now)} ${dayName(today)}`
  if (period === 'TODAY') return `Today, ${dayName(today)}, up to ${clock(now)}`
  const yesterday = addDays(today, -1)
  const day = earlyDay(baby, yesterday)
  return `Yesterday, ${dayName(yesterday)}${day ? ` (${day.toLowerCase()})` : ''}`
}

/** The summary as plain text for the midwife, to share or copy. @param {Entry[]} entries @param {Period} period @param {number} now @param {Baby} baby */
export function midwifeText(entries, period, now, baby) {
  return summaryText(babyAndAge(baby, dateOf(now)), periodText(period, now, baby), summarise(entries, periodWindow(period, now), now))
}

/** @param {string} heading @param {string} period @param {Summary} s */
export function summaryText(heading, period, s) {
  const lines = [heading, period, '', `Feeds: ${s.feeds}`, `Sleep: ${duration(s.sleepMillis)}`, `Wet nappies: ${s.wet}`, `Dirty nappies: ${s.dirty}`]
  const finer = details(s)
  if (finer.length) lines.push('', ...finer.map(([name, value]) => `${name}: ${value}`))
  if (s.notes.length) lines.push('', 'Notes', ...s.notes.map((e) => `${noteHeading(e)}: ${noteWords(e).trim()}`))
  // An unbreakable space makes a text message cost more and is awkward to search for.
  return lines.join('\n').trimEnd().replaceAll('\u00A0', ' ')
}

/** The last seven days, today first, none before the birth: for a table like Android's, where a day with nothing logged shows dashes. @param {Entry[]} entries @param {number} now @param {Baby} baby @returns {{ date: string, day: string|null, summary: Summary }[]} */
export const lastWeek = (entries, now, baby) => [0, 1, 2, 3, 4, 5, 6].map((ago) => addDays(dateOf(now), -ago)).filter((date) => !baby.born || date >= baby.born)
  .map((date) => ({ date, day: earlyDay(baby, date)?.toLowerCase() ?? null, summary: summarise(entries, dayWindow(date), now) }))

/** Everything touching the window, oldest first, including what began before it or is still running. @param {Entry[]} entries @param {{ from: number, to: number }} window */
export const touching = (entries, { from, to }) =>
  entries.filter((e) => e.start < to && (e.start >= from || (e.end != null && e.end > from) || isRunning(e))).sort(byStart)

/** Saved while a phone's clock was ahead. Nothing counts these until their time comes, so list them to be corrected. @param {Entry[]} entries @param {number} now */
export const aheadOf = (entries, now) => entries.filter((e) => isAhead(e, now)).sort(byStart)

// ---- Timeline ----

/** When the entry stops on the timeline: its end, now if running, or its only moment. @param {Entry} e @param {number} now */
export const visibleEnd = (e, now) => isSpan(e) ? Math.max(e.end ?? now, e.start) : e.start
/** Whether any of it is in the window. @param {Entry} e @param {{ from: number, to: number }} window */
export const touches = (e, { from, to }) => e.start < to && (e.start >= from || (isSpan(e) && (e.end ?? Infinity) > from))
/** @returns {'SLEEP'|'FEED'|'NAPPY'|'NOTE'} */
export const laneOf = (/** @type {Kind} */ kind) => kind === 'BREAST' || kind === 'BOTTLE' ? 'FEED' : kind

/** Every whole hour on the clock in the window, including an hour that happens twice. @param {number} from @param {number} to @returns {number[]} */
export function hourMarks(from, to) {
  const d = new Date(from)
  const marks = []
  for (let at = from - d.getMinutes() * MINUTE - d.getSeconds() * 1000 - d.getMilliseconds(); at < to; at += HOUR) if (at >= from) marks.push(at)
  return marks
}

/** An entry on its own: clipped to the window, and stretched to at least `minLength` so that it can be read. @param {Entry} e @param {{ from: number, to: number }} window @param {number} now @param {number} minLength */
export function place(e, { from, to }, now, minLength) {
  const within = (at) => Math.min(Math.max(at, from), to) - from
  const end = visibleEnd(e, now)
  const top = within(e.start)
  const bottom = Math.min(Math.max(within(end), top + minLength), to - from)
  return { entry: e, top: Math.max(Math.min(top, bottom - minLength), 0), bottom, column: 0, columns: 1, clippedStart: e.start < from, clippedEnd: end > to }
}

/**
 * Where the entries of one lane go. Those that would cover each other are put side by side. `top` and `bottom` are ms from the top of the window,
 * each entry at least `minLength` tall so that it can be read. Feeds go by layoutFeeds in js/feedlane.js.
 * @param {Entry[]} entries @param {{ from: number, to: number }} window @param {number} now @param {number} minLength
 * @returns {{ entry: Entry, top: number, bottom: number, column: number, columns: number, clippedStart: boolean, clippedEnd: boolean }[]}
 */
export function layoutLane(entries, window, now, minLength) {
  const placed = entries.map((e) => place(e, window, now, minLength)).sort((a, b) => a.top - b.top || byStart(a.entry, b.entry))
  let group = []
  let ends = []
  for (const next of placed) {
    if (ends.length && Math.max(...ends) <= next.top) { group = []; ends = [] }
    const free = ends.findIndex((end) => end <= next.top)
    next.column = free >= 0 ? free : ends.length
    ends[next.column] = next.bottom
    group.push(next)
    for (const one of group) one.columns = ends.length
  }
  return placed
}

// ---- Answers and names ----

/** What the log says to a question asked in words. @param {'LAST_FEED'|'LAST_SIDE'|'LAST_NAPPY'|'LAST_SLEEP'} question @param {Entry[]} entries @param {number} now */
export function answer(question, entries, now) {
  const last = (which) => latest(entries, (e) => !isAhead(e, now) && which(e))
  const ago = (at) => `${clock(at)}, ${duration(now - at)} ago`
  switch (question) {
    case 'LAST_FEED': {
      const whole = lastWhole(entries, now)
      if (!whole) return 'No feeds logged yet'
      const feed = whole.last
      return `Last feed ${ago(whole.start)} (${whole.isInParts ? totalOf(whole, now) : feed.kind === 'BREAST' ? lower(lastSide(feed)) : feed.amountMl == null ? 'bottle' : ml(feed.amountMl)})`
    }
    case 'LAST_SIDE': {
      const feed = lastBreastfeed(entries, now)
      if (!feed) return 'No breastfeeds logged yet'
      const next = suggestedSide(entries, now)
      return `Last side was ${lower(lastSide(feed))}${next ? `. Try ${lower(next)} next` : ''}`
    }
    case 'LAST_NAPPY': {
      const nappy = last((e) => e.kind === 'NAPPY')
      return nappy ? `Last nappy ${ago(nappy.start)} (${nappyName(nappy).toLowerCase()})` : 'No nappies logged yet'
    }
    default: {
      const sleep = last((e) => e.kind === 'SLEEP')
      if (!sleep) return 'No sleep logged yet'
      return isRunning(sleep) ? `Asleep for ${duration(elapsed(sleep, now))}, since ${clock(sleep.start)}`
        : `Woke ${ago(sleep.end)} after ${duration(elapsed(sleep, now))}`
    }
  }
}

/**
 * The small mark beside what each parent added. Empty while there is only one to tell apart.
 * @param {Iterable<{ id: string, name: string, updatedAt?: number }>} people @param {string} me @param {boolean} [sharing]
 * @returns {Map<string, { name: string, letters: string, tint: number, isMe: boolean }>} by id, as in entry.addedBy; tint is 0, 1, ...
 */
export function marksOf(people, me, sharing = true) {
  const groups = new Map()
  // Someone with a new phone has a new id, but is still the same person, by the name they gave last. Sorted by id, so both phones agree on the tints.
  for (const p of [...people].filter((p) => !isBlank(p.name)).sort((a, b) => a.id < b.id ? -1 : 1)) {
    const key = p.name.trim().toLowerCase()
    groups.set(key, [...(groups.get(key) ?? []), p])
  }
  const marks = new Map()
  if (!sharing && groups.size < 2) return marks
  const names = [...groups.values()].map((group) => group.reduce((a, b) => (b.updatedAt ?? 0) > (a.updatedAt ?? 0) ? b : a).name.trim())
  const letters = markLetters(names);
  [...groups.values()].forEach((group, tint) => {
    const mark = { name: names[tint], letters: letters[tint], tint, isMe: group.some((p) => p.id === me) }
    for (const p of group) marks.set(p.id, mark)
  })
  return marks
}
