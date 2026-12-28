/**
 * Kind words for tired parents: a message for the first screen, and the page behind it. Nothing here leaves the phone.
 *
 * Which are said depends on the baby's age, the time of day, and what the parents did. They are never about how the baby is: the log can't know,
 * and nothing here may keep anyone from asking for help. The rules are those of the Android app's domain/Comfort.kt.
 *
 * The words are those of web/test/comfort.json, the one source for both apps. Change them there, and here to match: the tests compare the two.
 *
 * @typedef {import('./format.js').Entry} Entry
 * @typedef {{ id: string, fromDays: number, toDays: number, when: 'any'|'day'|'night', needs: string|null, text: string, source: string|null }} Message
 *   Its days are days of life, both included. `source` is the page it was checked against.
 * @typedef {{ id: string, fromDays: number, toDays: number, title: string, text: string[], links: { text: string, url: string }[], sources: { title: string, url: string }[] }} Part
 *   `links` stand in plain sight, `sources` in the closed row at the end.
 * @typedef {{ day: number|null, night: boolean, turn: number, feeds: number, nightFeed: boolean, wet: number, dirty: number }} Efforts
 * @typedef {{ shown: [string, number][], away: string|null }} Memory What this phone has shown, and in which turn, newest last.
 */
import { DAY, HOUR, addDays, dateOf, dayOfLife, daysBetween, isFeed, isRunning, momentOf } from './domain.js'
import { SITTINGS_LOOK_BACK, sittings } from './sittings.js'

/** `toDays` of what is for any age. */
const ANY_AGE = 9999
const SIX_WEEKS = 42
const TURNS_A_DAY = 6
/** The same words don't come back within two days. */
const REST = 2 * TURNS_A_DAY + 1

export const pageTitle = "A helping hand"

/** What a choice goes by. Null before the birth. @param {Entry[]} entries @param {string|null} born @param {number} now @returns {Efforts|null} */
export function effortsOf(entries, born, now) {
  const today = dateOf(now)
  const day = dayOfLife({ name: '', born }, today)
  if (day === null && born) return null
  const hour = new Date(now).getHours()
  const night = hour >= 22 || hour < 6
  const dusk = momentOf(hour < 6 ? addDays(today, -1) : today, '22:00')
  const latest = entries.filter((it) => it.start <= now && it.start > now - DAY)
  const feeds = latest.filter(isFeed)
  return {
    day, night, turn: (day ?? daysBetween('1970-01-01', today)) * TURNS_A_DAY + Math.floor(hour / (24 / TURNS_A_DAY)), feeds: sittings(entries.filter((it) => it.start <= now && it.start > now - DAY - SITTINGS_LOOK_BACK)).filter((it) => it.start > now - DAY).length,
    // Within the hour, or it would tell someone who is up for the next one to close their eyes.
    nightFeed: night && !feeds.some(isRunning) && feeds.some((it) => it.start >= dusk && (it.end ?? it.start) > now - HOUR),
    wet: latest.filter((it) => it.wet).length, dirty: latest.filter((it) => it.dirty).length,
  }
}

const isPastSixWeeks = (day) => day !== null && day >= SIX_WEEKS
const enoughFeeds = ({ feeds }) => feeds >= 8
/** Six wet ones, and in the first six weeks two dirty ones: the most the guide asks for at each age. Praise for fewer could sound as if they were enough. */
const enoughNappies = ({ day, wet, dirty }) => wet >= 6 && (isPastSixWeeks(day) || dirty >= 2)
/** While parents may be waiting for a poo, nothing makes light of nappies. */
const isWaitingForPoo = ({ day, dirty }) => !isPastSixWeeks(day) && dirty === 0
const isAboutNappies = (it) => it.needs === 'nappies' || /\b(napp(y|ies)|poos?|pooed|pooing)\b/i.test(it.text)
const onDay = (it) => ({ day }) => day === it

/** What must have happened. One that isn't known here never has. */
const NEEDS = { feeds8: enoughFeeds, nappies: enoughNappies, nightfeed: ({ nightFeed }) => nightFeed, day7: onDay(7), day14: onDay(14), day30: onDay(30), day100: onDay(100) }
/** These soon pass, so they don't wait for their turn. */
const isSpecial = (it) => /^(nightfeed|day\d+)$/.test(it?.needs ?? '')

/** @param {Message} it @param {Efforts} efforts */
export const fits = (it, efforts) =>
  (efforts.day === null ? it.fromDays === 0 && it.toDays === ANY_AGE : efforts.day >= it.fromDays && efforts.day <= it.toDays)
  && (it.when === 'any' || (it.when === 'night') === efforts.night)
  && (!it.text.includes('{n}') || enoughFeeds(efforts)) && !(isAboutNappies(it) && isWaitingForPoo(efforts))
  && (!it.needs || Boolean(NEEDS[it.needs]?.(efforts)))

