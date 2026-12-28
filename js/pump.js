/**
 * Pumping is kept in ordinary notes that begin with a marker, as questions and visits are (marked.js). It is about the mother, so nothing that counts what the baby
 * had may count it. The note's start is when the pumping began.
 *
 *   Pumped: left 10m 40 ml, right 12m 35 ml
 *   Pumped: both 15m, left 40 ml, right 35 ml
 *   Pumped:
 *   Pumping plan: every 3h, once 11 pm to 5 am
 *
 * The app writes nothing else, but people type and older versions edit notes, so more than that is understood. Exactly as in the Android app (domain/PumpNotes.kt,
 * PumpEditing.kt and PumpTimer.kt): test/pump/cases.json holds both to it. Pure, like domain.js.
 *
 * @typedef {{ minutes: number|null, ml: number|null }} PumpPart  Of one side, or of both. Either can be missing: nobody has to say.
 * @typedef {{ type: 'pumped', left: PumpPart|null, right: PumpPart|null, both: PumpPart|null, all: PumpPart|null, more: string|null }} Pumped
 *   both: at the same time. all: without a side, or in all where the sides are told apart as well. more: whatever else was written. With nothing in it, only that it was.
 * @typedef {{ from: number, to: number, once: boolean }} Night  From one time of day up to another, in minutes after midnight. once: one may fall into it, otherwise none.
 * @typedef {{ type: 'pumpPlan', every: number|null, times: number[], night: Night|null }} PumpPlan
 *   every: minutes from the beginning of one to the beginning of the next. times: minutes after midnight, by the clock, in order. Neither: no plan. night: only with every.
 * @typedef {'LEFT'|'RIGHT'|'BOTH'} PumpedWith
 * @typedef {{ with: PumpedWith|null, from: number }[]} PumpTimer  One stretch after the other. Null: nobody said which side.
 */
import { HOUR, MINUTE, duration, ml } from './format.js'

const BLANKS = '[ \\t\\r\\n\\u00A0]'
const trim = (text) => text.replace(new RegExp(`^${BLANKS}+`), '').replace(new RegExp(`${BLANKS}+$`), '')
const sum = (a, b) => (a === null ? b : b === null ? a : a + b)
const most = (...values) => { const known = values.filter((it) => it !== null); return known.length ? Math.max(...known) : null }

/** @returns {PumpPart} */
const part = (minutes = null, amount = null) => ({ minutes, ml: amount })
const plus = (a, b) => (a ? part(sum(a.minutes, b.minutes), sum(a.ml, b.ml)) : b)
const isEmpty = (it) => it.minutes === null && it.ml === null
const orNull = (it) => (it && !isEmpty(it) ? it : null)

/** @param {Partial<Pumped>} [parts] @returns {Pumped} */
export const pumpedOf = (parts = {}) => ({ type: 'pumped', left: null, right: null, both: null, all: null, more: null, ...parts })
/** @param {Partial<PumpPlan>} [parts] @returns {PumpPlan} */
export const planOf = (parts = {}) => ({ type: 'pumpPlan', every: null, times: [], night: null, ...parts })

/** Both sides at once take the time of one. One after the other they add up. Someone's own total counts, unless it is less than its parts. @param {Pumped} it */
export const minutesOf = ({ left, right, both, all }) => most(both?.minutes ?? null, all?.minutes ?? null, sum(left?.minutes ?? null, right?.minutes ?? null))
/** All of it, as far as it was written down. @param {Pumped} it */
export const mlOf = ({ left, right, both, all }) => most(both?.ml ?? null, all?.ml ?? null, sum(left?.ml ?? null, right?.ml ?? null))

const figures = (it) => [it.minutes !== null && duration(it.minutes * MINUTE), it.ml !== null && ml(it.ml)].filter(Boolean).join(' ')

/** "both 15m, left 40 ml, right 35 ml". Empty if nothing is known. @param {Pumped} it */
export function pumpedLine({ left, right, both, all }) {
  const sided = Object.entries({ both, left, right }).filter(([, it]) => it).map(([side, it]) => [side, figures(it)].filter(Boolean).join(' '))
  const whole = all && figures(all)
  return [...sided, ...(whole ? [sided.length ? `${whole} in all` : whole] : [])].join(', ')
}

