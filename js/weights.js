/**
 * What the baby weighed, from the notes, and how it went. Nothing of it is stored anywhere else: a weight, and the birth weight too, is an ordinary note, so it syncs, is
 * backed up and can be read by every version of the app. No centiles: those are for the red book. Exactly as in the Android app (domain/Weighing.kt, WeightChange.kt), whose
 * own examples are in test/targets-cases.json. The steps and words are in js/targetwords.js. Pure, like domain.js.
 *
 * @typedef {import('./format.js').Entry} Entry
 * @typedef {{ entry: Entry, day: string, grams: number, shown: string, atBirth: boolean, sure: boolean }} Weighing `day` is the day of birth for the weight at birth, whenever that was
 *   written down. `shown` is much as it was written: "7 lb 8 oz". `sure`: plainly the baby's, exact, and of the day of the note. Only then is there a card about it.
 * @typedef {{ birth: Weighing|null, later: Weighing[] }} Weights The weight at birth, if known, and one for each day after that on which there was one: the last. In order.
 */
import { DAY, HOUR, dateOf, dayName, dayWindow, daysBetween, isAhead } from './domain.js'
import { weightsIn } from './meaning.js'
import { number } from './stats.js'
import { targetText, usualPerKilo, weightGain, weightLosses, weightRegain, weightStillFalling } from './targetwords.js'

const byStart = (a, b) => a.start - b.start || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)

export const latestOf = (/** @type {Weights} */ { birth, later }) => later.at(-1) ?? birth
export const allOf = (/** @type {Weights} */ { birth, later }) => (birth ? [birth, ...later] : later)
/** Those known by the end of a day. @param {Weights} weights @param {string} day @returns {Weights} */
export const untilDay = ({ birth, later }, day) => ({ birth, later: later.filter((it) => it.day <= day) })
/** The weight to go by: the latest, but the weight at birth until that is regained, or a baby who lost a lot would get a lower range just then. @param {Weights} weights */
export const toGoBy = ({ birth, later }) => { const last = later.at(-1) ?? null; return last && birth ? (birth.grams > last.grams ? birth : last) : last ?? birth }

/** The note for a weight as it was typed in one of the app's own fields. @param {string} shown @param {boolean} atBirth */
export const weightNote = (shown, atBirth) => `Weight: ${shown}${atBirth ? ', birth weight' : ''}`
/** Written by weightNote, and so for the app to change when someone corrects the weight at birth. @param {Weighing} it */
export const isOwnNote = ({ entry, shown, atBirth }) => entry.note?.trim() === weightNote(shown, atBirth)

/**
 * The weight at birth is the one typed in for it, the newest if there are more, or else the first that a note calls that, or else one from the day of birth.
 * Weights from before the birth are guesses from a scan. @param {Entry[]} entries all there are @param {string|null} born @param {number} now @returns {Weights}
 */
export function weights(entries, born, now) {
  const births = []
  const later = []
  for (const entry of entries.filter((e) => e.kind === 'NOTE' && !isAhead(e, now)).sort(byStart)) {
    const [weight, atBirth] = weightsIn(entry)
    const day = dateOf(entry.start)
    const weighing = (it, on, first) => ({ entry, day: on, grams: Math.round(it.value * 1000), shown: it.shown, atBirth: first, sure: it.sure })
    if (atBirth) births.push(weighing(atBirth, born ?? day, true))
    if (weight && (!born || day >= born)) later.push(weighing(weight, day, false))
  }
  const own = births.filter(isOwnNote).reduce((best, it) => (!best || it.entry.updatedAt > best.entry.updatedAt || (it.entry.updatedAt === best.entry.updatedAt && it.entry.id > best.entry.id) ? it : best), null)
  const said = own ?? births[0] ?? null
  // Notes that don't agree, or that never call it the weight at birth, are good enough to go by, but not to ring anyone about.
  const agreed = !said || own !== null || births.every((it) => it.grams === said.grams)
  const first = said ? null : later.find((it) => it.day === born)
  let birth = said ? { ...said, sure: said.sure && agreed } : first ? { ...first, atBirth: true, sure: false } : null
  // Without a birth date a weight at birth is only dated by when it was written, so it mustn't come after another.
  if (birth && !born && later.length && later[0].day < birth.day) birth = { ...birth, day: later[0].day }
  const days = new Map(later.filter((it) => it.day !== birth?.day).map((it) => [it.day, it]))
  return { birth, later: [...days.values()].sort((a, b) => (a.day < b.day ? -1 : 1)) }
}

