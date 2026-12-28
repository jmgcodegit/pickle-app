/**
 * "Worth a call": when the log shows a long gap or a low number for the baby's age. The log only knows what was tapped, so nothing here says how the
 * baby is, and having nothing to say never means that all is well. The rules are those of the Android app's domain/Call.kt.
 *
 * The thresholds and words are those of web/test/call.json, the one source for both apps, each checked against its page. Change them there, and here to
 * match: the tests compare the two.
 *
 * @typedef {import('./format.js').Entry} Entry
 * @typedef {{ id: string, about: 'wet'|'feed'|'poo'|'weight', fromDays: number, toDays: number, test: 'gapHours'|'countIn24h'|'noted', limit: number, level: 1|2, needsFeedsLogged24h: number|null,
 *   milk: 'any'|'anyBreastMilk'|'onlyFormula'|'anyFormula', needsNappyLoggedHours: number|null, needsFeedLoggedHours?: number|null, ring: 'midwife'|'111'|'999', title: string, text: string, source: string }} Rule
 *   Its days are days of life, both included. gapHours: at least `limit` hours since the last one began, or since the log did if there was none.
 *   countIn24h: fewer than that in the last 24 hours, once the log goes back that far. noted: something that was written down, see weightCall in js/weights.js and paleCall. Level 2 is for now, 1 for today.
 *   needsFeedsLogged24h: only with so many feeds in the last 24 hours, or it is more likely that nobody was logging. needsNappyLoggedHours: not for someone who
 *   has logged for longer than that without a nappy of any kind in them, and needsFeedLoggedHours without a feed. ring: whom to ring first. The midwife is 111 as
 *   long as this phone has no number for one.
 * @typedef {{ fromDays: number, toDays: number, hours: number, title: string, text: string, source: string }} Quiet What to do if nothing at all was logged for so many hours.
 * @typedef {{ rule: Rule, number: number, from: number, question: boolean, noted?: { entry: string, shows: string } }} Held A rule that holds, the hours or how many, and since when: the gap's beginning, or the
 *   first moment with too few. As a `question` it asks whether everything is logged before it says that something is worth a call.
 *   `noted` is the one entry that it is about, if that isn't what is missing: a weight or a pale poo. And what the card says.
 * @typedef {{ held: Held[], all: Held[], quiet: { words: Quiet, since: number, number: number }|null } | { noBirthDate: true }} Call
 *   `held` has the most pressing first, one of each kind, and `all` every rule that holds. With `quiet`, only what had already come up before it can be held.
 * @typedef {{ id: string, at: number, until: number }[]} Memory What this phone has put away, or was told: `id` from `at` on, `until` then.
 */
import { isPumping } from './pumping.js'
import { sittings } from './sittings.js'
import { AHEAD, DAY, FORGOTTEN_FEED, HOUR, MINUTE, addDays, dateOf, dayOfLife, isAhead, isFeed, isRunning, momentOf } from './domain.js'

/** How far back to look for what kind of milk it is. */
const MILK_FROM = 72 * HOUR
/** After a break like this the log begins anew, or the first nappy after a week without any would bring up a week without a poo. */
const LOG_BREAK = 24 * HOUR
/** How far back anything here looks. */
const LOOKS_BACK = 10 * DAY
/** A sleep this long was left running, so it doesn't show that anyone is logging. */
const LEFT_ASLEEP = 12 * HOUR
/** Too few for this long before it is asked about: the next nappy may be under way. */
const ASK_AFTER = 2 * HOUR
const ABOUTS = ['wet', 'feed', 'poo', 'weight']
const TESTS = ['gapHours', 'countIn24h', 'noted']

const isAbout = { wet: (it) => it.kind === 'NAPPY' && it.wet, feed: isFeed, poo: (it) => it.kind === 'NAPPY' && it.dirty, weight: () => false }
/** Feeding now is no gap, but a timer that was forgotten all night mustn't hide one. */
const gapFrom = (it, now) => (isRunning(it) && now - it.start <= FORGOTTEN_FEED ? now : it.start)
/** The latest moment at which this entry shows that someone was logging. */
const lastSign = (it, now) => (it.kind === 'SLEEP' && isRunning(it) ? (now - it.start < LEFT_ASLEEP ? now : it.start)
  : isRunning(it) ? it.segments.at(-1)?.end ?? it.segments.at(-1)?.start ?? it.start : it.end ?? it.start)

/** One forgotten nappy is enough for these, so they ask before they say that something is worth a call. */
const asksFirst = (rule) => rule.test === 'countIn24h' && rule.level === 1

/**
 * Null if there is nothing to say, which is not the same as nothing being wrong. [memory] tells which counts someone was sure of; what is put away is still here, see `shown`.
 * `certain` are those of weightCall and paleCall, which stand however little is logged.
 * @param {Rule[]} rules @param {Quiet[]} quiets @param {Entry[]} entries @param {string|null} born @param {Memory} memory @param {number} now @param {Held[]} [certain] @returns {Call|null}
 */
