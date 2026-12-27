/**
 * "A typical day": made-up example days that fit typical figures, the longest stretch babies sleep at night, and a made-up night for two people to share.
 * The same numbers and the same words as in the Android app; the numbers are also in test/typical.json. Pure functions. Nothing here is a target, a score or a timer.
 *
 * @typedef {import('./format.js').Entry} Entry
 * @typedef {{ kind: 'feed'|'sleep', at: number, length: number }} Block  Minutes from the top of the picture.
 */
import { MINUTE, addDays, allGuides, dateOf, dayOfLife, elapsed, guideFor, isAhead, isFeed, momentOf, timeOf } from './domain.js'

export const WHOLE_DAY = 1440
/** An example day begins at 7 am, and its night at 7 pm. */
export const MORNING = 7 * 60
const EVENING = 19 * 60

/** Each cycle is feeding, awake, asleep, in minutes. `nappies` are minutes since 7 am: w for wet, d for dirty. */
export const AGES = [
  { id: 'first', name: 'First weeks', fromDays: 0, toDays: 41, breastfeeds: [8, 12],
    cycles: [[35, 20, 80], [30, 25, 90], [35, 15, 90], [35, 20, 70], [40, 30, 70], [40, 40, 55], [35, 10, 135], [35, 5, 110], [35, 5, 110], [30, 10, 100]],
    nappies: [[45, 'w'], [180, 'wd'], [325, 'w'], [600, 'd'], [735, 'w'], [860, 'wd'], [1038, 'w'], [1336, 'w']] },
  { id: 'two', name: '2 months', fromDays: 42, toDays: 90, breastfeeds: [4, 13],
    cycles: [[32, 55, 90], [32, 60, 110], [32, 60, 80], [32, 65, 60], [35, 45, 65], [32, 8, 215], [30, 7, 150], [30, 20, 95]],
    nappies: [[60, 'w'], [235, 'wd'], [440, 'w'], [615, 'w'], [765, 'w'], [1335, 'w']] },
  { id: 'four', name: '4 months', fromDays: 91, toDays: 181, breastfeeds: [4, 13],
    cycles: [[26, 100, 70], [26, 105, 95], [26, 110, 50], [26, 100, 30], [28, 20, 270], [25, 5, 160], [25, 13, 130]],
    nappies: [[60, 'w'], [270, 'wd'], [500, 'w'], [685, 'w'], [800, 'w'], [1303, 'w']] },
  { id: 'six', name: '6 months', fromDays: 182, toDays: 210, breastfeeds: [4, 13],
    cycles: [[23, 125, 70], [23, 145, 75], [23, 135, 40], [23, 90, 20], [25, 10, 330], [23, 5, 255]],
    nappies: [[50, 'w'], [300, 'wd'], [540, 'w'], [700, 'w'], [822, 'w'], [1182, 'w']] },
]

/** The longest sleep in one go, in hours: by movement sensors, and by parents' diaries. Two ways of measuring, not a range of babies. */
export const LONGEST = [['First weeks', 2.5, 3], ['2 months', 2.5, 5], ['3 months', 2.5, 5.5], ['4 months', 3, 6], ['6 months', 4, 6.5]]

/** The example night: feeds as [minutes since 7 pm, how long]. */
export const NIGHT = { feeds: [[60, 35], [215, 35], [365, 30], [520, 35], [640, 35]], from: 100, to: 700 }

const sum = (list) => list.reduce((total, it) => total + it, 0)
const minuteOf = (at) => { const [hours, minutes] = timeOf(at).split(':').map(Number); return hours * 60 + minutes }
const turn = (minute) => ((minute % WHOLE_DAY) + WHOLE_DAY) % WHOLE_DAY

/** In two pieces if it runs over the bottom: the rest goes on at the top. */
function wrapped({ at, length, ...rest }) {
  const over = at + length - WHOLE_DAY
  return over > 0 ? [{ ...rest, at: 0, length: over }, { ...rest, at, length: length - over }] : [{ ...rest, at, length }]
}

