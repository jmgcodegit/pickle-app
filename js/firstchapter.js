/**
 * "Pickle 2026 Wrapped": what the log adds up to, for a smile. Every rule and every word of it is here, and the pages are drawn by js/ui/chapterpages.js. Exactly as in the Android app
 * (domain/FirstChapter.kt): test/wrapped/cases.json holds both to it. Pure, like domain.js. The plan is docs/plans/FIRST_CHAPTER.md.
 *
 * About tiredness and laundry. Never about worry, health, bodies, how the baby is fed, what is right, or who did more.
 *
 * @typedef {import('./format.js').Entry} Entry
 * @typedef {'OPENING'|'FEEDING'|'NAPPIES'|'HOUR'|'SLEEP'|'AWARDS'|'STYLE'|'POSTER'} Leaf
 * @typedef {{ top: string, question: string, answers: string[], right: number, yes: string, no: string }} Quiz  Asked before a page: three answers, in order, and the place of the true one.
 * @typedef {{ leaf: Leaf, top: string, big: string, under: string, words: string, quiz: Quiz|null, awards: { person: string, name: string, title: string }[],
 *   tiles: { number: string, label: string }[], hours: number[], best: number }} WrappedPage  From the top: a small line, something big, a line under it and a few words. Blank is
 *   nothing. `hours`: whole feeds by the hour in which they began, from midnight, and `best` the one with the most, or -1. An award's `person` is one of their ids, for their face.
 */
import { DAY, MINUTE, capital, dateOf, daysBetween, duration, isFeed, longDayName, momentOf } from './format.js'
import { summarise } from './domain.js'
import { records } from './stats.js'
import { sittings } from './sittings.js'
import { listed } from './people.js'

export const WRAPPED = 'Pickle 2026 Wrapped'
export const WRAPPED_CARD = 'What the first chapter came to, with a few laughs'
export const OUR_BABY = 'our baby'
export const SMALL_PRINT = 'Small print: awards go to whoever pressed the button. Whoever actually did the work knows who they are.'
export const SKIP_QUIZ = 'Just show me'
export const START_STORY = 'Let’s go'
export const TO_ANSWER = 'And the answer is…'
export const SHARE_PAGE = 'Share this one'
export const WHICH_NAME = 'What shall it say?'
export const NOT_SHARED = 'That didn’t work. The phone may be full.'

const opens = () => momentOf('2026-12-31')
const closes = () => momentOf('2027-01-16')
/** Whatever began at that moment, or later, isn't in it. */
export const wrappedEnd = closes

/** Before it there is no trace of it. While it is NOW, it opens by itself once and has a card. AFTER, it stays as it was, in the settings. @returns {'BEFORE'|'NOW'|'AFTER'} */
export const wrappedTime = (/** @type {number} */ now) => (now < opens() ? 'BEFORE' : now < closes() ? 'NOW' : 'AFTER')

/** Between 8 am and 9 pm, or somebody who is up in the night would get it. */
export const wrappedOpensItself = (/** @type {number} */ now) => wrappedTime(now) === 'NOW' && isIn([8, 20], new Date(now).getHours())

const isIn = ([from, to], hour) => (hour >= from && hour <= to) || (hour - 24 >= from && hour - 24 <= to)
const page = (leaf, top, big, more = {}) => ({ leaf, top, big, under: '', words: '', quiz: null, awards: [], tiles: [], hours: [], best: -1, ...more })

/**
 * The pages there is enough for, or none at all if the log doesn't cover a day yet. It counts from the beginning of the log to [now], but never past the window, and what was still going
 * on then as far as it had got. [baby] is the name in the log, or blank for OUR_BABY. [helped] are the ids of those who did something that isn't among the [entries]: they get an award
 * as well, and nothing says for what.
 * @param {Entry[]} entries @param {{ id: string, name: string, updatedAt?: number }[]} people @param {number} now @returns {WrappedPage[]}
 */