export const isPlanned = (/** @type {PumpPlan} */ { every, times }) => every !== null || times.length > 0

/** "9 am", "12:30 pm", for a time of day in minutes. */
export function timeOfDay(/** @type {number} */ minutes) {
  const hour = Math.floor(minutes / 60)
  return `${hour % 12 || 12}${minutes % 60 ? `:${String(minutes % 60).padStart(2, '0')}` : ''} ${hour < 12 ? 'am' : 'pm'}`
}

/** "every 3h, once 11 pm to 5 am". @param {PumpPlan} it */
export const planLine = ({ every, times, night }) => every !== null
  ? `every ${duration(every * MINUTE)}${night ? `, ${night.once ? 'once' : 'none'} ${timeOfDay(night.from)} to ${timeOfDay(night.to)}` : ''}`
  : times.length ? times.map(timeOfDay).join(', ') : 'off'

/** As it is kept in the note. @param {Pumped|PumpPlan} it */
export const pumpNote = (it) => it.type === 'pumpPlan' ? `Pumping plan: ${planLine(it)}` : ['Pumped:', pumpedLine(it)].filter(Boolean).join(' ') + (it.more === null ? '' : `\n${it.more}`)
/** Without the marker, for wherever an icon or a heading already says what it is. @param {Pumped|PumpPlan} it */
export const pumpWords = (it) => it.type === 'pumpPlan' ? planLine(it) : [pumpedLine(it), it.more].filter(Boolean).join('\n') || 'Pumped'

// ---- Reading ----

/** Longer or more than this wasn't meant. */
const LONGEST = 600
const MOST_ML = 2000
/** Baby bottles mark an ounce as 30 ml, as in the sentence parser. */
const OUNCE = 30

/** Each looks only where it is told to. */
const at = (source) => { const it = new RegExp(source, 'y'); return (text, from) => { it.lastIndex = from; return it.exec(text) } }
const blanksHere = at(String.raw`[ ]*`)
const partEnds = at(String.raw`[,;.+&/]|(?:and|then)\b`)
const bothSides = at(String.raw`(?:the )?(?:left and right|right and left|left ?[&+/] ?right|right ?[&+/] ?left)\b`)
const oneSide = at(String.raw`(?:the )?(left|right|both|l|r)\b(?: (?:sides?|breasts?|boobs?|booby|boobies|one)\b)?`)
const hoursTold = at(String.raw`(\d{1,2}) ?(?:hours?|hrs?|h)\b(?: ?(?:and )?(\d{1,2}) ?(?:minutes?|mins?|m)\b)?`)
const minutesTold = at(String.raw`(\d{1,3}) ?(?:minutes?|mins?|m)\b`)
const mlTold = at(String.raw`(\d{1,4}(?:[.,]\d{1,2})?) ?(mls?|mils?|millilit(?:re|er)s?|oz|ounces?)\b`)
const ofEach = at(String.raw`(?:each|per|a|every) (?:side|breast|boob)\b|each\b`)
const unsaid = at(String.raw`(?:in (?:all|total)|total|altogether|about|around|on|from|for|of milk|of|milk)\b|[:=–-]`)

/** As long as what was written, so that a place in it is a place in the note. */
const plainly = (text) => text.replace(/[A-Z\u00A0\t]/g, (it) => (it >= 'A' && it <= 'Z' ? it.toLowerCase() : ' '))

/** To one decimal, and a half to the even one, as Kotlin does. */
function tenths(value) {
  const all = value * 10
  const down = Math.floor(all)
  return (all - down === 0.5 ? down + (down % 2) : Math.round(all)) / 10
}