/** The example day with `start`, a minute of the day, at the top. What is in neither kind of block is time awake. @returns {Block[]} */
export function exampleDay(age, start = MORNING) {
  let at = MORNING - start
  return age.cycles.flatMap(([feed, awake, sleep]) => {
    const began = at
    at += feed + awake + sleep
    return [{ kind: 'feed', at: turn(began), length: feed }, { kind: 'sleep', at: turn(began + feed + awake), length: sleep }].flatMap(wrapped)
  }).sort((a, b) => a.at - b.at)
}
export const exampleNappies = (age, start = MORNING) => age.nappies.map(([at, what]) => ({ at: turn(at + MORNING - start), wet: what.includes('w'), dirty: what.includes('d') })).sort((a, b) => a.at - b.at)

/** Whole percentages of the example day, which always come to 100. */
export function sharesOf(age) {
  const [feeding, , asleep] = [0, 1, 2].map((i) => Math.round((sum(age.cycles.map((it) => it[i])) / WHOLE_DAY) * 100))
  return { asleep, feeding, awake: 100 - asleep - feeding }
}
/** In minutes. The day goes round, so one that is still going at 7 am counts as a whole. */
export const longestSleep = (age) => Math.max(...age.cycles.map((it) => it[2]))

/** The age she is now, by the guide's own ages. Null if there is no telling, or no example for her. @param {import('./format.js').Baby} baby @param {string} date */
export function ageOn(baby, date) {
  const at = allGuides.indexOf(guideFor(baby, date))
  return at < 0 || dayOfLife(baby, date) > AGES.at(-1).toDays ? null : AGES[Math.max(at - 1, 0)]
}
/** Where to open: at her age, or the nearest there is. */
export const nearestAge = (baby, date) => ageOn(baby, date) ?? ((dayOfLife(baby, date) ?? 0) > 0 ? AGES.at(-1) : AGES[0])
/** What the guide says for an age: hers if it is her age now, for that is where the first week differs. */
export const guideOf = (age, baby, date) => ageOn(baby, date) === age ? guideFor(baby, date) : allGuides[AGES.indexOf(age) + 1]

/**
 * Her own day from the log. LAST_DAY goes from this time yesterday until now, YESTERDAY from 7 am to 7 am. `start` is the minute of the day at the top.
 * It is drawn by the clock on the wall, so that 3 am is beside the example's 3 am even when the clocks have changed.
 * What was logged without a length, such as a bottle, has a length of 0. @param {Entry[]} entries @param {'LAST_DAY'|'YESTERDAY'} which @param {number} now @param {boolean} withSleep
 */
export function herDay(entries, which, now, withSleep) {
  const today = dateOf(now)
  const time = which === 'LAST_DAY' ? timeOf(now) : '07:00'
  const from = momentOf(addDays(today, -1), time)
  const to = which === 'LAST_DAY' ? now + 1 : momentOf(today, time)
  const start = minuteOf(from)
  const top = (at) => { const days = dateOf(at) === dateOf(from) ? 0 : 1; return Math.min(Math.max(days * WHOLE_DAY + minuteOf(at) - start, 0), WHOLE_DAY) }
  const end = (it) => it.start + elapsed(it, now)
  const shown = entries.filter((it) => !isAhead(it, now) && it.start < to && (it.start >= from || end(it) > from))
  const place = (kind) => (it) => {
    const began = Math.max(it.start, from)
    const length = Math.min(Math.max(Math.min(end(it), to) - began, 0) / MINUTE, WHOLE_DAY)
    return { kind, at: Math.min(top(began), WHOLE_DAY - length), length }
  }
  const feeds = shown.filter(isFeed)
  const sleeps = withSleep ? shown.filter((it) => it.kind === 'SLEEP').map(place('sleep')) : []
  const nappies = shown.filter((it) => it.kind === 'NAPPY')
  return {
    start, blocks: [...sleeps, ...feeds.map(place('feed'))],
    nappies: nappies.map((it) => ({ at: top(it.start), wet: it.wet || !it.dirty, dirty: it.dirty })).sort((a, b) => a.at - b.at),
    // Counted as in the Summary: what began within the time.
    feeds: feeds.filter((it) => it.start >= from).length, wet: nappies.filter((it) => it.wet).length, dirty: nappies.filter((it) => it.dirty).length,
    slept: sleeps.length ? sum(sleeps.map((it) => it.length)) : null,
    isEmpty: feeds.length + sleeps.length + nappies.length === 0,
  }
}