export function callNow(rules, quiets, entries, born, memory, now, certain = []) {
  const only = certain.toSorted(pressing)
  const alone = only.length ? { held: only, all: only, quiet: null } : null
  const past = entries.filter((it) => !isAhead(it, now) && !isPumping(it)).sort((a, b) => a.start - b.start)
  if (!past.length) return alone
  if (!born) return alone ?? { noBirthDate: true }
  const day = dayOn(born, now)
  const log = { past, begins: beginning(past, momentOf(born)) }
  if (day === null) return null
  if (log.begins === null) return alone
  const settled = (all) => [...all, ...certain].map((it) => ({ ...it, question: asksFirst(it.rule) && !covers(memory, `sure-${it.rule.about}`, now, it.from) })).sort(pressing)
  const heard = Math.max(...past.map((it) => lastSign(it, now)))
  const quiet = quiets.find((it) => day >= it.fromDays && day <= it.toDays && now - heard >= it.hours * HOUR)
  if (!quiet) {
    const asked = askedNow(rules, born, log, now)
    const all = settled(holding(rules, log, day, now, now)).filter((it) => !it.question || asked.has(it.rule.about))
    return all.length ? { held: firstOfEach(all), all, quiet: null } : null
  }
  // What had come up by then stays, and may get worse. Feeds and milk are as they were then, or silence would clear it.
  const stood = new Set(settled(holding(rules, log, day, heard, heard)).filter((it) => !it.question).map((it) => it.rule.about))
  const all = settled(holding(rules, log, day, now, heard)).filter((it) => !it.question && (stood.has(it.rule.about) || it.noted))
  return { held: firstOfEach(all), all, quiet: { words: quiet, since: heard, number: Math.floor((now - heard) / HOUR) } }
}

const dayOn = (born, at) => dayOfLife({ name: '', born }, dateOf(at))

const paleRule = /** @type {Rule} */ ({
  id: 'poo-pale', about: 'poo', fromDays: 0, toDays: 182, test: 'noted', limit: 1, level: 2, needsFeedsLogged24h: null, milk: 'any', needsNappyLoggedHours: null, needsFeedLoggedHours: null, ring: '111',
  title: 'Pale or white poo logged',
  text: 'Pale or white poo needs a check today, more so with yellow skin or eyes. Ring your GP, midwife or 111 now. Take a photo, and keep the nappy if you can.',
  source: 'https://www.nhs.uk/conditions/jaundice-in-babies/',
})
/** A pale or white poo in the last 24 hours, at any age: with jaundice it can be the liver. @param {Entry[]} entries @param {number} now @returns {Held|null} */
export function paleCall(entries, now) {
  const it = entries.filter((e) => e.kind === 'NAPPY' && e.stool === 'PALE' && e.start > now - DAY && !isAhead(e, now)).reduce((best, e) => (best && best.start >= e.start ? best : e), null)
  return it && { rule: paleRule, number: 1, from: Math.min(Math.max(it.start, it.updatedAt), now), question: false, noted: { entry: it.id, shows: paleRule.title } }
}

/** What it is time to ask about. At night only about what was already being asked at 11 pm. */
function askedNow(rules, born, log, now) {
  const asked = (at) => {
    const day = dayOn(born, at)
    return new Set(day === null ? [] : holding(rules, log, day, at, at).filter((it) => asksFirst(it.rule) && at - it.from >= ASK_AFTER).map((it) => it.rule.about))
  }
  const hour = new Date(now).getHours()
  if (hour >= 6 && hour < 23) return asked(now)
  const before = asked(momentOf(hour < 6 ? addDays(dateOf(now), -1) : dateOf(now), '23:00'))
  return new Set([...asked(now)].filter((it) => before.has(it)))
}

const firstOfEach = (all) => all.filter((it, i) => all.findIndex((other) => other.rule.about === it.rule.about) === i)

/** When the log of what counts begins: feeds, nappies and sleep since the birth. */
function beginning(past, born) {
  let begins = null
  let until = 0
  for (const it of past) {
    if (it.kind === 'NOTE' || it.start < born) continue
    if (begins === null || it.start - until >= LOG_BREAK) begins = it.start
    until = Math.max(until, it.end ?? it.start)
  }
  return begins
}

/** Those for [day] that hold [now]. [then] is the moment by which to judge whether anyone was logging, and what the milk was. */
/** The number of feeds goes by whole ones, as the NHS's does. A gap is over with any part of one, and whoever logs a part is logging, so nothing else here knows of whole feeds. */
function holding(rules, { past, begins }, day, now, then) {
  const inLast = (length, until) => past.filter((it) => it.start > until - length && it.start <= until + AHEAD)
  const feeds = inLast(DAY, then).filter(isFeed).length
  const milk = inLast(MILK_FROM, then).filter(isFeed)
  const logged = (hours, what) => !hours || begins >= then - hours * HOUR || inLast(hours * HOUR, then).some(what)
  return rules.filter((it) => day >= it.fromDays && day <= it.toDays && (it.needsFeedsLogged24h === null || feeds >= it.needsFeedsLogged24h) && suits(it.milk, milk, day)
    && logged(it.needsNappyLoggedHours, (e) => e.kind === 'NAPPY') && logged(it.needsFeedLoggedHours, isFeed)).flatMap((rule) => {
    const those = past.filter((it) => isAbout[rule.about](it) && it.start <= now + AHEAD)
    if (rule.test === 'gapHours') {
      const from = Math.max(begins, ...those.map((it) => gapFrom(it, now)))
      const number = Math.floor(Math.max(now - from, 0) / HOUR)
      return number >= rule.limit ? [{ rule, number, from }] : []
    }
    const starts = (rule.about === 'feed' ? sittings(those) : those).map((it) => it.start)
    const number = starts.filter((it) => it > now - DAY).length
    return begins <= now - DAY && number < rule.limit ? [{ rule, number, from: tooFewSince(starts, rule.limit, begins) }] : []
  })
}

/** When any 24 hours last had at least [limit] of these in them, or how far back that can be known. In order. */
const tooFewSince = (starts, limit, begins) => Math.max(begins + DAY, ...starts.filter((first, i) => starts[i + limit - 1] < first + DAY).map((first) => first + DAY))