export function firstChapter(entries, people, now, { baby = '', born = null, helped = new Set() } = {}) {
  const until = Math.min(now, closes() - 1)
  const log = entries.filter((e) => e.start <= until).map((e) => asOf(e, until))
  const began = log.filter((e) => e.kind !== 'NOTE').reduce((first, e) => Math.min(first, e.start), Infinity)
  if (until - began < DAY || began === Infinity) return []

  const sum = summarise(log, { from: -Infinity, to: until + 1 }, until)
  const today = dateOf(until)
  const firstDay = dateOf(began)
  const days = Math.max(daysBetween(born && born <= firstDay ? born : firstDay, today), 1)
  const said = capital(baby.trim() || OUR_BABY)
  const whose = said.endsWith('s') ? `${said}’` : `${said}’s`
  const hours = Array(24).fill(0)
  for (const feed of sittings(log)) hours[new Date(feed.start).getHours()]++

  const numbers = [feeding(sum, said), nappies(log), sum.feeds >= 10 && favourite(hours, whose), sleep(records(log, until).longestSleep, today)].filter(Boolean)
  if (!numbers.length) return []
  // Each question has another line above it, and other words after it.
  let asked = 0
  const pages = numbers.map((it) => {
    if (!it.quiz) return it
    const i = asked++
    return { ...it, quiz: { ...it.quiz, top: GUESS[i % GUESS.length], yes: YES[(days + i) % YES.length], no: NO[(days + i) % NO.length] } }
  })

  const opening = `The very first chapter. ${of(
    days,
    `${count(days, 'day')}, very little sleep and not one dry muslin.`,
    `${count(days, 'day')}, one small person and a great deal of laundry.`,
    `${count(days, 'day')} that felt like one long Tuesday.`,
    `${count(days, 'day')}, a lot of tiny outfits, and most of them in the wash.`,
  )}`
  const awards = awardsOf(log, people, helped)
  const on = (leaf) => pages.find((it) => it.leaf === leaf)
  const tile = (it, label) => it && { number: it.big, label: label ?? it.under }
  const tiles = [
    sum.feeds >= FEW && { number: grouped(sum.feeds), label: 'feeds' }, on('FEEDING')?.under === 'bottles' && sum.bottleMl >= 1 ? { number: `${grouped(whole(sum.bottleMl + 0.5, 1))} ml`, label: 'by bottle' } : tile(on('FEEDING')), tile(on('NAPPIES')), tile(on('SLEEP'), 'longest sleep'), tile(on('HOUR'), 'favourite hour'),
    { number: grouped(days), label: days === 1 ? 'day of love' : 'days of love' },
  ].filter(Boolean)
  return [
    page('OPENING', 'It’s here', WRAPPED, { words: opening }), ...pages,
    awards.length && page('AWARDS', of(awards.length, 'It takes a herd', 'Every herd has its hero', 'The envelope, please', 'A round of applause, but a quiet one'),
      awards.length === 1 ? 'And the award goes to…' : 'And the awards go to…', { words: SMALL_PRINT, awards }),
    sum.feeds >= 10 && style(hours, sum.feeds, whose),
    page('POSTER', WRAPPED, of(days, 'What a herd.', 'What a team.', 'And that was only the start.', 'Look what you did.'), { tiles }),
  ].filter(Boolean)
}

/** As it stood [at] that moment: what was over later was still going on. */
const asOf = (e, at) => ({ ...e, end: e.end != null && e.end <= at ? e.end : null, segments: e.segments.filter((it) => it.start <= at).map((it) => ({ ...it, end: it.end != null && it.end <= at ? it.end : null })) })

/** Fewer than this is no page. */
const FEW = 3

/** The one that [number] falls on: the same on every phone, and another one when the number has grown. */
const of = (number, ...versions) => versions[number % versions.length]
/** "1,284". */
const grouped = (number) => String(number).replace(/\B(?=(\d{3})+$)/g, ',')
const count = (number, what) => `${grouped(number)} ${what}${number === 1 ? '' : 's'}`
const times = (number) => (number === 2 ? 'twice' : `${grouped(number)} times`)
const whole = (number, by) => Math.floor(number / by)

// ---- Minutes, or bottles if there were more feeds with a bottle than without. In the same tone. ----

function feeding(sum, said) {
  const minutes = whole(sum.breastMillis, MINUTE)
  if (minutes >= 60 && (sum.breastfeeds * 2 >= sum.feeds || sum.bottleParts < FEW)) {
    const words = (minutes >= 120 ? `That’s ${grouped(whole(minutes, 60))} hours. ` : 'That’s over an hour. ') + of(
      minutes,
      `You could have watched The Snowman ${times(whole(minutes, 26))}. ${said} preferred the milk.`,
      minutes >= 180 ? `Or ${grouped(whole(minutes, 90))} football matches, without a single half-time.` : 'All of it sitting down, and somehow none of it a rest.',
      `In 4 minutes you can boil an egg. That would have been ${grouped(whole(minutes, 4))} eggs, and nobody had a free hand for one.`,
      'The tea went cold very early on.',
    )
    return page('FEEDING', 'Together, you spent', grouped(minutes), {
      under: 'minutes feeding', words: words + (sum.bottleParts > 0 ? ` Plus ${count(sum.bottleParts, 'bottle')}.` : ''), quiz: numberQuiz('How many minutes of feeding was it?', minutes, grouped),
    })
  }
  if (sum.bottleParts < FEW) return null
  const ml = whole(sum.bottleMl + 0.5, 1)
  const words = (ml === 0 ? '' : `That’s ${sum.bottlesWithoutAmount > 0 ? 'at least ' : ''}${grouped(ml)} ml. `) + of(
    sum.bottleParts,
    `${said} sends compliments to the kitchen.`,
    'Every single one was room service.',
    ml >= 500 ? `A big mug of tea is 250 ml, so that would have been ${grouped(whole(ml, 250))} of those. Yours went cold.` : 'The tea went cold very early on.',
    'The kettle has asked for a day off.',
  )
  return page('FEEDING', 'Together, you got through', grouped(sum.bottleParts), {
    under: 'bottles', words: words + (minutes > 0 ? ` Plus ${count(minutes, 'minute')} of breastfeeding.` : ''), quiz: numberQuiz('How many bottles was it?', sum.bottleParts, grouped),
  })
}

