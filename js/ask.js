/** The text for "Ask an AI", word for word as the Android app writes it (domain/AskText.kt), whose own examples are in test/ask-cases.json. Pure, like domain.js. */
import {
  HOUR, MINUTE, SIDES, addDays, age, clock, dateOf, dayAndTime, dayName, dayWindow, daysBetween, duration, elapsed, feedingTime, isRunning, label, ml, nappyName, summarise,
} from './domain.js'
import { noteWords, withWords } from './counting.js'
import { isPumping } from './pumping.js'
import { sittings } from './sittings.js'
import { finerPoints, firstAverages, moreAverages, records } from './stats.js'

export const ASK_DAYS = [3, 7, 14, 30]
export const QUESTIONS = ['How is feeding going?', 'What has changed in the last few days?', 'What should I ask the midwife?']
export const LONGEST_ASK = 30_000

const USUAL_QUESTION = 'What stands out in this log, and what should I ask our midwife?'
const PLEASE = 'Please answer in plain English for a tired parent in the UK. Use only this log and well-known guidance, such as the NHS\'s. ' +
  'Some things may not have been logged, so don\'t take gaps as facts. Say what you\'re unsure of and what else you\'d need to know. ' +
  'Don\'t diagnose. If anything here needs a midwife, NHS 111 or 999, say so first.'
const PARTS = 'A feed in parts, with breaks of up to 30 minutes, counts as one feed'
const THE_BABY = 'the baby'
const NOTHING = 'Nothing logged'
const KINDS = ['BREAST', 'BOTTLE', 'SLEEP', 'NAPPY', 'NOTE']
const lower = (it) => label(it).toLowerCase()

/** On one line, so that nothing in a note looks like a part of the text itself. */
const words = (text) => text.split(/[ \t\r\n\u00A0]/).filter(Boolean).join(' ')

/** Never through the middle of an emoji. */
function cut(text, most) {
  if (text.length <= most) return text
  const high = /[\uD800-\uDBFF]/.test(text[most - 1])
  return `${text.slice(0, high ? most - 1 : most).replace(/ +$/, '')}…`
}

/** What gives away a baby of this name: all of it, and each word of it, longest first. Not "baby", which isn't anyone's, and nothing of a single letter. */
const namesIn = (name) => [...new Set([name, ...name.split(/[ -]/)].filter((it) => it.length > 1 && !['baby', THE_BABY, 'the'].includes(it.toLowerCase())))].sort((a, b) => b.length - a.length)

const isWord = (letter) => letter !== undefined && /[\p{L}\p{Nd}]/u.test(letter)

function without(text, names) {
  if (!names.length) return text
  let out = ''
  let at = 0
  while (at < text.length) {
    const starts = at === 0 || !isWord(text[at - 1])
    const found = starts ? names.find((it) => text.slice(at, at + it.length).toLowerCase() === it.toLowerCase() && !isWord(text[at + it.length])) : undefined
    if (!found) { out += text[at++]; continue }
    // "Baby Ada" stays "baby", and "Ada Rose" of an Ada Rose Smith is one baby, not two.
    const said = out.replace(/[ -]+$/, '')
    if (said.toLowerCase().endsWith('baby') && !isWord(said[said.length - 5])) out = said
    else out += THE_BABY
    at += found.length
  }
  return out
}

/** "Breastfeed 20m (left 8m, right 12m)", "Bottle 30 ml, expressed milk", "Wet and dirty nappy, yellow". */
function inWords(e, now) {
  switch (e.kind) {
    case 'BREAST': {
      const all = feedingTime(e, now)
      if (isRunning(e)) return `Breastfeed, still going, ${duration(all)} so far`
      const left = feedingTime(e, now, 'LEFT')
      // So that the sides add up to the whole.
      const right = (Math.floor(all / MINUTE) - Math.floor(left / MINUTE)) * MINUTE
      const sides = [left > 0 && `left ${duration(left)}`, feedingTime(e, now, 'RIGHT') > 0 && `right ${duration(right)}`].filter(Boolean)
      return `Breastfeed ${duration(all)}${sides.length ? ` (${sides.join(', ')})` : ''}`
    }
    case 'BOTTLE': return [e.amountMl != null ? `Bottle ${ml(e.amountMl)}` : 'Bottle', e.milk && lower(e.milk)].filter(Boolean).join(', ')
    case 'SLEEP': return isRunning(e) ? `Sleep, still going, ${duration(elapsed(e, now))} so far` : `Sleep ${duration(elapsed(e, now))}`
    case 'NAPPY': return [e.wet && e.dirty ? 'Wet and dirty nappy' : `${nappyName(e)} nappy`, e.stool && lower(e.stool)].filter(Boolean).join(', ')
    default: return 'Note'
  }
}

const isEmpty = (s) => s.feeds + s.breastParts + s.bottleParts + s.nappies + s.notes.length + s.sleeps === 0 && s.sleepMillis === 0

const oneLine = (s, gap, sleep) => isEmpty(s) ? NOTHING.toLowerCase() : [
  s.feeds === 1 ? '1 feed' : `${s.feeds} feeds`, gap !== null && `${duration(gap)} apart on average`, s.breastParts > 0 && `breast ${duration(s.breastMillis)}`, s.bottleMl > 0 && `bottles ${ml(s.bottleMl)}`,
  s.bottlesWithoutAmount > 0 && `${s.bottlesWithoutAmount} ${s.bottlesWithoutAmount === 1 ? 'bottle' : 'bottles'} with no amount`, `${s.wet} wet`, `${s.dirty} dirty`, sleep && `sleep ${duration(s.sleepMillis)}`,
].filter(Boolean).join(', ')

