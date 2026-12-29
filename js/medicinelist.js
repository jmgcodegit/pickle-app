/**
 * A list of medicines as simple text, such as somebody typed off the paper one. It is only read: each is then shown to be held against its box, and nothing of it is saved before that. What
 * can't be read is kept word for word and shown, never guessed. docs/plans/PRIVATE_AND_MEDICINES.md has the format in full. As in the Android app (domain/MedicineList.kt), by the same cases.
 *
 * @typedef {{ name: string, strength: string, amount: string, note: string, why: string, toldBy: string, times: Object<number, string>, days: number[], each: number|null, every: number|null,
 *   needed: boolean, gap: number|null, most: number|null, startDay: string|null, after: string|null, lasts: number|null, lastDay: string|null, usedUp: boolean, count: number|null,
 *   takes: number|null, apart: Object<string, number>, look: import('./medicinelooks.js').Look|null, notRead: string[] }} Pasted  One of them, as far as it was understood. Minutes for the hours. notRead: whole lines, word for word.
 */
import { addDays, dateOf } from './format.js'
import { LONGEST_COURSE, LONGEST_GAP, MOST_DAYS_BETWEEN, MOST_TIMES, isDate } from './medicines.js'
import { lookNamed } from './medicinelooks.js'

export const PASTE_EXAMPLE = `Examplin, 250 mg capsules
Take: 1 capsule
When: first thing 7 am, 2 pm, evening 9 pm
Ends: after 7 days
Label: with food; whole with water
Box: 21, 1 each time
Picture: blue shield

Testamol, 500 mg tablets
Take: 2 tablets
When: when needed, at least 6 hours apart, at most 3 times in 24 hours
Apart: 2 hours from Examplin

Madeupine
When: 9 am, every 2 days
Starts: after Examplin
Ends: when used up
Box: 10, 1 each time`

const BULLET = /^(?:[-*•–]|\d{1,2}[.)])\s+/
const KEY = /^(name|take|how much|dose|when|starts?|from|ends?|until|box|label|note|apart|keep apart|for|why|told by|picture)\s*:\s*(.*)$/i
export const NOTHING = {
  name: '', strength: '', amount: '', note: '', why: '', toldBy: '', times: {}, days: [], each: null, every: null, needed: false, gap: null, most: null, startDay: null, after: null, lasts: null, lastDay: null,
  usedUp: false, count: null, takes: null, apart: {}, look: null, notRead: [],
}
const upper = (words) => words.replace(/^./, (it) => it.toUpperCase())
const partsOf = (words, by) => words.split(by).map((it) => it.trim()).filter(Boolean)
const within = (value, most) => (value >= 1 && value <= most ? value : null)

/** @returns {Pasted[]} */
export function readMedicineList(/** @type {string} */ text, /** @type {number} */ now) {
  const blocks = text.replaceAll('\r', '').replaceAll('\u00A0', ' ').split(/\n[ \t]*\n+/).map((block) => partsOf(block, '\n').map((it) => it.replace(BULLET, '').trim()).filter(Boolean))
  return blocks.filter((it) => it.length).map((lines) => readOne(lines, dateOf(now)))
}

function readOne(lines, today) {
  const named = KEY.exec(lines[0])
  const title = named?.[1].toLowerCase() === 'name' ? named[2] : lines[0]
  const comma = title.indexOf(',')
  let one = { ...NOTHING, name: (comma < 0 ? title : title.slice(0, comma)).trim(), strength: comma < 0 ? '' : title.slice(comma + 1).trim() }
  for (const line of lines.slice(1)) {
    const found = KEY.exec(line)
    const words = found?.[2].trim() ?? ''
    if (found && !words) continue
    // The second line may be what it is, if the first was only the name.
    const read = found ? KEYS[found[1].toLowerCase()](one, words, today) : !one.strength && line === lines[1] ? { strength: line } : null
    one = read ? { ...one, ...read } : { ...one, notRead: [...one.notRead, line] }
  }
  return one
}

const amount = (_, words) => ({ amount: words })
const label = ({ note }, words) => ({ note: [...partsOf(note, '\n'), ...partsOf(words, ';').map(upper)].join('\n') })
const why = (_, words) => ({ why: words })
/** Each gives what it read, or null if it can't. */
const KEYS = {
  name: () => null, take: amount, 'how much': amount, dose: amount, label, note: label, for: why, why, 'told by': (_, words) => ({ toldBy: words }),
  when: whenever, start: starting, starts: starting, from: starting, end: ending, ends: ending, until: ending, box: inTheBox, apart: keptApart, 'keep apart': keptApart,
  picture: (_, words) => { const look = lookNamed(words); return look && { look } },
}

const CLOCK = /^(?:([a-z][a-z -]*?)[ :]+)?(?:at )?(\d{1,2})(?:[:.](\d{2}))? ?(am|pm|a\.m\.|p\.m\.)?$/
const EVERY_HOURS = /^every (\d{1,3})(?:[:.](\d{1,2}))? ?(?:hours?|hrs?|h)$/
const EVERY_DAYS = /^every (\d{1,2}|other|second|third) days?$/
const HOURS_APART = /^(?:at least )?(\d{1,3})(?::(\d{2}))? ?(?:hours?|hrs?|h) apart$/
const MOST = /^at most (once|twice|\d{1,2})(?: times)?(?: (?:in|every) (?:24 hours|a day)| a day| per day)?$/
const DAY_NAME = /^(mon|tues?|wed(nes)?|thu(rs)?|fri|sat(ur)?|sun)(day)?s?$/
const WEEKDAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']
const NEEDED = ['when needed', 'only when needed', 'as needed', 'if needed']