/** What follows "Pumped:", up to the end of that line, and the rest [below] it. Whatever isn't understood is kept as words. @param {string} line @param {string} below @returns {Pumped} */
export function readPumped(line, below) {
  const text = plainly(line)
  const told = []
  let from = 0
  let rest = text.length
  while (from < text.length) {
    const read = partFrom(text, from)
    if (!read) { rest = from; break }
    told.push(...read.told)
    from = read.to
  }
  const it = pumpedOf({ more: [trim(line.slice(rest)), trim(below)].filter(Boolean).join('\n') || null })
  for (const one of told) {
    if (one.side) it[one.side] = plus(it[one.side], one.part)
    else if (!isEmpty(one.part)) it.all = plus(it.all, one.part)
    // "15 minutes, 40 ml each"
    if (one.each) for (const side of ['left', 'right']) it[side] = plus(it[side], one.each)
  }
  /** "Left 10 minutes, 40 ml" is all about the left. */
  const fill = (side) => {
    const { all, [side]: own } = it
    if (!all) return
    it.all = orNull(part(own.minutes === null ? null : all.minutes, own.ml === null ? null : all.ml))
    it[side] = part(own.minutes ?? all.minutes, own.ml ?? all.ml)
  }
  // Each side has its own figures: "both 40 ml each" isn't a third.
  if (it.both && isEmpty(it.both) && it.left && it.right) it.both = null
  else if (it.both) fill('both')
  else if (it.left && !it.right) fill('left')
  else if (it.right && !it.left) fill('right')
  return it
}

/** One side with what belongs to it, and where the next begins. Null if there is anything else in it. */
function partFrom(text, from) {
  const told = []
  let side = null
  let own = part()
  let each = null
  let isEach = false
  let last = null
  let here = from
  const next = () => {
    told.push({ side, part: own, each })
    side = null
    own = part()
    each = null
    last = null
  }
  const figure = (one) => {
    if ((one.minutes !== null && own.minutes !== null) || (one.ml !== null && own.ml !== null)) next()
    if (isEach) each = plus(each, one); else own = plus(own, one)
    last = isEach ? null : one
    isEach = false
  }
  for (;;) {
    here += blanksHere(text, here)[0].length
    if (here >= text.length) break
    const sides = bothSides(text, here)
    const one = oneSide(text, here)
    const long = hoursTold(text, here)
    const short = minutesTold(text, here)
    const much = mlTold(text, here)
    const end = partEnds(text, here)
    let found
    if (sides || one) {
      if (side) next()
      side = sides ? 'both' : { l: 'left', left: 'left', r: 'right', right: 'right' }[one[1]] ?? 'both'
      found = sides ?? one
    } else if (long || short) {
      const minutes = long ? Number(long[1]) * 60 + Number(long[2] ?? 0) : Number(short[1])
      if (minutes < 1 || minutes > LONGEST) return null
      figure(part(minutes))
      found = long ?? short
    } else if (much) {
      const written = Number(much[1].replace(',', '.')) * (much[2].startsWith('o') ? OUNCE : 1)
      if (written > MOST_ML) return null
      figure(part(null, tenths(written)))
      found = much
    } else if (end) {
      next()
      return { told, to: here + end[0].length }
    } else {
      found = ofEach(text, here)
      if (found && last) {
        own = part(last.minutes === null ? own.minutes : null, last.ml === null ? own.ml : null)
        each = plus(each, last)
        last = null
      } else if (found) isEach = true
      found ??= unsaid(text, here)
      if (!found) return null
    }
    here += found[0].length
  }
  next()
  return { told, to: text.length }
}

const everySo = /^every (?:(\d{1,2}) ?(?:hours?|hrs?|h)\b(?: ?(?:and )?(\d{1,2}) ?(?:minutes?|mins?|m)\b)?|(\d{1,4}) ?(?:minutes?|mins?|m)\b)$/
const TIME = String.raw`(\d{1,2})(?:[:.](\d{2}))? ?(am|pm)?`
const aTime = new RegExp(`^${TIME}$`)
const aNight = new RegExp(`^(once|none) ${TIME} ?(?:to|-|–) ?${TIME}$`)
const trimSpaces = (text) => text.replace(/^ +| +$/g, '')