/** "3.42 kg", always with two decimals. @param {number} grams */
export const kilograms = (grams) => { const tens = Math.floor((grams + 5) / 10); return `${Math.floor(tens / 100)}.${String(tens % 100).padStart(2, '0')} kg` }
/** "3.42 kg", "7 lb 8 oz (3.40 kg)". @param {Weighing} it */
export const weighingInWords = ({ shown, grams }) => (/(oz|lb)$/.test(shown) ? `${shown} (${kilograms(grams)})` : shown)

// ---- Typing one in ----

/** Why a typed weight can't be right, or null for `shown`. Nothing typed yet is no problem. @typedef {{ shown: string|null, problem: string|null }} Typed */
const typed = (shown) => ({ shown, problem: null })
const wrong = (problem) => ({ shown: null, problem })

/** "3.42", "3,42" or, for those who read it off the scales, "3420". @param {string} text @returns {Typed} */
export function kilosTyped(text) {
  const it = text.trim()
  if (!it) return typed(null)
  if (!/^\d{1,5}(?:[.,]\d{1,3})?$/.test(it)) return wrong('Only a number, such as 3.42')
  const value = Number(it.replace(',', '.'))
  const inGrams = value >= 400 && /^\d+$/.test(it)
  const kilos = inGrams ? value / 1000 : value
  return kilos >= 0.4 && kilos <= 15 ? typed(inGrams ? `${it} g` : `${it.replace(',', '.')} kg`) : wrong('That can’t be a baby’s weight in kg')
}

/** @param {string} pounds @param {string} ounces @returns {Typed} */
export function poundsTyped(pounds, ounces) {
  const [lb, oz] = [pounds.trim(), ounces.trim()]
  if (!lb && !oz) return typed(null)
  if (!/^\d{1,9}$/.test(lb) || (oz && !/^\d{1,9}$/.test(oz))) return wrong('Only whole numbers, such as 7 and 8')
  if (Number(lb) < 1 || Number(lb) > 30) return wrong('That can’t be a baby’s weight in pounds')
  if (Number(oz) > 15) return wrong('Ounces go up to 15')
  return typed(`${Number(lb)} lb ${Number(oz)} oz`)
}

/**
 * When to date the note for the weight at birth: the day of birth, but never before the log begins. An older version of the app would take the days in between for days
 * without a feed, and all averages would be too low. What day it is about is plain from its words. @param {Entry[]} entries @param {string|null} born @param {number} now
 */
export function birthNoteAt(entries, born, now) {
  const begins = Math.min(...entries.map((e) => e.start))
  if (!entries.length || begins > now) return now
  if (!born) return begins
  const birth = dayWindow(born).from
  return begins >= birth ? begins : Math.min(birth + 12 * HOUR, now)
}

// ---- How it went ----

/** The last day of life on which a loss goes by its size. */
const LOSS_UNTIL = 27
/** Scales differ, so a drop smaller than this says nothing. */
const REAL_DROP = 30

/** How much [now] is under [birth] in per cent, to one decimal. Null if it isn't. @param {Weighing} birth @param {Weighing} now */
export const lostPercent = (birth, now) => (now.grams >= birth.grams ? null : Math.round(((birth.grams - now.grams) * 1000) / birth.grams) / 10)
function lossOf(birth, now, day) {
  const lost = lostPercent(birth, now)
  return lost === null || day < 0 || day > LOSS_UNTIL ? null : weightLosses.find((it) => lost >= it.fromPercent && lost < it.toPercent) ?? null
}
const holds = (it, day) => day >= it.fromDays && day <= it.toDays

/** "140 g", "1.42 kg". */
const weightOf = (grams) => (grams < 1000 ? `${grams} g` : kilograms(grams))
/** "140 g (4.1%) below birth weight". @param {Weighing} birth @param {Weighing} now */
export function againstBirth(birth, now) {
  const grams = now.grams - birth.grams
  if (grams === 0) return 'Back at birth weight'
  return `${weightOf(Math.abs(grams))} (${number(Math.round(((Math.abs(grams) * 100) / birth.grams) * 10) / 10)}%) ${grams < 0 ? 'below' : 'above'} birth weight`
}