const minutes = (hours, more) => (Number(more ?? 0) < 60 ? within(Number(hours) * 60 + Number(more ?? 0), LONGEST_GAP) : null)

/** "8" alone could be morning or evening, so it has to say. "14:00" and "08:00" do. */
function minuteOfDay([, , h, m, half]) {
  const [hour, minute] = [Number(h), Number(m ?? 0)]
  if (minute > 59) return null
  if (!half) return m && hour < 24 && h.length === 2 ? hour * 60 + minute : null
  return hour >= 1 && hour <= 12 ? ((hour % 12) + (half.startsWith('p') ? 12 : 0)) * 60 + minute : null
}

/** Null if any of it can't be read: half a rhythm would look like a whole one. */
function whenever(before, words) {
  const one = { times: { ...before.times }, days: [...before.days], each: before.each, every: before.every, needed: before.needed, gap: before.gap, most: before.most }
  for (const part of partsOf(words.replace(/ and | & /g, ', '), /[,;]/).map((it) => it.toLowerCase())) {
    if (part === 'every day' || part === 'daily') continue
    let found
    if (NEEDED.includes(part)) one.needed = true
    else if (DAY_NAME.test(part)) one.days = [...new Set([...one.days, WEEKDAYS.indexOf(part.slice(0, 3)) + 1])]
    else if ((found = EVERY_HOURS.exec(part))) { if ((one.every = minutes(found[1], found[2])) === null) return null }
    else if ((found = EVERY_DAYS.exec(part))) { if ((one.each = { other: 2, second: 2, third: 3 }[found[1]] ?? within(Number(found[1]), MOST_DAYS_BETWEEN)) === null) return null }
    else if ((found = HOURS_APART.exec(part))) { if ((one.gap = minutes(found[1], found[2])) === null) return null }
    else if ((found = MOST.exec(part))) { if ((one.most = { once: 1, twice: 2 }[found[1]] ?? within(Number(found[1]), MOST_TIMES)) === null) return null }
    else if ((found = CLOCK.exec(part))) {
      const minute = minuteOfDay(found)
      if (minute === null) return null
      one.times[minute] = upper((found[1] ?? '').trim().replace(/ at$/, ''))
    } else return null
  }
  const isTimed = Object.keys(one.times).length > 0
  const isNeeded = one.needed || one.gap !== null || one.most !== null
  // "8 am, every 6 hours" says two things, and certain days alone don't say when.
  if ([isTimed, one.every !== null, isNeeded].filter(Boolean).length !== 1 || ((one.days.length || one.each !== null) && !isTimed) || (one.days.length && one.each !== null)) return null
  return { ...one, needed: isNeeded }
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const DAY_MONTH = /^(?:mon|tue|wed|thu|fri|sat|sun)?[a-z]*,? ?(\d{1,2})(?:st|nd|rd|th)? ([a-z]{3,9})(?: (\d{4}))?$/

/** Without a year it is the next such day. Null if there is none. */
function dayFrom(words, today) {
  if (isDate(words)) return words
  if (words === 'today' || words === 'now') return today
  if (words === 'tomorrow') return addDays(today, 1)
  const found = DAY_MONTH.exec(words)
  const month = found ? MONTHS.findIndex((it) => found[2].startsWith(it)) : -1
  if (month < 0) return null
  const on = (year) => { const day = `${year}-${String(month + 1).padStart(2, '0')}-${found[1].padStart(2, '0')}`; return isDate(day) ? day : null }
  if (found[3]) return on(found[3])
  const year = Number(today.slice(0, 4))
  return [on(year), on(year + 1)].find((it) => it && it >= today) ?? null
}

function starting(_, words, today) {
  if (/^after /i.test(words)) return { after: words.slice(6).trim() }
  const day = dayFrom(words.toLowerCase(), today)
  return day && { startDay: words.toLowerCase() === 'now' ? null : day }
}

function ending(_, words, today) {
  const low = words.toLowerCase()
  if (/^(when|once|until) .*(used up|empty|finished|gone)$/.test(low)) return { usedUp: true }
  const days = /^(?:after |for )?(\d{1,3}) days?$/.exec(low)
  if (days) return within(Number(days[1]), LONGEST_COURSE) && { lasts: Number(days[1]) }
  const lastDay = dayFrom(low.replace(/^on /, ''), today)
  return lastDay && { lastDay }
}

function inTheBox(_, words) {
  const found = /^(\d{1,4}(?:\.\d+)?)(?: [a-z]+)?(?:[,;] ?(\d{1,3}(?:\.\d+)?|half)(?: [a-z]+)? (?:each time|at a time))?$/.exec(words.toLowerCase())
  return found && { count: Number(found[1]), takes: found[2] === 'half' ? 0.5 : found[2] ? Number(found[2]) : null }
}

function keptApart({ apart }, words) {
  const all = partsOf(words, ';').map((it) => /^(\d{1,3})(?::(\d{2}))? ?(?:hours?|hrs?|h) (?:apart )?from (.+)$/i.exec(it)).map((it) => it && [it[3].trim(), minutes(it[1], it[2])])
  return all.every((it) => it && it[1] !== null) ? { apart: { ...apart, ...Object.fromEntries(all) } } : null
}