/** Either way round, for a phone whose clock was wrong for a while. */
const near = (turn, other) => Math.abs(turn - other) < REST

/** Night begins and ends in the middle of a turn, and has words of its own. */
const slotOf = ({ turn, night }) => `${turn}${night ? 'n' : 'd'}`

export const noMemory = /** @type {Memory} */ ({ shown: [], away: null })
/** After [it] has really been seen. @returns {Memory} */
export const remembering = (memory, it, { turn }) => ({ ...memory, shown: [...memory.shown.filter(([id, at]) => id !== it.id && near(turn, at)), [it.id, turn]] })
/** Put away until the next one. @returns {Memory} */
export const puttingAway = (memory, efforts) => ({ ...memory, away: slotOf(efforts) })
export const isAway = (memory, efforts) => memory.away === slotOf(efforts)

/**
 * The message for this moment. It stays for its turn of four hours as long as it is still true. Turns go through those that fit in their order,
 * past any that this phone showed in the last two days, unless there is nothing else.
 * @param {Efforts} efforts @param {Memory} memory @returns {Message|null}
 */
export function kindWord(efforts, memory = noMemory, list = messages) {
  const fitting = list.filter((it) => fits(it, efforts))
  if (!fitting.length) return null
  const shownAt = new Map(memory.shown)
  const rested = (it) => !shownAt.has(it.id) || !near(efforts.turn, shownAt.get(it.id))
  // Newest first, in case night fell or something special came in this turn.
  const still = memory.shown.filter(([, at]) => at === efforts.turn).reverse().map(([id]) => fitting.find((it) => it.id === id)).find(Boolean)
  const special = !isSpecial(still) && fitting.find((it) => isSpecial(it) && rested(it))
  if (special || still) return special || still
  const first = efforts.turn % fitting.length
  return [...fitting.slice(first), ...fitting.slice(0, first)].find(rested) ?? fitting.reduce((a, b) => (shownAt.get(b.id) < shownAt.get(a.id) ? b : a))
}

const NUMBERS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve']

/** The words with {n} as the feeds of the last 24 hours, and {name}. */
export const said = (text, feeds, name) => text.replace(/\{(n|name)\}/g, (_, what, at) => {
  const filling = what === 'n' ? NUMBERS[feeds] ?? String(feeds) : name?.trim() || 'your baby'
  return /(^|[.?])\s*$/.test(text.slice(0, at)) ? filling.charAt(0).toUpperCase() + filling.slice(1) : filling
})

/** The page's parts for this age. Without a birth date it's most likely early days, and those parts say the most about when to get help. */
export const pageFor = (/** @type {number|null} */ day) => page.filter((it) => (day ?? 0) >= it.fromDays && (day ?? 0) <= it.toDays)