function nappies(log) {
  const all = log.filter((e) => e.kind === 'NAPPY')
  if (all.length < FEW) return null
  const [wet, dirty, both, none] = [[true, false], [false, true], [true, true], [false, false]].map(([wet, dirty]) => all.filter((e) => e.wet === wet && e.dirty === dirty).length)
  const kinds = [wet > 0 && `${grouped(wet)} wet`, dirty > 0 && `${grouped(dirty)} dirty`, both > 0 && `${grouped(both)} that couldn’t decide`, none > 0 && count(none, 'false alarm')].filter(Boolean)
  const words = `${kinds.length > 1 ? listed(kinds, 4) : `Every one of them ${wet > 0 ? 'wet' : dirty > 0 ? 'dirty' : both > 0 ? 'both wet and dirty' : 'a false alarm'}`}. ${of(
    all.length,
    'The washing machine has asked for a holiday.',
    `At 2 minutes a change, that’s ${duration(all.length * 2 * MINUTE)} of your very best small talk.`,
    'You’re basically professionals now.',
    'The bin would rather not talk about it.',
  )}`
  return page('NAPPIES', 'And then there were the', grouped(all.length), { under: 'nappies', words, quiz: numberQuiz('How many nappies did it take?', all.length, grouped) })
}

/** From one hour to another, both included. -1 is 11 at night. */
const PARTS = { NIGHT: [-1, 4], MORNING: [5, 11], AFTERNOON: [12, 17], EVENING: [18, 22] }
const partOf = (hour) => Object.keys(PARTS).find((it) => isIn(PARTS[it], hour))

const hourName = (hour) => (hour === 0 ? 'Midnight' : hour === 12 ? 'Noon' : `${((hour + 11) % 12) + 1}\u00A0${hour < 12 ? 'am' : 'pm'}`)

/** "between 3 and 4 in the morning". */
function between(hour) {
  switch (hour) {
    case 0: return 'between midnight and 1 in the morning'
    case 11: return 'between 11 in the morning and noon'
    case 12: return 'between noon and 1 in the afternoon'
    case 23: return 'between 11 at night and midnight'
    default: return `between ${((hour + 11) % 12) + 1} and ${(hour % 12) + 1} ${hour < 12 ? 'in the morning' : hour < 18 ? 'in the afternoon' : hour < 21 ? 'in the evening' : 'at night'}`
  }
}

const FAVOURITES = {
  NIGHT: [
    ['Naturally.', 'Somewhere an owl was impressed.'], ['Obviously.', 'The world was asleep. You were magnificent.'],
    ['When else?', 'No queue, no bookings, excellent service.'], ['Of course it is.', 'Even the light in the fridge looked tired.'],
  ],
  MORNING: [
    ['Rise and shine.', 'Somebody has to wake the birds.'], ['Breakfast is served.', 'Yours was a biscuit, eaten standing up.'],
    ['Bright and early.', 'The day had plans. They were changed.'], ['Good morning.', 'Pyjamas are perfectly good daywear.'],
  ],
  AFTERNOON: [
    ['How civilised.', 'Just when you had sat down.'], ['Time for tea.', 'Yours is still in the microwave.'],
    ['Lunch, but longer.', 'The washing can wait. It always does.'], ['Right on time.', 'There was going to be a nap. It was a lovely idea.'],
  ],
  EVENING: [
    ['Dinner for one.', 'Yours was on the table, going cold.'], ['Prime time.', 'Nobody knows how that film ended.'],
    ['A table for two.', 'The evening was young. You felt less so.'], ['Just as you sat down.', 'It is a gift, that sort of timing.'],
  ],
}