/**
 * The `change` in plain numbers, and `about` it what NICE and the NHS say at this age. `level` is the highest of those. Null without a second weight.
 * @param {Weights} weights @param {string|null} born @param {string} today @returns {{ change: string[], about: string[], level: number }|null}
 */
export function weightWords(weights, born, today) {
  const { birth } = weights
  const now = weights.later.at(-1)
  const before = allOf(weights).at(-2)
  if (!now || !before) return null
  const change = birth ? [againstBirth(birth, now)] : []
  const days = daysBetween(before.day, now.day)
  // What came since the birth is said already.
  if (days > 0 && (before !== birth || now.grams >= birth.grams)) {
    const grams = now.grams - before.grams
    // As in Kotlin a half is rounded up, also below zero.
    change.push(grams === 0 ? `The same as on ${dayName(before.day)}` : `${weightOf(Math.abs(grams))} ${grams > 0 ? 'more' : 'less'} since ${before.atBirth ? 'birth' : dayName(before.day)}, ${Math.abs(Math.round(grams / days))} g a day`)
  }
  if (!born) return { change, about: [targetText.noCentiles], level: 0 }
  const day = daysBetween(born, now.day)
  const old = allOf(weights).findLast((it) => daysBetween(it.day, now.day) >= weightGain.minDays && daysBetween(born, it.day) >= weightGain.fromDays)
  const isBelow = birth !== null && now.grams < birth.grams
  const loss = birth && lossOf(birth, now, day)
  const regain = isBelow && weightRegain.find((it) => holds(it, day))
  const isFalling = !before.atBirth && holds(weightStillFalling, day) && before.grams - now.grams >= REAL_DROP
  // The highest level alone, or the calm words about the first days would stand beside those for ringing.
  const advice = [loss && { level: loss.level, text: `${loss.title}. ${loss.text}` }, regain, isFalling && weightStillFalling].filter(Boolean).reduce((best, it) => (best && best.level >= it.level ? best : it), null)
  const lastly = weightRegain.at(-1).fromDays
  return {
    change, level: advice?.level ?? 0, about: [
      advice?.text,
      // An older one says nothing about now.
      isBelow && day < lastly && daysBetween(born, today) >= lastly && 'Not back to birth weight then. A newer weight would show if that has changed.',
      !isBelow && holds(weightGain, day) && `${weightGain.words}.`,
      !isBelow && old && day <= weightGain.toDays && (now.grams - old.grams) / daysBetween(old.day, now.day) < weightGain.slowBelow && weightGain.slow,
      targetText.noCentiles,
    ].filter(Boolean),
  }
}

// ---- Worth a call ----

/** Without a newer weight there is a card for this long. After that it was either acted on or is out of date. */
const WEIGHT_CARD_FOR = 3 * DAY

/**
 * The step for "Worth a call", as one of its rules: a loss of 8, 10 or 12 % of the weight at birth, or not being back at it by three weeks. Only if both weights are plainly
 * the baby's, see `sure`. @param {Weights} weights @param {string|null} born @param {number} now @returns {import('./call.js').Held|null}
 */
export function weightCall({ birth, later }, born, now) {
  const last = later.at(-1)
  if (!birth?.sure || !born || !last?.sure || last.entry.start <= now - WEIGHT_CARD_FOR) return null
  const lost = lostPercent(birth, last)
  if (lost === null) return null
  const day = daysBetween(born, last.day)
  const held = (id, title, { level, text, source }) => ({
    rule: {
      id, about: 'weight', fromDays: 0, toDays: usualPerKilo.at(-1).toDays, test: 'noted', limit: Math.trunc(lost), level, needsFeedsLogged24h: null, milk: 'any', needsNappyLoggedHours: null,
      needsFeedLoggedHours: null, ring: 'midwife', title, text, source,
    },
    // A weight that is written down or changed later is another matter.
    number: Math.trunc(lost), from: Math.min(Math.max(last.entry.start, last.entry.updatedAt), now), question: false, noted: { entry: last.entry.id, shows: `Weight ${number(lost)}% below birth weight` },
  })
  const step = lossOf(birth, last, day)
  const loss = step?.level > 0 ? held(`weight-loss-${step.fromPercent}`, step.title, step) : null
  const back = weightRegain.at(-1)
  const regain = holds(back, day) ? held('weight-not-regained', 'Not back to birth weight', back) : null
  return regain && (!loss || regain.rule.level > loss.rule.level) ? regain : loss
}