/** Without any [feeds] it goes by the age: most are breastfed in the first 6 weeks. */
function suits(milk, feeds, day) {
  const young = day < 42
  switch (milk) {
    case 'anyBreastMilk': return feeds.length ? feeds.some((it) => it.kind === 'BREAST' || it.milk !== 'FORMULA') : young
    case 'onlyFormula': return feeds.length > 0 && feeds.every((it) => it.kind === 'BOTTLE' && it.milk === 'FORMULA')
    case 'anyFormula': return feeds.length ? feeds.some((it) => it.kind === 'BOTTLE' && (it.milk === 'FORMULA' || it.milk === null)) : !young
    default: return true
  }
}

/** The higher level first and questions last, and of the same the one that is further along. */
const pressing = ({ rule: a, question }, { rule: b, question: other }) => b.level - a.level || question - other || ABOUTS.indexOf(a.about) - ABOUTS.indexOf(b.about) || TESTS.indexOf(a.test) - TESTS.indexOf(b.test)
  || (a.test === 'gapHours' ? b.limit - a.limit : a.limit - b.limit) || (a.id < b.id ? -1 : 1)

const NAMES = { wet: ['wet nappy', 'wet nappies'], feed: ['feed', 'feeds'], poo: ['poo', 'poos'], weight: ['weight', 'weights'] }
const hoursOrDays = (hours) => (hours >= 72 ? `${Math.floor(hours / 24)} days` : hours === 1 ? '1 hour' : `${hours} hours`)

export const IS_EVERYTHING_LOGGED = 'Is everything logged?'
/** "5 wet nappies in 24 hours". */
export const countOf = (/** @type {Held} */ { rule, number }) => `${number || 'No'} ${NAMES[rule.about][number === 1 ? 0 : 1]} in 24 hours`

/** What the log shows, and no more than that. */
function shows(/** @type {Held} */ it) {
  const { rule, number } = it
  const [one, many] = NAMES[rule.about]
  return it.noted ? it.noted.shows : rule.test === 'gapHours' ? `No ${one} logged for ${hoursOrDays(number)}` : it.question ? `${IS_EVERYTHING_LOGGED} ${countOf(it)}`
    : number === 0 ? `No ${many} logged in 24 hours` : `Only ${number} ${number === 1 ? one : many} logged in 24 hours`
}
const silence = (/** @type {Call} */ { quiet }) => quiet.words.title.replace('{n} hours', hoursOrDays(quiet.number))

/** What the card is about. Null: about `quiet`. @param {Call} call @returns {Held|null} */
export const firstOf = ({ held, quiet }) => (held.length && (!quiet || held[0].rule.level > 1) ? held[0] : null)
export function lineOf(/** @type {Call} */ call) {
  if (call.noBirthDate) return 'When is something worth a call?'
  const first = firstOf(call)
  return first ? shows(first) : silence(call)
}
/** What else there is, for the page. @param {Call} call */
export const othersOf = (call) => (call.noBirthDate ? [] : [...call.held.map(shows), ...(call.quiet ? [silence(call)] : [])].filter((it) => it !== lineOf(call)))
/** Under it, if there is room. */
export function detailOf(/** @type {Call} */ call) {
  if (call.noBirthDate) return 'It depends on age. Tap to add the birth date.'
  const first = firstOf(call)
  return !first ? 'Only forgotten? Catch up. If not, see what to do.' : first.question ? null
    : first.noted ? (first.rule.level > 1 ? "If that's right, call now." : "If that's right, it's worth a call today.")
    : first.rule.ring === '999' ? 'Something may not be logged. If not: 999 or A&E.' : first.rule.level > 1 ? 'Something may not be logged. If not, call now.'
      : "Something may not be logged. If not, it's worth a call."
}

// ---- What this phone has put away ----

const QUIET_ID = 'quiet'
const BORN_ID = 'born'
const BORN_STAYS = 30 * MINUTE
/** What only began after that is another matter. */
function covers(memory, id, now, from) { return memory.some((it) => it.id === id && now >= it.at && now < it.until && from <= it.at) }
const idOf = (/** @type {Held} */ { rule, question }) => (question ? `ask-${rule.about}` : rule.id)
const tomorrow = (now) => momentOf(addDays(dateOf(now), 1))

/** What is left of it to show. It is back when things reach the next threshold, or something else comes up. @param {Memory} memory @param {Call|null} call @param {number} now @returns {Call|null} */
export function shown(memory, call, now) {
  if (!call) return null
  if (call.noBirthDate) return covers(memory, BORN_ID, now, 0) ? null : call
  const held = call.held.filter((it) => !covers(memory, idOf(it), now, it.from))
  const quiet = call.quiet && !covers(memory, QUIET_ID, now, call.quiet.since) ? call.quiet : null
  return held.length || quiet ? { ...call, held, quiet } : null
}

/** Those of [added] on top. What has run out is forgotten, and what was put away for longer stays so. */
function adding(memory, added, now) {
  const valid = memory.filter((it) => it.until > now && it.at <= now + BORN_STAYS)
  return [...valid.filter((old) => !added.some((it) => it.id === old.id)), ...added.map((it) => ({ ...it, until: Math.max(it.until, valid.find((old) => old.id === it.id)?.until ?? 0) }))]
}

/** All of it as callNow gave it: for 2 hours, questions for 6, and once they have spoken to someone all for 12. Only what is for 999 is back after 2 all
 * the same, and a weight that was spoken about only with the next one: it doesn't change by waiting. @returns {Memory} */