/** Every third hour from 7 am, as [minutes from the top, "10 am"]; and the night from 7 pm to 7 am, in one or two pieces. */
export const hourLines = (start) => Array.from({ length: WHOLE_DAY / 60 + 1 }, (_, i) => Math.ceil(start / 60) * 60 - start + i * 60).filter((at) => at <= WHOLE_DAY && (at + start - MORNING) % 180 === 0).map((at) => [at, hourName(at + start)])
export const nightAt = (start) => wrapped({ at: turn(EVENING - start), length: WHOLE_DAY / 2 })
/** "7 am" */
export const hourName = (minute) => { const hour = Math.floor(turn(minute) / 60); return `${hour % 12 || 12}\u00A0${hour < 12 ? 'am' : 'pm'}` }

/** Where to draw marks that need `room`, so that none hides the one above it: as near to its time as possible. @param {number[]} tops @param {number} room @param {number} bottom */
export function spread(tops, room, bottom) {
  const out = []
  for (const top of tops) out.push(Math.max(top, (out.at(-1) ?? -Infinity) + room))
  for (let i = out.length - 1, limit = bottom; i >= 0 && out[i] > limit; i--, limit -= room) out[i] = limit
  return out
}

/** 1:45 am, in minutes since 7 pm. */
export const HANDOVER = 405
export const STEP = 30
/** Nobody's time off duty gets shorter than this. */
const SHORTEST = 180

/**
 * Who is off duty when, and who is up for which feed. Whoever goes first is off duty until just before the hand-over, and the other from just after it, once a feed that is going on is over.
 * @param {number} handover @returns {{ rest: [number, number], feeds: number[][] }[]|null} null if that would leave one of them too little.
 */
export function shareNight(handover) {
  const { feeds, from, to } = NIGHT
  const going = feeds.find(([at, length]) => at < handover && at + length + 10 > handover + 5)
  const rests = [[from, handover - 5], [going ? going[0] + going[1] + 10 : handover + 5, to]]
  if (rests.some(([start, end]) => end - start < SHORTEST)) return null
  return rests.map((rest) => ({ rest, feeds: feeds.filter(([at]) => at < rest[0] || at >= rest[1]) }))
}

/** A moment on the example night, which has no date of its own. */
export const onNight = (/** @type {number} */ minutes) => new Date(2026, 0, 1, 19).getTime() + minutes * MINUTE

/** "2½" */
export const halves = (/** @type {number} */ hours) => `${Math.floor(hours)}${hours % 1 ? '½' : ''}`