/** Leaves out as few of the oldest lines as make a part [over] characters shorter, or else all. Gives back how many characters went. */
function shorten(part, over) {
  if (over <= 0 || !part.lines.length) return 0
  const before = lengthOf(part)
  part.heading += ' (shortened)'
  let saved = before - lengthOf(part)
  let gone = 0
  while (saved < over && gone < part.lines.length) saved += part.lines[gone++].length + 1
  part.lines = part.lines.slice(gone)
  return saved
}
const lengthOf = ({ heading, lines }) => heading.length + lines.reduce((sum, it) => sum + it.length + 1, 0)

/**
 * The log as a text for an AI app. Who added what, and what the microphone heard, is never in it.
 * @param {import('./format.js').Entry[]} entries
 * @param {{ now: number, baby: import('./format.js').Baby, sleep: boolean, question?: string, days?: number, notes?: boolean, name?: boolean }} about
 */
export function askText(entries, { now, baby, sleep, question = '', days = 7, notes = true, name = false }) {
  const called = words(baby.name ?? '')
  const hidden = name ? [] : namesIn(called)
  const say = (text, most) => cut(without(words(text), hidden), most)
  const log = records(entries, now)
  const span = `DAYS_${days}`
  const told = entries.filter((e) => e.start <= now && !isPumping(e) && (sleep || e.kind !== 'SLEEP'))
    .map((e) => notes && noteWords(e)?.trim() ? e : e.kind === 'NOTE' ? null : withWords(e, null)).filter(Boolean)
    .sort((a, b) => a.start - b.start || KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
  const day = (at) => dayName(dateOf(at))
  const moment = (at) => `${day(at)} ${clock(at)}`

  function numbers(which) {
    const { moments } = log.stretch(which)
    const s = summarise(told, moments, now)
    if (isEmpty(s)) return [NOTHING]
    const a = log.averages(which)
    return [`Feeds: ${s.feeds}`, `Wet nappies: ${s.wet}`, `Dirty nappies: ${s.dirty}`, sleep && `Sleep: ${duration(s.sleepMillis)}`, ...finerPoints(s, sleep, a).map(([it, value]) => `${it}: ${value}`), 'Averages',
      ...firstAverages(a).map((it) => it.value === '–' ? `${it.label}: ${it.basis}` : `${it.label}: ${it.value}, ${it.basis}`), ...moreAverages(a, which, sleep).map(([it, value]) => `${it}: ${value}`)].filter(Boolean)
  }

  const { moments } = log.stretch(span)
  const today = dateOf(now)
  const oldest = dateOf(Math.max(moments.from, log.first ?? now))
  const daily = Array.from({ length: daysBetween(oldest, today) + 1 }, (_, i) => {
    const date = addDays(oldest, i)
    const whole = dayWindow(date)
    const part = { from: Math.max(whole.from, moments.from), to: Math.min(whole.to, now + 1) }
    return `${dayName(date)}${date === today ? ' (so far)' : ''}: ${oneLine(summarise(told, part, now), log.gapsIn(part).average, sleep)}`
  })
  const since = log.averages(span).since
  const top = [
    `I'm a parent, and this is from our baby log. My question: ${say(question, 1_000) || USUAL_QUESTION}`,
    PLEASE,
    `Baby: ${(name && cut(called, 100)) || THE_BABY}, ${age(baby, today)?.toLowerCase() ?? 'age not given'}\nWritten: ${dayAndTime(now)}\n${PARTS}`,
    `LAST 24 HOURS\n${numbers('LAST_DAY').join('\n')}`,
    `LAST ${days} DAYS${since === null ? '' : ` (the log begins ${dayAndTime(since)})`}\n${numbers(span).join('\n')}`,
    `DAY BY DAY (midnight to midnight; the first and last day are part days)\n${daily.join('\n')}`,
  ].join('\n\n')

  const wholes = new Map(sittings(told).filter((it) => it.isInParts).flatMap((it) => it.parts.slice(1).map((e) => [e.id, it.start])))
  const recent = told.filter((e) => e.start > now - 48 * HOUR)
  const older = told.filter((e) => e.start <= now - 48 * HOUR && noteWords(e) != null && e.start >= moments.from)
  const every = { heading: 'EVERY ENTRY, LAST 48 HOURS (oldest first)', lines: recent.map((e) => {
    const words = noteWords(e)
    const note = words != null ? say(words, 3_000) : null
    const same = wholes.has(e.id) ? `, same feed as ${clock(wholes.get(e.id))}` : ''
    return `${moment(e.start)}: ${e.kind === 'NOTE' ? `Note: ${note}` : inWords(e, now) + same + (note !== null ? `. Note: ${note}` : '')}`
  }) }
  if (!every.lines.length) every.lines = [NOTHING]
  const old = { heading: `NOTES, LAST ${days} DAYS`, lines: older.map((e) => `${moment(e.start)}${e.kind === 'NOTE' ? '' : `, ${lower(e.kind)}`}: ${say(noteWords(e), 300)}`) }
  const parts = [every, old].filter((it) => it.lines.length)
  let over = top.length + parts.reduce((sum, it) => sum + lengthOf(it) + 2, 0) - LONGEST_ASK
  for (const part of [old, every]) over -= shorten(part, over)
  return [top, ...parts.map(({ heading, lines }) => [heading, ...lines].join('\n'))].join('\n\n').replaceAll('\u00A0', ' ')
}