export function puttingAway(memory, call, now, spoken = false) {
  if (call.noBirthDate) return adding(memory, [{ id: BORN_ID, at: now, until: tomorrow(now) }], now)
  const away = (id, hours) => ({ id, at: now, until: now + (spoken ? 12 : hours) * HOUR })
  const held = call.all.filter((it, i, all) => all.findIndex((other) => idOf(other) === idOf(it)) === i)
    .map((it) => (it.rule.ring === '999' ? { id: idOf(it), at: now, until: now + 2 * HOUR } : spoken && it.rule.about === 'weight' ? { id: idOf(it), at: now, until: now + LOOKS_BACK } : away(idOf(it), it.question ? 6 : 2)))
  return adding(memory, [...held, ...(call.quiet ? [away(QUIET_ID, 2)] : [])], now)
}

/** "That's all of them", to every question of [call]. It holds until there were enough again. @returns {Memory} */
export const beingSure = (memory, call, now) => adding(memory, (call.held ?? []).filter((it) => it.question).map((it) => ({ id: `sure-${it.rule.about}`, at: now, until: now + 10 * DAY })), now)

/** Without a birth date it is said once a day: it goes by itself a while after it was first seen. @returns {Memory} */
export const seen = (memory, call, now) => (!call.noBirthDate || memory.some((it) => it.id === BORN_ID && it.until > now && it.at <= now + BORN_STAYS) ? memory
  : adding(memory, [{ id: BORN_ID, at: now + BORN_STAYS, until: tomorrow(now) }], now))

/** A temperature in a note, and the question whether it was the baby's. Another number in the same note is another matter, and so is an answer. */
const feverId = ({ entry, celsius, sure }) => `fever-${entry.id}-${sure ? celsius : 'ask'}`
export const isFeverAway = (/** @type {Memory} */ memory, fever, now) => covers(memory, feverId(fever), now, 0)
/** For 2 hours, whatever the reason: it is one for 999. @returns {Memory} */
export const puttingFeverAway = (memory, fever, now) => adding(memory, [{ id: feverId(fever), at: now, until: now + 2 * HOUR }], now)

export const memoryText = (/** @type {Memory} */ memory) => memory.map((it) => `${it.id}@${it.at}-${it.until}`).join(' ')
export const memoryFrom = (/** @type {string|null} */ text) => (text ?? '').split(' ').map((it) => /^(.*)@(\d+)-(\d+)$/.exec(it)).filter(Boolean).map(([, id, at, until]) => ({ id, at: Number(at), until: Number(until) }))