/** Null if any of it can't be understood: then it is an ordinary note. @param {string} line @returns {PumpPlan|null} */
export function readPumpPlan(line) {
  const text = trimSpaces(plainly(line)).replace(/\.$/, '')
  if (text === 'off') return planOf()
  const parts = text.split(',').map(trimSpaces)
  const so = everySo.exec(parts[0])
  if (so) {
    const every = so[3] ? Number(so[3]) : Number(so[1]) * 60 + Number(so[2] ?? 0)
    if (every < 30 || every > 24 * 60 || parts.length > 2) return null
    if (parts.length === 1) return planOf({ every })
    const found = aNight.exec(parts[1])
    const [from, to] = found ? [dayMinute(found.slice(2, 5)), dayMinute(found.slice(5, 8))] : [null, null]
    return from === null || to === null || from === to ? null : planOf({ every, night: { from, to, once: found[1] === 'once' } })
  }
  const times = parts.map((it) => { const found = aTime.exec(it); return found && dayMinute(found.slice(1)) })
  return times.includes(null) ? null : planOf({ times: sortedTimes(times) })
}
/** Each once, in order. @param {number[]} times */
export const sortedTimes = (times) => [...new Set(times)].sort((a, b) => a - b)

/** "9", "30" and "pm". Without am or pm it is on the 24-hour clock, and then it needs its minutes. */
function dayMinute([hour, minute, half]) {
  const h = Number(hour)
  const m = Number(minute ?? 0)
  if (m > 59) return null
  if (!half) return minute === undefined || h > 23 ? null : h * 60 + m
  return h < 1 || h > 12 ? null : ((h % 12) + (half === 'pm' ? 12 : 0)) * 60 + m
}

// ---- What the buttons of the sheet and the editor change. None of it has to be filled in, and any of it can be taken away again. ----

/** What the pump was on. Null: nobody said. @param {Pumped} it @returns {PumpedWith|null} */
export const withOf = ({ left, right, both }) => (both || (left && right) ? 'BOTH' : left ? 'LEFT' : right ? 'RIGHT' : null)
/** Each side has its own amount or length. @param {Pumped} it */
export const isApart = (it) => withOf(it) === 'BOTH' && Boolean(it.left || it.right)

/** Another side, with the same length and amount. @param {Pumped} it @param {PumpedWith|null} to @returns {Pumped} */
export function pumpedOn(it, to) {
  if (to === withOf(it)) return it
  const whole = part(minutesOf(it), mlOf(it))
  return pumpedOf({ more: it.more, ...(to === null ? { all: orNull(whole) } : { [to.toLowerCase()]: whole }) })
}

const without = (it, name) => (it ? orNull({ ...it, [name]: null }) : null)

/** The length of all of it. @param {Pumped} it @param {number|null} minutes @returns {Pumped} */
export function lasting(it, minutes) {
  const on = withOf(it)
  if (on === null) return { ...it, all: orNull({ ...(it.all ?? part()), minutes }) }
  const all = without(it.all, 'minutes')
  if (on !== 'BOTH') return { ...it, [on.toLowerCase()]: { ...it[on.toLowerCase()], minutes }, all }
  const [left, right] = [without(it.left, 'minutes'), without(it.right, 'minutes')]
  // With nothing told apart by side any more, an amount in all is simply that of both.
  const amount = it.both?.ml ?? (left === null && right === null ? it.all?.ml ?? null : null)
  return { ...it, both: part(minutes, amount), left, right, all: all && all.ml !== amount ? all : null }
}

/** The amount of all of it. @param {Pumped} it @param {number|null} amount @returns {Pumped} */
export function giving(it, amount) {
  const on = withOf(it)
  if (on === null) return { ...it, all: orNull({ ...(it.all ?? part()), ml: amount }) }
  const all = without(it.all, 'ml')
  if (on !== 'BOTH') return { ...it, [on.toLowerCase()]: { ...it[on.toLowerCase()], ml: amount }, all }
  const [left, right] = [without(it.left, 'ml'), without(it.right, 'ml')]
  // Sides that took one after the other keep their minutes, and the amount is that of both together.
  if (!it.both && left && right) return { ...it, left, right, all: orNull({ ...(it.all ?? part()), ml: amount }) }
  return { ...it, both: { ...(it.both ?? part()), ml: amount }, left, right, all }
}