/** Everything the screens say, approved word for word; the Android app has the same. What the guide says is taken from guide.js. */
export const words = {
  name: 'A typical day', about: 'Example days at different ages, and sleep for the two of you',
  pages: { ages: 'All ages', one: 'One age', night: 'Sleep' },
  help: 'When to get help', how: 'How we know',
  firstDays: 'The first few days are different from all of these. Feeds can come every 1 to 3 hours, day and night. Go by your baby and your midwife, not by this.',
  asleep: 'Asleep', feeding: 'Feeding', awake: 'Awake', now: 'now',

  agesTitle: 'A typical day, as your baby grows', agesAbout: 'Made-up example days, built from typical figures. Babies vary a lot, and real days are messier.',
  hint: 'Tap an age to see more.', shares: 'Share of the example day', breastfeeds: 'Breastfeeds a day', early: '8–12 or more', later: '4–13',
  notes: ['First weeks: a very rough NHS guide. After that: the range in one study of 71 healthy breastfed babies aged 1 to 6 months. It isn’t a goal.', 'On formula there’s no set number. Follow your baby’s lead.'],

  shareCaption: 'Shares of this made-up day.',
  studies: {
    first: 'In studies, babies up to 2 months slept about 14½ hours in 24 on average. Most were somewhere between 9 and 20.',
    two: 'In studies, the average was about 14½ hours in 24 up to 2 months, and 13½ at about 3 months. Babies varied by many hours either way.',
    four: 'In studies, the average was about 13½ hours in 24 at about 3 months, and 13 at about 6 months. Babies varied by several hours either way.',
    six: 'In studies, the average was about 13 hours in 24. Most were somewhere between 9 and 17.',
  },
  hardToWake: 'If your baby is hard to wake, call 999.',
  bottles: 'Feeding times here are based on breastfed babies. We found no good figures for bottles.',

  beside: 'Next to your baby’s day', lastDay: 'Last 24 hours', yesterday: 'Yesterday', example: 'Example', yourBaby: 'Your baby',
  besideNote: 'The example is made up. Your baby’s day won’t match it, and doesn’t need to. Feed when your baby is hungry, not by this picture.',
  noSleep: (name) => `You don’t track sleep, so ${name}’s side shows feeds and nappies.`,
  nothing: 'Nothing logged yet',
  besideFirst: 'The example is a baby a few weeks old. In the first few days there are fewer nappies, and feeds can be closer together.',
  besideSix: 'Solid foods start at around 6 months. The example shows milk only.',
  worried: 'Worried about feeds or nappies?',

  nightTitle: 'Sleep, for the two of you', longest: 'The longest stretch at night', longestAbout: 'Averages from studies. Plenty of healthy babies sleep for less.',
  twoWays: 'The lower number is from movement sensors, which can count wriggling as waking. The higher one is from parents’ diaries, which miss wakings nobody noticed. For your own sleep, the diary number is closer, but many babies are well below it.',
  nhsStretch: 'The NHS says some babies sleep for 5 to 8 hours or longer at night at 3 to 6 months, but not all.',
  noNeed: ['No need to aim for long stretches', 'In the first few weeks, breastfed babies should have at least 8 to 12 feeds every 24 hours, as a very rough guide, and night feeds help build up milk. Some newborns are too sleepy to ask. If yours often goes more than 3 hours between feeds, or is hard to rouse for them, ask your midwife what to do. If your baby is hard to wake, call 999.'],
  safer: 'For every sleep, day and night: on their back, in their own clear cot or Moses basket, in the same room as you, for at least the first 6 months.', saferLink: 'Safer sleep on the NHS website',

  sharing: 'Sharing a night', sharingAbout: 'A made-up night in the first weeks, when the baby can have bottles. Taking turns can give each of you one longer rest.',
  feeds: 'Feeds', offDuty: 'Off duty', handover: 'Hand over at', earlier: 'Earlier', after: 'Later', swap: 'Swap who goes first',
  plan: 'Your baby decides when the feeds are, so use this as a starting point for your own plan.',
  sofa: 'Whoever is up: if you might doze off, don’t sit on a sofa or in an armchair with your baby. Put your baby down in their cot first.',
  breastfeeding: ['If one of you is breastfeeding',
    'This plan needs expressed milk or formula for the feeds you sleep through. In the early weeks, night feeds build up your milk, and bottles of formula can lower it, so talk to your midwife or health visitor first. Once breastfeeding is going well, your partner could give a bottle of expressed milk now and then.',
    'Until then, share it another way: your partner can bring the baby and settle them afterwards, then take over the early morning changing and dressing so you can go back to sleep.'],
  yourselves: ['Looking after yourselves', 'Try to sleep when your baby sleeps, even in the day. A friend or relative could watch the baby while you nap. If you can’t sleep even when your baby does, or feel tired all the time or low, talk to your GP or health visitor.'],
  yourselvesLink: 'Sleep and tiredness after having a baby (NHS)',

  measured: ['What’s measured and what’s made up',
    'The example days and the example night are made up. We built them so that sleep, feeding and nappies fit the figures below. Nobody measured these days, and no baby has to follow them.',
    'The hours of sleep, the longest stretches and the 4 to 13 breastfeeds were measured in studies. The 8 to 12 feeds and the nappy numbers are from NHS advice.',
    'A rough guide only, not medical advice. If your baby came early or has been unwell, go by what your own midwife or doctor told you.'],
  nhsPages: 'NHS pages', checked: 'We checked these in December 2026. They may have changed since, so tap one for the latest.', studiesPart: 'Studies and charities',
}