// <words>
/** @type {Rule[]} */
export const rules = [
  { id: "wet-none-first-24h", about: "wet", fromDays: 0, toDays: 1, test: "gapHours", limit: 24, level: 2, needsFeedsLogged24h: null, milk: "any", needsNappyLoggedHours: null, needsFeedLoggedHours: null, ring: "midwife", title: "No wee by 24 hours old: ring now", text: "Maybe one wasn't logged. Check the nappy on now. If your baby hasn't had a wee for 24 hours, ring your midwife or 111 now.", source: "https://www.cuh.nhs.uk/rosie-hospital/maternity/after-birth/signs-and-symptoms-and-who-to-call/" },
  { id: "wet-none-12h-day2", about: "wet", fromDays: 2, toDays: 2, test: "gapHours", limit: 12, level: 2, needsFeedsLogged24h: null, milk: "any", needsNappyLoggedHours: null, needsFeedLoggedHours: null, ring: "midwife", title: "No wet nappy: ring now", text: "Check the nappy on now; one may not be logged. If there's been no wee, ring your midwife or 111 now. Over 48 hours old? The NHS says 999 or A&E.", source: "https://www.nhs.uk/baby/health/when-to-get-urgent-medical-help-for-babies-and-children-under-5/" },
  { id: "wet-none-8h", about: "wet", fromDays: 3, toDays: 41, test: "gapHours", limit: 8, level: 1, needsFeedsLogged24h: null, milk: "any", needsNappyLoggedHours: 72, needsFeedLoggedHours: null, ring: "midwife", title: "A long time without a wet nappy", text: "Check the nappy on now; one may not be logged. If there's been no wee, ring your midwife or 111 today. Hard to wake or not feeding? Call 999.", source: "https://www.nhs.uk/conditions/dehydration/" },
  { id: "wet-none-12h", about: "wet", fromDays: 3, toDays: 182, test: "gapHours", limit: 12, level: 2, needsFeedsLogged24h: null, milk: "any", needsNappyLoggedHours: 72, needsFeedLoggedHours: null, ring: "999", title: "No wee for 12 hours: 999 or A&E", text: "Check the nappy on now; one may not be logged. If your baby really hasn't had a wee for 12 hours, the NHS says call 999 or go to A&E.", source: "https://www.nhs.uk/baby/health/when-to-get-urgent-medical-help-for-babies-and-children-under-5/" },
  { id: "wet-few-3d", about: "wet", fromDays: 3, toDays: 3, test: "countIn24h", limit: 2, level: 1, needsFeedsLogged24h: 4, milk: "any", needsNappyLoggedHours: 72, needsFeedLoggedHours: null, ring: "midwife", title: "Fewer wet nappies than expected", text: "More may not have been logged. The NHS expects more each day from now. If this is all, ring your midwife or 111 today, or now if you're worried.", source: "https://www.unicef.org.uk/babyfriendly/wp-content/uploads/sites/2/2018/07/breastfeeding_assessment_tool_mat.pdf" },
  { id: "wet-few-4d", about: "wet", fromDays: 4, toDays: 4, test: "countIn24h", limit: 3, level: 1, needsFeedsLogged24h: 4, milk: "any", needsNappyLoggedHours: 72, needsFeedLoggedHours: null, ring: "midwife", title: "Fewer wet nappies than expected", text: "More may not have been logged. UNICEF's guide is 3 or more a day by now. If this is all, ring your midwife or 111 today, or now if you're worried.", source: "https://www.unicef.org.uk/babyfriendly/wp-content/uploads/sites/2/2018/07/breastfeeding_assessment_tool_mat.pdf" },
  { id: "wet-few-5d", about: "wet", fromDays: 5, toDays: 5, test: "countIn24h", limit: 5, level: 1, needsFeedsLogged24h: 4, milk: "any", needsNappyLoggedHours: 72, needsFeedLoggedHours: null, ring: "midwife", title: "Fewer wet nappies than expected", text: "More may not have been logged. From day 5 the NHS says at least 6 a day. If this is all, ring your midwife or 111 today, or now if you're worried.", source: "https://www.nct.org.uk/information/baby-toddler/caring-for-your-baby-or-toddler/newborn-baby-poo-nappies" },
  { id: "wet-few-6d", about: "wet", fromDays: 6, toDays: 13, test: "countIn24h", limit: 6, level: 1, needsFeedsLogged24h: 4, milk: "any", needsNappyLoggedHours: 72, needsFeedLoggedHours: null, ring: "midwife", title: "Fewer wet nappies than expected", text: "More may not have been logged. The NHS says at least 6 heavy, wet ones a day. If this is all, ring your midwife or 111 today, or now if you're worried.", source: "https://www.nhs.uk/baby/breastfeeding-and-bottle-feeding/breastfeeding-problems/enough-milk/" },
  { id: "wet-few-14d", about: "wet", fromDays: 14, toDays: 83, test: "countIn24h", limit: 5, level: 1, needsFeedsLogged24h: 4, milk: "any", needsNappyLoggedHours: 72, needsFeedLoggedHours: null, ring: "111", title: "Fewer wet nappies than expected", text: "More may not have been logged. The NHS says at least 6 heavy, wet ones a day. If this is all, ring 111 today, or now if you're worried.", source: "https://www.nhs.uk/baby/breastfeeding-and-bottle-feeding/breastfeeding-problems/enough-milk/" },
  { id: "wet-few-84d", about: "wet", fromDays: 84, toDays: 182, test: "countIn24h", limit: 4, level: 1, needsFeedsLogged24h: 3, milk: "any", needsNappyLoggedHours: 72, needsFeedLoggedHours: null, ring: "111", title: "Fewer wet nappies than expected", text: "More may not have been logged. Fewer wet nappies than usual can mean too little fluid. If this is all, ring 111 today, or now if you're worried.", source: "https://www.nhs.uk/conditions/dehydration/" },
  { id: "wet-very-few", about: "wet", fromDays: 5, toDays: 182, test: "countIn24h", limit: 3, level: 2, needsFeedsLogged24h: 3, milk: "any", needsNappyLoggedHours: 72, needsFeedLoggedHours: null, ring: "111", title: "Very few wet nappies: ring now", text: "More may not have been logged. If this is all, that's far fewer than expected: ring 111 now. Hard to wake, floppy or not feeding? Call 999.", source: "https://www.cuh.nhs.uk/rosie-hospital/maternity/after-birth/signs-and-symptoms-and-who-to-call/" },
  { id: "poo-none-first-24h", about: "poo", fromDays: 0, toDays: 2, test: "gapHours", limit: 24, level: 2, needsFeedsLogged24h: null, milk: "any", needsNappyLoggedHours: null, needsFeedLoggedHours: null, ring: "midwife", title: "No first poo by 24 hours old: ring now", text: "Maybe one wasn't logged. If your baby hasn't had a first poo by 24 hours old, ring your midwife or 111 now. If they have, still ring your midwife today.", source: "https://www.nice.org.uk/guidance/ng194/chapter/Recommendations" },
  { id: "poo-none-24h-breast", about: "poo", fromDays: 3, toDays: 41, test: "gapHours", limit: 24, level: 1, needsFeedsLogged24h: 4, milk: "anyBreastMilk", needsNappyLoggedHours: 72, needsFeedLoggedHours: null, ring: "midwife", title: "A day without a poo", text: "Maybe one wasn't logged. Breastfed babies this young usually poo every day. If there's been none, ring your midwife or 111 today, or now if you're worried.", source: "https://www.nct.org.uk/information/baby-toddler/caring-for-your-baby-or-toddler/newborn-baby-poo-nappies" },
  { id: "poo-few-breast", about: "poo", fromDays: 4, toDays: 13, test: "countIn24h", limit: 2, level: 1, needsFeedsLogged24h: 4, milk: "anyBreastMilk", needsNappyLoggedHours: 72, needsFeedLoggedHours: null, ring: "midwife", title: "Fewer poos than expected", text: "More may not have been logged. The NHS says at least 2 soft, yellow ones a day if breastfed. If this is all, ring your midwife today, or now if worried.", source: "https://www.nhs.uk/baby/breastfeeding-and-bottle-feeding/breastfeeding-problems/enough-milk/" },
  { id: "poo-none-24h-formula", about: "poo", fromDays: 3, toDays: 13, test: "gapHours", limit: 24, level: 1, needsFeedsLogged24h: 4, milk: "onlyFormula", needsNappyLoggedHours: 72, needsFeedLoggedHours: null, ring: "midwife", title: "A day without a poo", text: "Maybe one wasn't logged. The NHS says at least 1 poo a day on formula. If there's been none, ring your midwife or 111 today, or now if you're worried.", source: "https://www.nhs.uk/baby/breastfeeding-and-bottle-feeding/bottle-feeding/formula-milk-questions/" },
  { id: "poo-none-48h-first-weeks", about: "poo", fromDays: 3, toDays: 13, test: "gapHours", limit: 48, level: 2, needsFeedsLogged24h: null, milk: "any", needsNappyLoggedHours: 72, needsFeedLoggedHours: null, ring: "midwife", title: "Two days without a poo: ring now", text: "Maybe one wasn't logged. If there's been none, ring your midwife or 111 now. Green or bloody vomit, or hard to wake? Call 999.", source: "https://www.nhs.uk/baby/breastfeeding-and-bottle-feeding/bottle-feeding/advice/" },
  { id: "poo-none-48h", about: "poo", fromDays: 14, toDays: 41, test: "gapHours", limit: 48, level: 1, needsFeedsLogged24h: null, milk: "any", needsNappyLoggedHours: 72, needsFeedLoggedHours: null, ring: "midwife", title: "Two days without a poo", text: "Maybe one wasn't logged. Under 8 weeks, the NHS says get advice after 2 to 3 days. Ring your midwife, health visitor or 111 today, or now if you're worried.", source: "https://www.nhs.uk/baby/breastfeeding-and-bottle-feeding/bottle-feeding/advice/" },
  { id: "poo-none-48h-formula", about: "poo", fromDays: 42, toDays: 55, test: "gapHours", limit: 48, level: 1, needsFeedsLogged24h: null, milk: "anyFormula", needsNappyLoggedHours: 72, needsFeedLoggedHours: null, ring: "midwife", title: "Two days without a poo", text: "Maybe one wasn't logged. Under 8 weeks, the NHS says get advice after 2 to 3 days. Ring your midwife, health visitor or 111 today, or now if you're worried.", source: "https://www.nhs.uk/baby/breastfeeding-and-bottle-feeding/bottle-feeding/advice/" },
  { id: "poo-none-72h", about: "poo", fromDays: 14, toDays: 55, test: "gapHours", limit: 72, level: 2, needsFeedsLogged24h: null, milk: "any", needsNappyLoggedHours: 72, needsFeedLoggedHours: null, ring: "111", title: "Three days without a poo: ring now", text: "Maybe one wasn't logged. If there's been none for 3 days, ring 111 now, above all with a swollen or sore tummy. Green or bloody vomit? Call 999.", source: "https://www.nhs.uk/baby/health/when-to-get-urgent-medical-help-for-babies-and-children-under-5/" },
  { id: "poo-none-72h-formula", about: "poo", fromDays: 56, toDays: 182, test: "gapHours", limit: 72, level: 1, needsFeedsLogged24h: null, milk: "anyFormula", needsNappyLoggedHours: 72, needsFeedLoggedHours: null, ring: "111", title: "Three days without a poo", text: "Maybe one wasn't logged. If there's been none, ring 111 or your health visitor today. Swollen or sore tummy, straining or bleeding? Ring 111 now.", source: "https://www.nhs.uk/baby/health/when-to-get-urgent-medical-help-for-babies-and-children-under-5/" },
  { id: "feed-none-6h", about: "feed", fromDays: 0, toDays: 13, test: "gapHours", limit: 6, level: 1, needsFeedsLogged24h: null, milk: "any", needsNappyLoggedHours: null, needsFeedLoggedHours: 72, ring: "midwife", title: "A long time without a feed", text: "Maybe one wasn't logged. If it has been this long, wake your baby, offer a feed now, and ring your midwife or 111 today. Hard to wake? Call 999.", source: "https://www.uhs.nhs.uk/Media/UHS-website-2019/Patientinformation/Pregnancyandbirth/Breastfeeding-diary-646-PIL.pdf" },
  { id: "feed-none-8h-newborn", about: "feed", fromDays: 0, toDays: 13, test: "gapHours", limit: 8, level: 2, needsFeedsLogged24h: null, milk: "any", needsNappyLoggedHours: null, needsFeedLoggedHours: 72, ring: "midwife", title: "Too long without a feed: ring now", text: "Maybe one wasn't logged. If it has been this long, offer a feed and ring your midwife or 111 now. Hard to wake or won't feed? Call 999.", source: "https://www.nhs.uk/baby/health/when-to-get-urgent-medical-help-for-babies-and-children-under-5/" },
  { id: "feed-none-8h", about: "feed", fromDays: 14, toDays: 83, test: "gapHours", limit: 8, level: 1, needsFeedsLogged24h: null, milk: "any", needsNappyLoggedHours: null, needsFeedLoggedHours: 72, ring: "111", title: "A long time without a feed", text: "Maybe one wasn't logged. If it has been this long, offer a feed now and ring 111 today, or now if they won't feed. Hard to wake? Call 999.", source: "https://www.nhs.uk/baby/health/when-to-get-urgent-medical-help-for-babies-and-children-under-5/" },
  { id: "feed-none-12h", about: "feed", fromDays: 14, toDays: 182, test: "gapHours", limit: 12, level: 2, needsFeedsLogged24h: null, milk: "any", needsNappyLoggedHours: null, needsFeedLoggedHours: 72, ring: "111", title: "Too long without a feed: ring now", text: "Maybe one wasn't logged. If it has been this long, offer a feed and ring 111 now. Hard to wake, floppy or no wet nappy for 12 hours? Call 999.", source: "https://www.nhs.uk/baby/health/when-to-get-urgent-medical-help-for-babies-and-children-under-5/" },
  { id: "feed-none-10h", about: "feed", fromDays: 84, toDays: 182, test: "gapHours", limit: 10, level: 1, needsFeedsLogged24h: null, milk: "any", needsNappyLoggedHours: null, needsFeedLoggedHours: 72, ring: "111", title: "A long time without a feed", text: "Maybe one wasn't logged. If it has been this long, offer a feed now and ring 111 today, or now if they won't feed. Hard to wake? Call 999.", source: "https://www.nhs.uk/baby/health/when-to-get-urgent-medical-help-for-babies-and-children-under-5/" },
  { id: "feed-few-day1", about: "feed", fromDays: 1, toDays: 1, test: "countIn24h", limit: 3, level: 1, needsFeedsLogged24h: null, milk: "any", needsNappyLoggedHours: null, needsFeedLoggedHours: 72, ring: "midwife", title: "Fewer feeds than expected", text: "More may not have been logged. On the first day, at least 3 or 4 is the guide. If this is all, ring your midwife today, or now if you're worried.", source: "https://www.unicef.org.uk/babyfriendly/wp-content/uploads/sites/2/2018/07/breastfeeding_assessment_tool_mat.pdf" },
  { id: "feed-few-breast", about: "feed", fromDays: 2, toDays: 13, test: "countIn24h", limit: 8, level: 1, needsFeedsLogged24h: null, milk: "anyBreastMilk", needsNappyLoggedHours: null, needsFeedLoggedHours: 72, ring: "midwife", title: "Fewer feeds than expected", text: "More may not have been logged. The NHS says at least 8 to 12 a day if breastfed. If this is all, ring your midwife or 111 today, or now if you're worried.", source: "https://www.nhs.uk/baby/breastfeeding-and-bottle-feeding/breastfeeding/the-first-few-days/" },
  { id: "feed-few-formula", about: "feed", fromDays: 2, toDays: 13, test: "countIn24h", limit: 6, level: 1, needsFeedsLogged24h: null, milk: "onlyFormula", needsNappyLoggedHours: null, needsFeedLoggedHours: 72, ring: "midwife", title: "Fewer feeds than expected", text: "More may not have been logged. Newborns usually feed more often than this. If this is all, ring your midwife or 111 today, or now if you're worried.", source: "https://www.royalberkshire.nhs.uk/media/tyuaouag/bottle-feeding-going-well-table.pdf" },
  { id: "feed-few-to-6-weeks", about: "feed", fromDays: 14, toDays: 41, test: "countIn24h", limit: 6, level: 1, needsFeedsLogged24h: null, milk: "any", needsNappyLoggedHours: null, needsFeedLoggedHours: 72, ring: "midwife", title: "Fewer feeds than expected", text: "More may not have been logged. Babies this young usually feed more often. If this is all, ring your midwife, health visitor or 111 today, or now if worried.", source: "https://www.uhs.nhs.uk/Media/UHS-website-2019/Patientinformation/Pregnancyandbirth/Breastfeeding-diary-646-PIL.pdf" },
  { id: "feed-very-few", about: "feed", fromDays: 2, toDays: 41, test: "countIn24h", limit: 4, level: 2, needsFeedsLogged24h: null, milk: "any", needsNappyLoggedHours: null, needsFeedLoggedHours: 72, ring: "midwife", title: "Very few feeds: ring now", text: "More may not have been logged. If this is all, that's far fewer than expected: ring your midwife or 111 now. Hard to wake or won't feed? Call 999.", source: "https://www.cuh.nhs.uk/rosie-hospital/maternity/after-birth/signs-and-symptoms-and-who-to-call/" },
]