/** The amount of one side, of both that were pumped. An amount of all goes: it would no longer be right. @param {Pumped} it @param {'left'|'right'} side @param {number|null} amount @returns {Pumped} */
export function givingSide(it, side, amount) {
  const next = { ...it, [side]: orNull({ ...(it[side] ?? part()), ml: amount }), both: it.both && { ...it.both, ml: null }, all: without(it.all, 'ml') }
  return !next.both && (!next.left || !next.right) ? { ...next, both: part() } : next
}

export const saying = (/** @type {Pumped} */ it, /** @type {string} */ words) => ({ ...it, more: words.trim() || null })

// ---- The timer ----

/** A side corrected this soon was a slip of the thumb. */
const MISTAKE = 15_000
/** Left running for this long it was forgotten, and says nothing about how long it took. */
export const FORGOTTEN_PUMP = 2 * HOUR

/** She is pumping now. It is only on the phone that began it (ui/prefs.js), so it goes on with the app closed or the phone restarted. In the log there is nothing until it is saved:
 * a note can't run, and an older version of the app would show one that never ends. @param {PumpedWith|null} on @param {number} from @returns {PumpTimer} */
export const startedPump = (on, from) => [{ with: on, from }]
export const timerOn = (/** @type {PumpTimer} */ timer) => timer.at(-1).with

/** The other side, or both, from now on. What was tapped by mistake moments ago leaves nothing behind. @param {PumpTimer} timer @param {PumpedWith|null} to @param {number} now @returns {PumpTimer} */
export function switched(timer, to, now) {
  const last = timer.at(-1)
  const isSlip = now - last.from < MISTAKE
  const kept = isSlip ? timer.slice(0, -1) : timer
  return kept.length && kept.at(-1).with === to ? kept : [...kept, { with: to, from: isSlip ? last.from : now }]
}

/** What it comes to if it stops now, in whole minutes. No length if that is under half a minute, or if the timer was forgotten: only the sides. @param {PumpTimer} timer @param {number} now @returns {Pumped} */
export function counted(timer, now) {
  const ends = [...timer.slice(1).map((it) => it.from), now]
  const those = (on) => {
    const lengths = timer.flatMap((it, i) => (it.with === on ? [Math.max(ends[i] - it.from, 0)] : []))
    if (!lengths.length) return null
    const minutes = Math.floor((lengths.reduce((a, b) => a + b) + MINUTE / 2) / MINUTE)
    return part(minutes > 0 && now - timer[0].from <= FORGOTTEN_PUMP ? minutes : null)
  }
  return pumpedOf({ left: those('LEFT'), right: those('RIGHT'), both: those('BOTH'), all: orNull(those(null)) })
}

/** The minutes that were counted, and the amounts and words of what was [said]: "Finished pumping, eighty ml". @param {Pumped} timed @param {Pumped} said @returns {Pumped} */
export function joined(timed, said) {
  if (withOf(said) === null) return saying(giving(timed, mlOf(said)), said.more ?? '')
  const both = (a, b) => (a && b ? plus(a, b) : a ?? b)
  return pumpedOf({ left: both(timed.left, said.left), right: both(timed.right, said.right), both: both(timed.both, said.both), all: both(timed.all, said.all), more: said.more })
}

export const timerText = (/** @type {PumpTimer} */ timer) => timer.map((it) => `${it.with ?? ''}:${it.from}`).join(';')
/** Null for anything that isn't one. @param {string|null} text @returns {PumpTimer|null} */
export function timerFrom(text) {
  const parts = (text ?? '').split(';').map((it) => /^(LEFT|RIGHT|BOTH|):(\d{1,15})$/.exec(it))
  return parts.includes(null) ? null : parts.map(([, on, from]) => ({ with: /** @type {PumpedWith|null} */ (on || null), from: Number(from) }))
}