// <words>
/** In an order that keeps like from following like. @type {Message[]} */
export const messages = [
  { id: "night-turned-up", fromDays: 0, toDays: 9999, when: "night", needs: null, text: "You turned up again. That's what love looks like at this hour.", source: null },
  { id: "night-badge", fromDays: 90, toDays: 365, when: "night", needs: null, text: "Months of night shifts. You've earned a badge by now.", source: null },
  { id: "one-week", fromDays: 7, toDays: 7, when: "day", needs: "day7", text: "One whole week! Cake is strongly advised.", source: null },
  { id: "night-feed-winner", fromDays: 0, toDays: 9999, when: "night", needs: "nightfeed", text: "Nicely done. Baby in the cot, you in bed, everyone's a winner.", source: null },
  { id: "loyal-fan", fromDays: 0, toDays: 9999, when: "day", needs: null, text: "Go on, sing something. You've got one very loyal fan.", source: null },
  { id: "best-cuddler", fromDays: 0, toDays: 9999, when: "day", needs: null, text: "Officially the best cuddler {name} has ever met.", source: null },
  { id: "two-weeks", fromDays: 14, toDays: 14, when: "day", needs: "day14", text: "Two weeks! You're practically professionals.", source: null },
  { id: "favourite-song", fromDays: 2, toDays: 182, when: "day", needs: null, text: "Your voice is {name}'s favourite song.", source: null },
  { id: "fingers-toes", fromDays: 0, toDays: 13, when: "day", needs: null, text: "Tiny fingers, tiny toes, very proud parents.", source: null },
  { id: "adventure", fromDays: 21, toDays: 182, when: "day", needs: null, text: "Adventure time: pram, coats, once round the block.", source: null },
  { id: "night-owl", fromDays: 0, toDays: 9999, when: "night", needs: null, text: "Hello, night owl. You're doing brilliantly.", source: null },
  { id: "night-same-moon", fromDays: 0, toDays: 9999, when: "night", needs: null, text: "Same moon, same baby, same amazing you.", source: null },
  { id: "welcome", fromDays: 0, toDays: 3, when: "day", needs: null, text: "Welcome to the world, {name}. And welcome to the club, you two.", source: null },
  { id: "cold-tea", fromDays: 0, toDays: 9999, when: "day", needs: null, text: "There's a cold cup of tea somewhere with your name on it. Treat yourself to a hot one.", source: null },
  { id: "night-moon-club", fromDays: 0, toDays: 9999, when: "night", needs: null, text: "Just you, {name} and the moon. Quite a nice little club.", source: null },
  { id: "night-feed-high-five", fromDays: 0, toDays: 9999, when: "night", needs: "nightfeed", text: "Another night feed done. High five, very quietly.", source: null },
  { id: "feeds-cafe", fromDays: 0, toDays: 13, when: "day", needs: "feeds8", text: "You're running the best little café in town. Open all hours, too.", source: null },
  { id: "expert", fromDays: 56, toDays: 9999, when: "day", needs: null, text: "You know {name} better than anyone on the planet. Expert status!", source: null },
  { id: "feeds-milk-bar", fromDays: 3, toDays: 60, when: "day", needs: "feeds8", text: "Another busy day at the milk bar. The staff are wonderful.", source: null },
  { id: "first-week-you", fromDays: 63, toDays: 365, when: "day", needs: null, text: "First-week you would be so impressed with you now.", source: null },
  { id: "what-a-team", fromDays: 0, toDays: 9999, when: "day", needs: null, text: "High five! What a team you are.", source: null },
  { id: "plot-twist", fromDays: 0, toDays: 9999, when: "day", needs: null, text: "Plot twist: you're really good at this.", source: null },
  { id: "new-dance", fromDays: 0, toDays: 182, when: "day", needs: null, text: "Rock, sway, hum, repeat. You've invented a whole new dance.", source: null },
  { id: "staring", fromDays: 0, toDays: 27, when: "day", needs: null, text: "All that gazing at {name}? Completely allowed. Carry on.", source: null },
  { id: "making-it-up", fromDays: 0, toDays: 9999, when: "day", needs: null, text: "You're making it up as you go along. So is every parent. You're brilliant at it.", source: null },
  { id: "silly-song", fromDays: 5, toDays: 182, when: "day", needs: null, text: "A wander, a wobble, a silly song. You've got more tricks than you think.", source: null },
  { id: "night-no-clocks", fromDays: 0, toDays: 182, when: "night", needs: null, text: "Babies don't do clocks. You're being very kind about it.", source: null },
  { id: "visitors-cake", fromDays: 0, toDays: 20, when: "day", needs: null, text: "Visitors bring cake. That's the rule.", source: null },
  { id: "nappies-clap", fromDays: 0, toDays: 9999, when: "day", needs: "nappies", text: "All those nappies, and nobody clapped. Clap, clap, clap!", source: null },
  { id: "night-members", fromDays: 0, toDays: 9999, when: "night", needs: null, text: "Welcome to the night club. Members are tired, lovely and rather brave.", source: null },
  { id: "night-tag", fromDays: 0, toDays: 9999, when: "night", needs: null, text: "Tag! It's fine to wake the other grown-up.", source: null },
  { id: "night-first", fromDays: 0, toDays: 5, when: "night", needs: null, text: "First nights together. Strange, sleepy and a little bit magic.", source: null },
  { id: "made-a-person", fromDays: 0, toDays: 13, when: "day", needs: null, text: "There's a whole new person in the world, and you did that. Wow.", source: null },
  { id: "night-natural", fromDays: 0, toDays: 9999, when: "night", needs: null, text: "Softest voice, slowest sway. You're a natural.", source: null },
  { id: "night-stars", fromDays: 0, toDays: 9999, when: "night", needs: null, text: "The stars are out, and so are you. They're in good company.", source: null },
  { id: "night-snack", fromDays: 0, toDays: 9999, when: "night", needs: null, text: "Any snack within reach is yours. Night rules.", source: null },
  { id: "night-wave", fromDays: 0, toDays: 9999, when: "night", needs: null, text: "Somewhere, another parent is up in odd socks too. Give them a wave.", source: null },
  { id: "try-not-to-melt", fromDays: 91, toDays: 365, when: "day", needs: null, text: "Find a photo from the first week. Go on. Then try not to melt.", source: null },
  { id: "night-superstar", fromDays: 0, toDays: 9999, when: "night", needs: null, text: "Night shift superstar. The day shift has no idea.", source: null },
  { id: "still-a-banger", fromDays: 120, toDays: 9999, when: "day", needs: null, text: "You've sung that song four hundred times. Still a banger.", source: null },
  { id: "hundred-days", fromDays: 100, toDays: 100, when: "day", needs: "day100", text: "One hundred days! Balloons, please.", source: null },
  { id: "one-hand", fromDays: 3, toDays: 41, when: "day", needs: null, text: "New skill unlocked: doing everything with one hand.", source: null },
  { id: "one-month", fromDays: 30, toDays: 30, when: "day", needs: "day30", text: "One month! Thirty days of being brilliant.", source: null },
  { id: "new-tricks", fromDays: 91, toDays: 365, when: "day", needs: null, text: "New week, new tricks. That goes for the grown-ups too.", source: null },
  { id: "to-do-list", fromDays: 0, toDays: 9999, when: "day", needs: null, text: "Today's to-do list: love the baby. Done! Everything else is a bonus.", source: null },
  { id: "washing-can-wait", fromDays: 0, toDays: 9999, when: "day", needs: null, text: "The washing can wait. Cuddles can't.", source: null },
  { id: "take-the-photo", fromDays: 0, toDays: 9999, when: "day", needs: null, text: "Take the photo, messy hair and all. You'll love it one day.", source: null },
  { id: "night-tell-the-tale", fromDays: 0, toDays: 9999, when: "night", needs: null, text: "One day you'll tell {name} about these nights. With sound effects.", source: null },
  { id: "got-each-other", fromDays: 0, toDays: 9999, when: "day", needs: null, text: "You've got this. And when you haven't, you've got each other.", source: null },
  { id: "whole-world", fromDays: 0, toDays: 3, when: "day", needs: null, text: "You've only just met, and you're already somebody's whole world.", source: null },
  { id: "squeeze", fromDays: 2, toDays: 62, when: "day", needs: null, text: "Give your partner a squeeze. You're both amazing, and you both deserve a nap.", source: null },
  { id: "disco", fromDays: 0, toDays: 9999, when: "day", needs: null, text: "Put your favourite song on. Living room discos count as parenting.", source: null },
  { id: "feeds-service", fromDays: 0, toDays: 9999, when: "day", needs: "feeds8", text: "{n} feeds since this time yesterday. Five-star service.", source: null },
  { id: "someones-favourite", fromDays: 0, toDays: 9999, when: "day", needs: null, text: "You're someone's favourite person in the whole world. No pressure.", source: null },
  { id: "night-feeds-crown", fromDays: 0, toDays: 9999, when: "night", needs: "feeds8", text: "{n} feeds in 24 hours. Somebody fetch this parent a crown.", source: null },
  { id: "just-for-you", fromDays: 56, toDays: 9999, when: "day", needs: null, text: "Something just for you today: a bath, a film, an entire sandwich.", source: null },
  { id: "night-tiny-tummy", fromDays: 0, toDays: 41, when: "night", needs: null, text: "Tiny tummy, big opinions about the time.", source: null },
  { id: "weeks-of-love", fromDays: 35, toDays: 120, when: "day", needs: null, text: "That's weeks of love, one cuddle at a time. You're amazing.", source: null },
  { id: "baby-texts", fromDays: 0, toDays: 90, when: "day", needs: null, text: "Crying is how babies send a text. You're getting better at reading them every day.", source: null },
  { id: "big-lungs", fromDays: 0, toDays: 9999, when: "day", needs: null, text: "Big lungs, big personality. And a wonderfully patient parent.", source: null },
  { id: "night-toast", fromDays: 0, toDays: 9999, when: "night", needs: null, text: "Everything looks better after toast. Toast is coming.", source: null },
  { id: "best-bit", fromDays: 11, toDays: 182, when: "day", needs: null, text: "Swap stories tonight: best bit, worst bit, funniest bit.", source: null },
  { id: "all-tears", fromDays: 0, toDays: 41, when: "day", needs: null, text: "Happy tears, tired tears, no-idea-why tears. All welcome here.", source: null },
  { id: "pyjamas", fromDays: 0, toDays: 9999, when: "day", needs: null, text: "Pyjamas all day? That's not giving up. That's the uniform.", source: null },
  { id: "no-manual", fromDays: 0, toDays: 20, when: "day", needs: null, text: "Nobody gets a manual. You're writing a lovely one.", source: null },
  { id: "snack-break", fromDays: 0, toDays: 9999, when: "day", needs: null, text: "Snack break! Parents run on biscuits and love.", source: null },
  { id: "look-at-you-now", fromDays: 14, toDays: 90, when: "day", needs: null, text: "Remember when holding a baby felt scary? Look at you now.", source: null },
  { id: "night-psst", fromDays: 0, toDays: 9999, when: "night", needs: null, text: "Psst. You're brilliant. That's all.", source: null },
  { id: "odd-socks", fromDays: 0, toDays: 9999, when: "day", needs: null, text: "Odd socks, wild hair, big love. You're smashing it.", source: null },
  { id: "night-nearly-smiling", fromDays: 42, toDays: 182, when: "night", needs: null, text: "All these nights, and you still turn up smiling. Well, nearly.", source: null },
  { id: "feeds-medal", fromDays: 0, toDays: 9999, when: "day", needs: "feeds8", text: "{n} feeds in 24 hours! Somebody get this family a medal.", source: null },
  { id: "brag", fromDays: 14, toDays: 365, when: "day", needs: null, text: "Ring a friend and show off about {name}. They've been waiting.", source: null },
]