/** When nothing at all was logged for `hours` or more. */
export const quietWords = [
  { fromDays: 0, toDays: 1, hours: 8, title: "Nothing logged for {n} hours", text: "Forgotten? Log it when you can. If your baby really hasn't fed for that long, offer a feed and ring your midwife or 111 now. No wee or poo by 24 hours old? Ring now. Hard to wake or won't feed? Call 999.", source: "https://www.nhs.uk/baby/health/when-to-get-urgent-medical-help-for-babies-and-children-under-5/" },
  { fromDays: 2, toDays: 2, hours: 8, title: "Nothing logged for {n} hours", text: "Forgotten? Log it when you can. If your baby really hasn't fed or had a wet nappy for that long, ring your midwife or 111 now. Call 999 if they're hard to wake or won't feed, or are over 48 hours old with no wee for 12 hours.", source: "https://www.nhs.uk/baby/health/when-to-get-urgent-medical-help-for-babies-and-children-under-5/" },
  { fromDays: 3, toDays: 13, hours: 8, title: "Nothing logged for {n} hours", text: "Forgotten? Log it when you can. If your baby really hasn't fed or had a wet nappy for that long, ring your midwife or 111 now. Hard to wake, won't feed, or no wee for 12 hours? Call 999 or go to A&E.", source: "https://www.nhs.uk/baby/health/when-to-get-urgent-medical-help-for-babies-and-children-under-5/" },
  { fromDays: 14, toDays: 83, hours: 8, title: "Nothing logged for {n} hours", text: "Forgotten? Log it when you can. If your baby really hasn't fed or had a wet nappy for that long, ring 111 now. Hard to wake, or no wee for 12 hours? Call 999 or go to A&E.", source: "https://www.nhs.uk/baby/health/when-to-get-urgent-medical-help-for-babies-and-children-under-5/" },
  { fromDays: 84, toDays: 182, hours: 8, title: "Nothing logged for {n} hours", text: "Forgotten? Log it when you can. If not, offer a feed. Ring 111 now if they won't feed, haven't fed for 12 hours, or have had no wet nappy in all that time. Hard to wake, or no wee for 12 hours? Call 999 or go to A&E.", source: "https://www.nhs.uk/baby/health/when-to-get-urgent-medical-help-for-babies-and-children-under-5/" },
]