/** What the guide has a number for, with the rest of its line. The others are only the guide's line. */
export const bigNumbers = (age, isFirstWeek) => ({
  first: {
    feeds: ['8–12 or more', `breastfeeds every 24 hours, as a very rough guide. ${isFirstWeek ? 'On formula: small feeds, little and often.' : 'On formula: follow your baby’s lead.'}`],
    wet: ['6 or more', 'heavy, wet nappies every 24 hours, by day 5. Probably only 2 or 3 in the whole of the first 48 hours.'],
    poos: ['2 or more', 'soft, yellow ones a day if breastfed, from the fourth day. On formula, at least 1 a day.'],
  },
  two: { wet: ['6 or more', 'heavy, wet nappies every 24 hours.'] },
}[age.id] ?? {})

/** [title, address, when it was last reviewed] */
export const nhsPages = {
  SLEEP: ['Helping your baby to sleep', 'https://www.nhs.uk/baby/caring-for-a-newborn/helping-your-baby-to-sleep/', 'January 2025'],
  TIRED: ['Sleep and tiredness after having a baby', 'https://www.nhs.uk/baby/support-and-services/sleep-and-tiredness-after-having-a-baby/', 'August 2026'],
  SIDS: ['Sudden infant death syndrome (SIDS)', 'https://www.nhs.uk/baby/caring-for-a-newborn/sudden-infant-death-syndrome-sids/', 'November 2025'],
  FIRST_DAYS: ['Breastfeeding: the first few days', 'https://www.nhs.uk/baby/breastfeeding-and-bottle-feeding/breastfeeding/the-first-few-days/', 'September 2026'],
  COMBINE: ['How to combine breast and bottle feeding', 'https://www.nhs.uk/baby/breastfeeding-and-bottle-feeding/bottle-feeding/combine-breast-and-bottle/', 'March 2023'],
}

/** [what for, what it is, address] */
export const studies = [
  ['Longest stretch', '“Maturation of infant sleep during the first 6 months of life”, Gilchrist and others, 2025. A review of 35 studies, many of them small. Three of its four authors worked for Happiest Baby, a company that sells baby sleep products.', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC12075199/'],
  ['Hours of sleep in 24', '“Normal sleep patterns in infants and children”, Galland and others, 2012. A review of 34 studies.', 'https://pubmed.ncbi.nlm.nih.gov/21784676/'],
  ['Breastfeeds a day', 'Kent and others, 2006, 71 babies aged 1 to 6 months.', 'https://pubmed.ncbi.nlm.nih.gov/16510619/'],
  ['Breastfeeds a day', 'The 4 to 13 is given in Kent’s 2015 article.', 'https://www.infantjournal.co.uk/pdf/inf_063_cta.pdf'],
  ['Safer sleep', 'The Lullaby Trust.', 'https://www.lullabytrust.org.uk/baby-safety/safer-sleep-information/'],
]