/** @type {Part[]} */
export const page = [
  { id: "crying-first-days", fromDays: 0, toDays: 13, title: "Crying",
    text: [
      "All babies cry, some much more than others. It's how they tell you they need something. Working out what takes time, and not getting it right first go doesn't make you a bad parent.",
      "Things to try: a feed, a clean nappy, holding your baby close, gentle rocking, humming or singing, a walk, a warm bath. What helps one day may not help the next.",
      "A cry is made to be hard to ignore. If it gets under your skin, that's how it works. It doesn't mean you're bad at this.",
    ],
    links: [],
    sources: [
      { title: "Soothing a crying baby (NHS)", url: "https://www.nhs.uk/baby/caring-for-a-newborn/soothing-a-crying-baby/" },
      { title: "ICON: crying and how to cope", url: "https://iconcope.org/advice-for/parents/" },
    ] },
  { id: "crying-weeks", fromDays: 14, toDays: 62, title: "Crying",
    text: [
      "Many babies cry more from about 2 weeks. It often peaks at about 6 to 8 weeks, then eases little by little. If your baby came early, count from the due date. Afternoons and evenings are often the worst.",
      "Things to try: a feed, a clean nappy, holding your baby close, gentle rocking, humming or singing, a walk, a warm bath. What helps one day may not help the next.",
      "Sometimes nothing works. That can happen however well you do it. If your baby can't be comforted and you're worried, don't wait it out: call 111.",
      "Crying for more than 3 hours a day, on 3 or more days a week, may be colic. It's common and usually stops by 3 to 4 months. Ask your health visitor or GP, so they can check for other causes.",
    ],
    links: [],
    sources: [
      { title: "Soothing a crying baby (NHS)", url: "https://www.nhs.uk/baby/caring-for-a-newborn/soothing-a-crying-baby/" },
      { title: "ICON: crying and how to cope", url: "https://iconcope.org/advice-for/parents/" },
      { title: "Colic (NHS)", url: "https://www.nhs.uk/conditions/colic/" },
    ] },
  { id: "crying-months", fromDays: 63, toDays: 182, title: "Crying",
    text: [
      "For many babies, crying eases after 2 to 3 months. Every baby has their own pace.",
      "Things to try: a feed, a clean nappy, holding your baby close, gentle rocking, humming or singing, a walk, a warm bath. What helps one day may not help the next.",
      "Colic usually stops by 3 to 4 months. If your baby still has long spells of crying after 4 months, see your GP. And if the crying worries you at any age, call 111.",
    ],
    links: [],
    sources: [
      { title: "Soothing a crying baby (NHS)", url: "https://www.nhs.uk/baby/caring-for-a-newborn/soothing-a-crying-baby/" },
      { title: "ICON: crying and how to cope", url: "https://iconcope.org/advice-for/parents/" },
      { title: "Colic (NHS)", url: "https://www.nhs.uk/conditions/colic/" },
    ] },
  { id: "crying-older", fromDays: 183, toDays: 9999, title: "Crying",
    text: [
      "By now, crying is more likely to have a reason: hunger, tiredness, teeth, wanting you, or feeling unwell.",
      "Things to try: a feed, a clean nappy, holding your baby close, gentle rocking, humming or singing, a walk, a warm bath. What helps one day may not help the next.",
      "If the crying is new, or different, or worries you, call your GP or 111.",
    ],
    links: [],
    sources: [
      { title: "Soothing a crying baby (NHS)", url: "https://www.nhs.uk/baby/caring-for-a-newborn/soothing-a-crying-baby/" },
      { title: "ICON: crying and how to cope", url: "https://iconcope.org/advice-for/parents/" },
    ] },
  { id: "crying-too-much", fromDays: 0, toDays: 9999, title: "When the crying gets too much",
    text: [
      "There may be moments when you're so tired and angry that you can't take any more. That happens to a lot of parents. It's nothing to be ashamed of.",
      "Put your baby down on their back in their cot, with nothing else in it. Close the door and go into another room. Breathe, put the kettle on, ring someone. Set a time, 10 minutes at the most, then go back and check on your baby.",
      "Never shake a baby, however bad it gets. Shaking can cause brain damage. If you're afraid you might lose control, put your baby down safely and ring someone now. If you can't keep your baby or yourself safe, call 999.",
      "Cry-sis listens to parents of babies who cry a lot. It's free, every day from 9 am to 10 pm.",
    ],
    links: [
      { text: "Cry-sis: 0800 448 0737", url: "tel:08004480737" },
      { text: "Call 999", url: "tel:999" },
    ],
    sources: [] },
  { id: "crying-get-help", fromDays: 0, toDays: 9999, title: "When crying needs help",
    text: [
      "Trust your instincts. You don't have to be sure, and you don't have to wait until morning.",
      "Call 999 or go to A&E if your baby's cry is weak, high-pitched or never stops, or doesn't sound like their normal cry. Do the same if your baby is hard to wake, floppy, struggling to breathe, or blue, grey, pale or blotchy, or is under 3 months old with a temperature of 38C or higher.",
      "Call 111 if the crying worries you, if your baby can't be comforted, or if they don't want to feed. 111 is there day and night.",
      "These aren't the only signs.",
    ],
    links: [
      { text: "Call 999", url: "tel:999" },
      { text: "Call NHS 111", url: "tel:111" },
    ],
    sources: [
      { title: "When to get urgent medical help (NHS)", url: "https://www.nhs.uk/baby/health/when-to-get-urgent-medical-help-for-babies-and-children-under-5/" },
    ] },
  { id: "feeding-early", fromDays: 0, toDays: 41, title: "Feeding",
    text: [
      "Newborns feed often, day and night. In the first few days a breastfed baby may want to feed every 1 to 3 hours. On formula, expect small feeds, little and often.",
      "At first it can feel as if you do nothing but feed. Breastfed babies often bunch feeds together, mostly in the evening. That's common. If you wonder whether your baby is getting enough, ask your midwife or health visitor. Asking early is a good idea, not a fuss.",
      "Breast, bottle or both: it can take practice, and needing help is ordinary.",
      "If your baby isn't feeding, or refuses feeds, call your midwife or 111 straight away. If your baby is hard to wake, call 999.",
    ],
    links: [
      { text: "National Breastfeeding Helpline: 0300 100 0212", url: "tel:03001000212" },
      { text: "Call NHS 111", url: "tel:111" },
    ],
    sources: [
      { title: "Breastfeeding: the first few days (NHS)", url: "https://www.nhs.uk/baby/breastfeeding-and-bottle-feeding/breastfeeding/the-first-few-days/" },
      { title: "Bottle feeding advice (NHS)", url: "https://www.nhs.uk/baby/breastfeeding-and-bottle-feeding/bottle-feeding/advice/" },
    ] },
  { id: "feeding-later", fromDays: 42, toDays: 182, title: "Feeding",
    text: [
      "Feed your baby as often, and for as long, as they want. Babies vary a lot, and one day may be nothing like the day before.",
      "If feeding hurts, or worries you, or you don't like how it's going, talk to your health visitor. The National Breastfeeding Helpline is open day and night, and can help with mixed feeding too.",
      "If your baby isn't feeding, or refuses feeds, call 111.",
    ],
    links: [
      { text: "National Breastfeeding Helpline: 0300 100 0212", url: "tel:03001000212" },
      { text: "Call NHS 111", url: "tel:111" },
    ],
    sources: [] },
  { id: "feeding-older", fromDays: 183, toDays: 9999, title: "Feeding",
    text: [
      "Solid foods start at around 6 months, next to breast milk or formula. Some days more ends up on the floor than in your baby. It's all new to them.",
      "If feeding worries you, talk to your health visitor. If your baby isn't drinking, or has fewer wet nappies than usual, call 111.",
    ],
    links: [
      { text: "Call NHS 111", url: "tel:111" },
    ],
    sources: [] },
  { id: "sleep-early", fromDays: 0, toDays: 90, title: "Sleep",
    text: [
      "Babies wake at night, and newborns need to, for their feeds. It isn't something you did wrong.",
      "Some babies only drop off in someone's arms in the early weeks. That's common, and it's tiring.",
      "Rest when your baby sleeps, if you can. The housework can wait. If a friend offers to watch the baby while you nap, say yes.",
      "For every sleep, day and night: on their back, in their own clear cot or Moses basket, in the same room as you, for at least the first 6 months. If you might doze off, don't sit on a sofa or in an armchair with your baby.",
      "If your baby is hard to wake, call 999.",
    ],
    links: [
      { text: "Safer sleep (NHS)", url: "https://www.nhs.uk/baby/caring-for-a-newborn/sudden-infant-death-syndrome-sids/" },
    ],
    sources: [
      { title: "Helping your baby to sleep (NHS)", url: "https://www.nhs.uk/baby/caring-for-a-newborn/helping-your-baby-to-sleep/" },
    ] },
  { id: "sleep-months", fromDays: 91, toDays: 182, title: "Sleep",
    text: [
      "Some babies now sleep for 5 to 8 hours or longer at night, but not all. Many still wake a lot, and it's no test of you.",
      "Sleep patterns keep changing. A good week can be followed by a bad one.",
      "Months of broken nights are hard on anyone. Take turns if you can, and ask a friend or relative for help if you can't.",
      "For every sleep, day and night: on their back, in their own clear cot or Moses basket, in the same room as you, for at least the first 6 months. If you might doze off, don't sit on a sofa or in an armchair with your baby.",
    ],
    links: [
      { text: "Safer sleep (NHS)", url: "https://www.nhs.uk/baby/caring-for-a-newborn/sudden-infant-death-syndrome-sids/" },
    ],
    sources: [
      { title: "Helping your baby to sleep (NHS)", url: "https://www.nhs.uk/baby/caring-for-a-newborn/helping-your-baby-to-sleep/" },
    ] },
  { id: "sleep-older", fromDays: 183, toDays: 9999, title: "Sleep",
    text: [
      "Some babies sleep most of the night by now, and others still wake. Teeth, hunger and growing can all break a night.",
      "If the nights are wearing you down, talk to your health visitor. You don't have to wait until you can't go on.",
      "For every sleep, put your baby down on their back, in a clear cot. If you might doze off, don't sit on a sofa or in an armchair with your baby.",
    ],
    links: [
      { text: "Safer sleep (NHS)", url: "https://www.nhs.uk/baby/caring-for-a-newborn/sudden-infant-death-syndrome-sids/" },
    ],
    sources: [
      { title: "Helping your baby to sleep (NHS)", url: "https://www.nhs.uk/baby/caring-for-a-newborn/helping-your-baby-to-sleep/" },
    ] },
  { id: "feel-first-weeks", fromDays: 0, toDays: 13, title: "How you may feel",
    text: [
      "Tearful, on edge, flat, or all of it in one morning: in the first days after a birth that's very common. It's called the baby blues, and it usually passes within 2 weeks. You don't have to wait for it to pass before you tell someone.",
      "If it gets worse, lasts longer than 2 weeks, or you're struggling to cope, it's time to get help. That isn't weakness.",
      "Love doesn't always come in a rush. For some parents the bond takes time. If that worries you, say so to your midwife.",
      "Depression after a birth is common, and it can start any time in the first year. Fathers and partners can have it too. Signs are feeling low or hopeless, not enjoying anything, worrying all the time, feeling like a bad parent, finding it hard to bond, or not sleeping even when you could.",
      "Tell your GP, midwife or health visitor, even if it's only some of these. It usually gets better with treatment. Some people are afraid their baby will be taken away if they ask. That's very rare: the help is there so that you can look after your baby.",
      "Call 999 or go to A&E if you can't keep yourself or your baby safe. If someone who has just had a baby is suddenly very confused, or sees, hears or believes things that aren't real, that's an emergency too: ask for a GP the same day, or call 111. Call 999 if anyone may be in danger. They may not notice it themselves, so make the call for them.",
    ],
    links: [
      { text: "Call 999", url: "tel:999" },
      { text: "Call NHS 111", url: "tel:111" },
      { text: "Samaritans: 116 123", url: "tel:116123" },
    ],
    sources: [
      { title: "Postnatal depression (NHS)", url: "https://www.nhs.uk/mental-health/conditions/postnatal-depression/" },
    ] },
  { id: "feel-later", fromDays: 14, toDays: 9999, title: "How you may feel",
    text: [
      "You can be doing everything your baby needs and still feel awful. How you feel matters too.",
      "The baby blues usually pass within 2 weeks. If you've felt low for longer than that, it's time to tell someone.",
      "Depression after a birth is common, and it can start any time in the first year. Fathers and partners can have it too. Signs are feeling low or hopeless, not enjoying anything, worrying all the time, feeling like a bad parent, finding it hard to bond, or not sleeping even when you could.",
      "Tell your GP, midwife or health visitor, even if it's only some of these. It usually gets better with treatment. Some people are afraid their baby will be taken away if they ask. That's very rare: the help is there so that you can look after your baby.",
      "Call 999 or go to A&E if you can't keep yourself or your baby safe. If someone who has just had a baby is suddenly very confused, or sees, hears or believes things that aren't real, that's an emergency too: ask for a GP the same day, or call 111. Call 999 if anyone may be in danger. They may not notice it themselves, so make the call for them.",
    ],
    links: [
      { text: "Call 999", url: "tel:999" },
      { text: "Call NHS 111", url: "tel:111" },
      { text: "Samaritans: 116 123", url: "tel:116123" },
    ],
    sources: [
      { title: "Postnatal depression (NHS)", url: "https://www.nhs.uk/mental-health/conditions/postnatal-depression/" },
    ] },
  { id: "each-other", fromDays: 0, toDays: 9999, title: "Looking after each other",
    text: [
      "You're both tired, and tired people snap. Say what you need out loud. Nobody can read minds at 3 am.",
      "If one of you is in tears, the other doesn't have to fix it. Sit close, listen, and don't argue with the feeling. If it goes on, offer to make the call together.",
      "Share it out: one feeds, the other changes and settles. Taking turns can give each of you a longer rest.",
      "If you're on your own with your baby, choose one or two people you can ring at any hour, and tell them now that you might. Home-Start may be able to send someone to help at home.",
      "If you're ever afraid of someone at home, tell your midwife, health visitor or GP. In danger, call 999.",
    ],
    links: [
      { text: "Home-Start", url: "https://www.home-start.org.uk/" },
      { text: "Call 999", url: "tel:999" },
    ],
    sources: [
      { title: "Relationships after having a baby (NHS)", url: "https://www.nhs.uk/baby/support-and-services/relationships-after-having-a-baby/" },
      { title: "Sleep and tiredness (NHS)", url: "https://www.nhs.uk/baby/support-and-services/sleep-and-tiredness-after-having-a-baby/" },
    ] },
  { id: "who-to-call-first-weeks", fromDays: 0, toDays: 27, title: "Who to call",
    text: [
      "Your baby is ill, or you think so: 111 day and night, or 999 if it's serious.",
      "Feeding, how you're healing, or how you feel: your midwife in the first weeks, then your health visitor or GP. The number is usually in your maternity notes or app.",
      "For your own mental health, urgently: call 111 and choose the mental health option.",
      "Someone to talk to, about anything: Samaritans, 116 123. Free, day and night.",
      "Crying or sleepless babies: Cry-sis, 0800 448 0737. Free, every day from 9 am to 10 pm.",
      "Feeding: National Breastfeeding Helpline, 0300 100 0212. Day and night.",
      "Depression or worry around a birth, for mums, dads and partners: PANDAS. Free WhatsApp support, Monday to Friday, 9 am to 5 pm, not on bank holidays. You can also book a free callback.",
      "Hours can change.",
    ],
    links: [
      { text: "Call 999", url: "tel:999" },
      { text: "Call NHS 111", url: "tel:111" },
      { text: "Samaritans: 116 123", url: "tel:116123" },
      { text: "Cry-sis: 0800 448 0737", url: "tel:08004480737" },
      { text: "National Breastfeeding Helpline: 0300 100 0212", url: "tel:03001000212" },
      { text: "PANDAS: support and callbacks", url: "https://pandasfoundation.org.uk/our-services/" },
    ],
    sources: [] },
  { id: "who-to-call", fromDays: 28, toDays: 9999, title: "Who to call",
    text: [
      "Your baby is ill, or you think so: 111 day and night, or 999 if it's serious.",
      "Anything else about your baby or yourself: your health visitor or GP.",
      "For your own mental health, urgently: call 111 and choose the mental health option.",
      "Someone to talk to, about anything: Samaritans, 116 123. Free, day and night.",
      "Crying or sleepless babies: Cry-sis, 0800 448 0737. Free, every day from 9 am to 10 pm.",
      "Feeding: National Breastfeeding Helpline, 0300 100 0212. Day and night.",
      "Depression or worry around a birth, for mums, dads and partners: PANDAS. Free WhatsApp support, Monday to Friday, 9 am to 5 pm, not on bank holidays. You can also book a free callback.",
      "Hours can change.",
    ],
    links: [
      { text: "Call 999", url: "tel:999" },
      { text: "Call NHS 111", url: "tel:111" },
      { text: "Samaritans: 116 123", url: "tel:116123" },
      { text: "Cry-sis: 0800 448 0737", url: "tel:08004480737" },
      { text: "National Breastfeeding Helpline: 0300 100 0212", url: "tel:03001000212" },
      { text: "PANDAS: support and callbacks", url: "https://pandasfoundation.org.uk/our-services/" },
    ],
    sources: [] },
]
// </words>