/** What the page behind the card says. Its list for 999 is the guide's own, which js/guide.js has. */
export const page = {
  title: "Worth a call",
  intro: "This comes only from what's in the log. Something may not have been logged, and Pickle can't see your baby. You can.",
  logIt: "Was something forgotten? Log it.",
  ringTitle: "Ringing",
  ringText: "Your midwife's number should be in your notes. 111 answers day and night. You don't need to be sure that something is wrong to ring.",
  readyTitle: "Have ready, if you can",
  ready: [
    "Your baby's age, and whether they came early",
    "Their last few feeds: when, and how much or how long",
    "Their last wet nappy and last poo: when, and what colour",
    "Their temperature, if you have a thermometer",
    "How they seem to you: awake, sleepy, floppy, crying",
    "Don't hold off ringing to look any of this up",
  ],
  emergencyTitle: "Call 999 or go to A&E if your baby",
  emergencyNote: "Whatever the log says, and whether or not there's a card.",
  emergencyPeeNote: "In the first 48 hours the NHS expects 2 or 3 wet nappies in all. Not sure? Ring your midwife or 111 now. No wee or no poo by 24 hours old: ring straight away.",
  neverTitle: "No card doesn't mean all is well",
  never: "Pickle only counts what's logged, and only a few things. It can't see how your baby looks, breathes, feeds or sleeps. If something feels wrong, ring, whatever the log says.",
  notDoctor: "These are general guides, not a check of your baby. What your own midwife or doctor says comes first.",
  spoken: "We've spoken to someone",
  spokenNote: "Puts this away for 12 hours. If anything changes or you're still worried, ring again.",
  settingTitle: "Worth a call",
  settingText: "Says so when the log shows few feeds or nappies, or a long gap. It can miss things: no card never means all is well.",
  noBirthDate: "Add your baby's birth date, and Pickle can point out long gaps and low numbers for their age.",
}