function favourite(hours, whose) {
  const most = Math.max(...hours)
  if (most < 2) return null
  const hour = hours.indexOf(most)
  const [under, words] = of(most, ...FAVOURITES[partOf(hour)])
  return page('HOUR', `${whose} favourite time to eat`, hourName(hour), { under, words: `${most} feeds ${between(hour)}. ${words}`, quiz: hourQuiz(hours, hour, whose), hours, best: hour })
}

const ending = (date) => (date >= 11 && date <= 13 ? 'th' : { 1: 'st', 2: 'nd', 3: 'rd' }[date % 10] ?? 'th')

function sleep(longest, today) {
  const minutes = longest ? whole(longest.end - longest.start, MINUTE) : 0
  if (minutes < 30) return null
  const day = dateOf(longest.start)
  const date = Number(day.slice(8))
  return page('SLEEP', 'The longest sleep', duration(minutes * MINUTE), {
    // Within four weeks a day of the month says which one it was.
    under: daysBetween(day, today) < 28 ? `on the ${date}${ending(date)}` : `on ${longDayName(day).replace(/^\S+ /, '')}`,
    words: of(
      minutes,
      'Long enough to make a cup of tea, start a film and begin a sentence. You finished one of them.',
      'The whole house went on tiptoe, apart from that one floorboard.',
      'Nobody moved. Nobody spoke. Nobody dared to boil the kettle.',
      minutes >= 52 ? `You could have watched The Snowman ${times(whole(minutes, 26))}, with the sound off.` : 'You could have watched The Snowman, with the sound off.',
      'A round of applause, please. A very, very quiet one.',
    ),
    quiz: numberQuiz('How long was the longest sleep?', minutes, (it) => duration(it * MINUTE)),
  })
}

// ---- The questions ----

const GUESS = ['Take a guess', 'No peeking', 'Quick, before the next feed', 'Last one, hand on the buzzer']
const YES = ['Correct! Somebody has been paying attention.', 'Yes! Have a biscuit. Have two.', 'Spot on, and on this little sleep.', 'Right! The elephants are impressed.', 'Correct! And with one hand, too.']
const NO = ['Not quite, but said with great confidence.', 'Not this time. You were probably holding something wet.', 'Not quite. It was all a bit of a blur, wasn’t it?', 'Not this time. The elephants won’t tell.', 'Not quite. Have a biscuit anyway.']

/** The wrong ones, in per cent of the right one: both more, one of each, or both less. Never within 15 % of it, also when they are rounded. */
const APART = [[130, 165], [72, 135], [55, 76]]

function numberQuiz(question, number, words) {
  const answers = [number, ...APART[number % 3].map((it) => whole(number * it + 50, 100))].sort((a, b) => a - b)
  return { top: '', question, answers: answers.map(words), right: answers.indexOf(number), yes: '', no: '' }
}

const AWAY = [5, 19, 9, 15, 12, 7, 17]

/** The others are at least three hours from it and from each other, and none had as many. Null if there aren't two. */
function hourQuiz(hours, right, whose) {
  const answers = [right]
  for (let i = 0; i < AWAY.length && answers.length < 3; i++) {
    const hour = (right + AWAY[(right + i) % AWAY.length]) % 24
    if (hours[hour] < hours[right] && answers.every((it) => { const apart = (hour - it + 24) % 24; return apart >= 3 && apart <= 21 })) answers.push(hour)
  }
  if (answers.length < 3) return null
  answers.sort((a, b) => a - b)
  return { top: '', question: `When is ${whose === 'Our baby’s' ? 'our baby’s' : whose} favourite time to eat?`, answers: answers.map(hourName), right: answers.indexOf(right), yes: '', no: '' }
}

/** On the last page. Null if nobody guessed. @returns {{ text: string, title: string }|null} */
export const guessed = (/** @type {number} */ right, /** @type {number} */ all) => (all === 0 ? null : {
  text: `You guessed ${right} of ${all}`,
  title: right === all ? 'Certified Pickle expert' : right * 3 >= all * 2 ? 'Very nearly awake' : right * 2 >= all ? 'Good instincts, little sleep' : right > 0 ? 'Guessed with one eye open' : 'Clearly asleep at the time',
})

// ---- The awards. By what somebody did most of all that they did themselves: nothing says how much, or who did more. ----