export const sources = [
  { title: "NHS: When to get urgent medical help for babies and children under 5", url: "https://www.nhs.uk/baby/health/when-to-get-urgent-medical-help-for-babies-and-children-under-5/" },
  { title: "NHS: Breastfeeding, is my baby getting enough milk?", url: "https://www.nhs.uk/baby/breastfeeding-and-bottle-feeding/breastfeeding-problems/enough-milk/" },
  { title: "NHS: Breastfeeding, the first few days", url: "https://www.nhs.uk/baby/breastfeeding-and-bottle-feeding/breastfeeding/the-first-few-days/" },
  { title: "NHS: Bottle feeding advice", url: "https://www.nhs.uk/baby/breastfeeding-and-bottle-feeding/bottle-feeding/advice/" },
  { title: "NHS: Formula milk, common questions", url: "https://www.nhs.uk/baby/breastfeeding-and-bottle-feeding/bottle-feeding/formula-milk-questions/" },
  { title: "NHS: How to change your baby's nappy", url: "https://www.nhs.uk/baby/caring-for-a-newborn/how-to-change-your-babys-nappy/" },
  { title: "NHS: Dehydration", url: "https://www.nhs.uk/conditions/dehydration/" },
  { title: "NHS: Jaundice in babies", url: "https://www.nhs.uk/conditions/jaundice-in-babies/" },
  { title: "NICE: Postnatal care (NG194)", url: "https://www.nice.org.uk/guidance/ng194/chapter/Recommendations" },
  { title: "NICE: Signs of illness in babies (QS37)", url: "https://www.nice.org.uk/guidance/QS37/chapter/quality-statement-3-symptoms-and-signs-of-illness-in-babies" },
  { title: "UNICEF UK Baby Friendly: Breastfeeding assessment tool", url: "https://www.unicef.org.uk/babyfriendly/wp-content/uploads/sites/2/2018/07/breastfeeding_assessment_tool_mat.pdf" },
  { title: "UNICEF UK Baby Friendly: Bottle feeding assessment tool", url: "https://www.unicef.org.uk/babyfriendly/wp-content/uploads/sites/2/2021/03/Unicef-UK-Baby-Friendly-Initiative-Bottle-Feeding-Assessment.pdf" },
  { title: "NCT: Newborn baby poo in nappies", url: "https://www.nct.org.uk/information/baby-toddler/caring-for-your-baby-or-toddler/newborn-baby-poo-nappies" },
  { title: "Cambridge University Hospitals NHS: Signs and symptoms and who to call", url: "https://www.cuh.nhs.uk/rosie-hospital/maternity/after-birth/signs-and-symptoms-and-who-to-call/" },
  { title: "University Hospitals Sussex NHS: How to know breastfeeding is going well", url: "https://www.uhsussex.nhs.uk/wp-content/uploads/2024/12/How-to-know-breastfeeding-is-going-well-1.pdf" },
  { title: "University Hospital Southampton NHS: Breastfeeding diary", url: "https://www.uhs.nhs.uk/Media/UHS-website-2019/Patientinformation/Pregnancyandbirth/Breastfeeding-diary-646-PIL.pdf" },
  { title: "Royal Berkshire NHS: How can I tell bottle feeding is going well?", url: "https://www.royalberkshire.nhs.uk/media/tyuaouag/bottle-feeding-going-well-table.pdf" },
]
// </words>