const PRIZES = [
  ['Milk Bar of the Year', (e) => isFeed(e)], ['Lord of the Nappies', (e) => e.kind === 'NAPPY'], ['Keeper of the Shush', (e) => e.kind === 'SLEEP'],
  ['Night Shift Manager', (_, hour) => isIn(PARTS.NIGHT, hour)], ['Early Bird of the Year', (_, hour) => hour >= 5 && hour <= 8],
]
/** For whoever is left. They go to anybody, so that having one says nothing. */
const OTHERS = [
  'Best Supporting Cuddler', 'Services to Biscuits', 'Hero of the Laundry Basket', 'Outstanding Pyjamas', 'Best Use of One Hand', 'The Golden Muslin',
  'Lifetime Achievement in Humming', 'Minister for Tea', 'Best Dressing Gown', 'Champion of the Lost Sock', 'Excellence in Tiptoeing', 'The Order of the Soft Blanket',
]

const order = (a, b) => (a < b ? -1 : a > b ? 1 : 0)

function awardsOf(log, people, helped) {
  // Everyone who goes by the same name is one person, with all the phones they have had.
  const same = Map.groupBy(people.filter((it) => it.name.trim()).sort((a, b) => order(a.id, b.id)), (it) => it.name.trim().toLowerCase())
  const herd = [...same.values()].flatMap((phones) => {
    const ids = phones.map((it) => it.id)
    const theirs = log.filter((e) => ids.includes(e.addedBy))
    if (!theirs.length && !ids.some((it) => helped.has(it))) return []
    const counted = theirs.filter((e) => e.kind !== 'NOTE').map((e) => [e, new Date(e.start).getHours()])
    const name = phones.reduce((a, b) => ((b.updatedAt ?? 0) > (a.updatedAt ?? 0) ? b : a)).name.trim()
    return [{ id: ids[0], name, all: counted.length, each: PRIZES.map(([, fits]) => counted.filter(([e, hour]) => fits(e, hour)).length) }]
  }).sort((a, b) => order(a.name.toLowerCase(), b.name.toLowerCase()) || order(a.id, b.id))
  const given = new Map()
  const left = new Set(PRIZES.keys())
  for (;;) {
    let best = null
    for (const who of herd) for (const prize of given.has(who) ? [] : [...left].sort((a, b) => a - b)) {
      // A part of all their own, a quarter at least. The 5 keeps somebody's only bottle from being "all of it" before anybody else's.
      if (!who.all || who.each[prize] * 4 < who.all) continue
      const next = { who, prize, part: who.each[prize], all: who.all + 5 }
      if (!best || next.part * best.all > best.part * next.all) best = next
    }
    if (!best) break
    given.set(best.who, PRIZES[best.prize][0])
    left.delete(best.prize)
  }
  let next = 0
  const other = () => { const i = next++; return OTHERS[i % OTHERS.length] + (i < OTHERS.length ? '' : `, take ${whole(i, OTHERS.length) + 1}`) }
  return herd.map((one) => ({ person: one.id, name: one.name, title: given.get(one) ?? other() }))
}

const STYLES = {
  NIGHT: ['The Midnight Snacker', 'Small plates, and best enjoyed when everyone else is in bed.', 'Keeps the kitchen open late and never looks at the bill.',
    'Knows that the best tables are free after midnight.', 'Why wait for breakfast when there is a perfectly good 2 am?'],
  MORNING: ['The Breakfast Regular', 'Up with the lark, and has a few words for the lark.', 'First through the door. The usual, please.', 'Likes to order before the toast is done.', 'Has breakfast. Then has second breakfast.'],
  AFTERNOON: ['The Long Luncher', 'Lunch begins at noon and is over when it is over.', 'Makes no other plans after twelve.', 'Stays for tea, and possibly for supper.', 'Treats every afternoon as a buffet.'],
  EVENING: ['The Supper Club', 'Dresses for dinner, then needs another outfit.', 'Dinner first, conversation later. Much later.', 'Saves the best appetite for when yours is on the table.', 'An evening person, with an evening menu.'],
  ANY: ['The All-Day Diner', 'Open all hours, no booking needed.', 'Breakfast, lunch and dinner, in no particular order.', 'Doesn’t believe in mealtimes. Believes in meals.', 'It is always teatime somewhere.'],
}

/** The part of the day with a quarter more than it would have if every hour had the same, the most of them if there are two. */
function style(hours, feeds, whose) {
  let best = { name: 'ANY', here: 0, long: 1 }
  for (const [name, part] of Object.entries(PARTS)) {
    const here = hours.reduce((sum, it, hour) => sum + (isIn(part, hour) ? it : 0), 0)
    const long = part[1] - part[0] + 1
    if (here * 24 * 4 >= feeds * long * 5 && here * best.long > best.here * long) best = { name, here, long }
  }
  const [title, ...words] = STYLES[best.name]
  return page('STYLE', `${whose} eating style`, title, { words: of(feeds, ...words) })
}
