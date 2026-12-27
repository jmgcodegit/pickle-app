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
 * @typedef {{ id: string, fromDays: number, toDays: number, title: string, text: string[], links: { text: string, url: string }[] }} Part
 * @typedef {{ day: number|null, night: boolean, turn: number, feeds: number, nightFeed: boolean, wet: number, dirty: number }} Efforts
 * @typedef {{ shown: [string, number][], away: string|null }} Memory What this phone has shown, and in which turn, newest last.
 */
import { DAY, HOUR, addDays, dateOf, dayOfLife, daysBetween, isFeed, isRunning, momentOf } from './domain.js'

/** `toDays` of what is for any age. */
const ANY_AGE = 9999
const SIX_WEEKS = 42
const TURNS_A_DAY = 6
/** The same words don't come back within two days. */
const REST = 2 * TURNS_A_DAY + 1

export const pageTitle = "It's hard, and you're not alone"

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
    day, night, turn: (day ?? daysBetween('1970-01-01', today)) * TURNS_A_DAY + Math.floor(hour / (24 / TURNS_A_DAY)), feeds: feeds.length,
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
  { id: "cant-say-it-yet", fromDays: 0, toDays: 55, when: "day", needs: null, text: "Babies can't say what they need, so they cry. Working out what it means takes time.", source: "https://www.nhs.uk/best-start-in-life/baby/baby-basics/bonding-with-your-baby/understanding-your-baby/" },
  { id: "two-weeks", fromDays: 14, toDays: 14, when: "day", needs: "day14", text: "Two weeks. You've learned more than it feels like.", source: null },
  { id: "night-cant-sleep", fromDays: 0, toDays: 9999, when: "night", needs: null, text: "If you can't sleep even when {name} does, tell your GP or health visitor. It's worth a call.", source: "https://www.nhs.uk/baby/support-and-services/sleep-and-tiredness-after-having-a-baby/" },
  { id: "night-other-lights", fromDays: 0, toDays: 9999, when: "night", needs: null, text: "Other parents are up right now too. Yours isn't the only light on.", source: null },
  { id: "baby-blues", fromDays: 3, toDays: 13, when: "day", needs: null, text: "The baby blues are very common and usually pass within 2 weeks. If you feel worse, or it lasts, tell your GP.", source: "https://www.nhs.uk/mental-health/conditions/postnatal-depression/" },
  { id: "nappies-effort", fromDays: 0, toDays: 9999, when: "day", needs: "nappies", text: "All those nappies since yesterday, and nobody clapped. So: well done.", source: null },
  { id: "first-week-photo", fromDays: 91, toDays: 365, when: "day", needs: null, text: "Find a photo from the first week. That's how far you've come.", source: null },
  { id: "rough-patch", fromDays: 91, toDays: 365, when: "day", needs: null, text: "Babies' sleep keeps changing. A rough patch doesn't undo what came before.", source: "https://www.nhs.uk/baby/caring-for-a-newborn/helping-your-baby-to-sleep/" },
  { id: "one-week", fromDays: 7, toDays: 7, when: "day", needs: "day7", text: "A whole week. Look at you.", source: null },
  { id: "your-own-check", fromDays: 35, toDays: 60, when: "day", needs: null, text: "If you gave birth, your own GP check is at about 6 to 8 weeks. Not feeling right? Tell them, or go sooner.", source: "https://www.nhs.uk/baby/support-and-services/your-post-pregnancy-body/" },
  { id: "night-wake-the-other", fromDays: 0, toDays: 9999, when: "night", needs: null, text: "If there are two of you, it's all right to wake the other one.", source: null },
  { id: "low-later-on", fromDays: 63, toDays: 365, when: "day", needs: null, text: "Low mood can start months after a birth, not only at the beginning. Telling someone is a good first step.", source: "https://www.nhs.uk/mental-health/conditions/postnatal-depression/" },
  { id: "hard-day", fromDays: 0, toDays: 9999, when: "day", needs: null, text: "A hard day isn't a mark against you. Tell someone about it, if you can.", source: null },
  { id: "night-peak", fromDays: 35, toDays: 62, when: "night", needs: null, text: "Crying can be at its height about now. If it gets too much, safe in the cot and a few minutes away is allowed.", source: "https://iconcope.org/advice-for/parents/infant-crying-is-normal/" },
  { id: "feeds-no-wonder", fromDays: 0, toDays: 9999, when: "day", needs: "feeds8", text: "That's {n} feeds in 24 hours. No wonder you're tired.", source: null },
  { id: "first-tears", fromDays: 0, toDays: 3, when: "day", needs: null, text: "Feeling tearful or on edge is very common in the first days. Tell someone how you are.", source: "https://www.nhs.uk/mental-health/conditions/postnatal-depression/" },
  { id: "one-month", fromDays: 30, toDays: 30, when: "day", needs: "day30", text: "Thirty days, and thirty nights. You got through every one.", source: null },
  { id: "you-know-your-baby", fromDays: 56, toDays: 9999, when: "day", needs: null, text: "You know {name} well by now. Say what you've noticed when you ask for help.", source: "https://www.nhs.uk/conditions/colic/" },
  { id: "night-weeks-of-this", fromDays: 42, toDays: 89, when: "night", needs: null, text: "Weeks of broken sleep wear anyone down. Ask someone to take a turn, even for an hour.", source: "https://www.nhs.uk/baby/support-and-services/sleep-and-tiredness-after-having-a-baby/" },
  { id: "cry-sis-day", fromDays: 0, toDays: 9999, when: "day", needs: null, text: "If the crying is wearing you down, you can talk to Cry-sis. Free, 9 am to 10 pm: 0800 448 0737.", source: "https://www.cry-sis.org.uk/" },
  { id: "who-looks-after-you", fromDays: 63, toDays: 182, when: "day", needs: null, text: "You've been needed day and night for weeks. Who's looking after you? It's fine to ask.", source: null },
  { id: "small-thing-for-you", fromDays: 56, toDays: 9999, when: "day", needs: null, text: "One small thing just for you today: a bath, a walk, an old favourite film.", source: "https://www.nhs.uk/mental-health/conditions/postnatal-depression/" },
  { id: "ask-not-failing", fromDays: 0, toDays: 9999, when: "day", needs: null, text: "Asking for help is part of looking after a baby. It isn't failing at it.", source: null },
  { id: "been-through-a-lot", fromDays: 0, toDays: 13, when: "day", needs: null, text: "However {name} arrived, you've been through something big. Go gently.", source: null },
  { id: "night-feeding-helpline", fromDays: 0, toDays: 182, when: "night", needs: null, text: "Feeding worry? The National Breastfeeding Helpline is open now, mixed feeding too: 0300 100 0212.", source: "https://www.nationalbreastfeedinghelpline.org.uk/" },
  { id: "partners-too", fromDays: 0, toDays: 9999, when: "day", needs: null, text: "Dads and partners can get depressed after a birth too. A GP or health visitor can help either of you.", source: "https://www.nhs.uk/mental-health/conditions/postnatal-depression/" },
  { id: "still-healing", fromDays: 0, toDays: 41, when: "day", needs: null, text: "If you gave birth, your body is still healing. Rest is part of it. If something hurts or worries you, ask.", source: "https://www.nhs.uk/baby/support-and-services/your-post-pregnancy-body/" },
  { id: "loudest-stretch", fromDays: 35, toDays: 62, when: "day", needs: null, text: "These can be the loudest weeks. You didn't cause them, and you don't have to get through them alone.", source: "https://iconcope.org/advice-for/parents/infant-crying-is-normal/" },
  { id: "feeding-takes-practice", fromDays: 0, toDays: 27, when: "day", needs: null, text: "Feeding can take practice, breast or bottle. Needing help with it is ordinary, so ask early.", source: "https://www.nhs.uk/baby/breastfeeding-and-bottle-feeding/breastfeeding/the-first-few-days/" },
  { id: "you-count-too", fromDays: 0, toDays: 9999, when: "day", needs: null, text: "Have you eaten? Had something to drink? You count too.", source: null },
  { id: "cry-step-away", fromDays: 0, toDays: 9999, when: "day", needs: null, text: "Crying getting too much? Lay {name} safely in the cot, step out for a few minutes, then go back.", source: "https://www.nhs.uk/baby/caring-for-a-newborn/soothing-a-crying-baby/" },
  { id: "night-wont-last", fromDays: 0, toDays: 9999, when: "night", needs: null, text: "The nights of waking again and again won't last for ever, even if this one feels endless.", source: "https://www.nhs.uk/baby/support-and-services/sleep-and-tiredness-after-having-a-baby/" },
  { id: "everyone-starts-here", fromDays: 0, toDays: 20, when: "day", needs: null, text: "Holding, feeding, changing: every parent you know had to learn it too.", source: null },
  { id: "night-soft", fromDays: 0, toDays: 9999, when: "night", needs: null, text: "Low light, soft voice, few words. It doesn't have to be clever.", source: "https://www.nhs.uk/baby/caring-for-a-newborn/helping-your-baby-to-sleep/" },
  { id: "evening-feeds", fromDays: 3, toDays: 60, when: "day", needs: "feeds8", text: "Some babies bunch their feeds together in the evening. Have a drink, a snack and company to hand.", source: "https://www.birthingrampian.scot.nhs.uk/infant-feeding/how-to-tell-breastfeeding-is-going-well/cluster-feeding-and-growth-spurts/" },
  { id: "bond-takes-time", fromDays: 0, toDays: 90, when: "day", needs: null, text: "For some parents the bond comes at once. For others it takes time, and that's okay to say out loud.", source: "https://www.nhs.uk/best-start-in-life/baby/baby-basics/bonding-with-your-baby/building-a-close-relationship-with-your-baby/" },
  { id: "cry-evenings", fromDays: 14, toDays: 90, when: "day", needs: null, text: "Long crying is most common in the afternoon and evening. Plan help for then. Worried? Call 111.", source: "https://www.nhs.uk/baby/caring-for-a-newborn/soothing-a-crying-baby/" },
  { id: "one-honest-text", fromDays: 0, toDays: 9999, when: "day", needs: null, text: "One honest text to a friend is enough: \"Today is hard.\" You don't have to explain it.", source: null },
  { id: "maybe-colic", fromDays: 21, toDays: 110, when: "day", needs: null, text: "Hours of crying, day after day? Ask your health visitor or GP. It may be colic, and that passes.", source: "https://www.nhs.uk/conditions/colic/" },
  { id: "night-ring-someone", fromDays: 0, toDays: 9999, when: "night", needs: null, text: "If tonight is too much, ring someone you trust. Most people would rather be woken.", source: null },
  { id: "touch-not-lost", fromDays: 61, toDays: 365, when: "day", needs: null, text: "What worked last month may not work now. You haven't lost your touch. Babies change.", source: "https://www.nhs.uk/baby/caring-for-a-newborn/helping-your-baby-to-sleep/" },
  { id: "washing-can-wait", fromDays: 0, toDays: 9999, when: "day", needs: null, text: "The washing can wait. Rest counts as getting something done.", source: "https://www.nhs.uk/baby/support-and-services/sleep-and-tiredness-after-having-a-baby/" },
  { id: "parent-groups", fromDays: 56, toDays: 365, when: "day", needs: null, text: "Parent and baby groups are full of tired people. You can go once and see.", source: "https://www.nhs.uk/mental-health/conditions/postnatal-depression/" },
  { id: "night-samaritans", fromDays: 0, toDays: 9999, when: "night", needs: null, text: "Awake and low? Samaritans are there all night, free, on 116 123. It can be about anything.", source: "https://www.samaritans.org/how-we-can-help/contact-samaritan/" },
  { id: "low-two-weeks", fromDays: 14, toDays: 365, when: "day", needs: null, text: "Still low after 2 weeks? Please tell your GP or health visitor. It usually gets better with help.", source: "https://www.nhs.uk/mental-health/conditions/postnatal-depression/" },
  { id: "feeds-night-work", fromDays: 0, toDays: 9999, when: "night", needs: "feeds8", text: "You've got through {n} feeds in 24 hours. That's real work.", source: null },
  { id: "ask-midwife-again", fromDays: 0, toDays: 10, when: "day", needs: null, text: "You can ask the midwife again. And again. That's what they're there for.", source: "https://www.nhs.uk/best-start-in-life/baby/baby-basics/help-and-support-for-new-parents/" },
  { id: "nights-still-broken", fromDays: 63, toDays: 110, when: "day", needs: null, text: "Broken nights are still very common at this age. You haven't done anything wrong.", source: "https://www.nhs.uk/baby/caring-for-a-newborn/helping-your-baby-to-sleep/" },
  { id: "cry-not-a-verdict", fromDays: 0, toDays: 9999, when: "day", needs: null, text: "Crying isn't a verdict on you. Lots of parents worry that it is.", source: "https://www.nhs.uk/best-start-in-life/baby/baby-basics/bonding-with-your-baby/understanding-your-baby/" },
  { id: "visitors-can-wait", fromDays: 0, toDays: 20, when: "day", needs: null, text: "Visitors can wait. \"Not today\" is a whole answer.", source: null },
  { id: "not-a-contest", fromDays: 11, toDays: 182, when: "day", needs: null, text: "If one of you goes to work and one stays in, you're both tired. It isn't a contest.", source: null },
  { id: "night-nodding-off", fromDays: 0, toDays: 9999, when: "night", needs: null, text: "If you're nodding off, put {name} down in the cot first. Then rest.", source: "https://www.nhs.uk/baby/caring-for-a-newborn/sudden-infant-death-syndrome-sids/" },
  { id: "cry-eases", fromDays: 63, toDays: 110, when: "day", needs: null, text: "Crying often eases after 2 to 3 months. If it hasn't, talk to your health visitor or GP.", source: "https://iconcope.org/advice-for/parents/infant-crying-is-normal/" },
  { id: "night-feed-done", fromDays: 0, toDays: 9999, when: "night", needs: "nightfeed", text: "That's a night feed done. Rest if you can.", source: null },
  { id: "people-wait", fromDays: 11, toDays: 182, when: "day", needs: null, text: "If the offers have gone quiet, you can still ask. People often wait to be asked.", source: null },
  { id: "cuddles-dont-spoil", fromDays: 0, toDays: 9999, when: "day", needs: null, text: "You can't spoil a baby with cuddles. Hold {name} as much as you both like.", source: "https://www.nhs.uk/best-start-in-life/baby/baby-basics/baby-myths-and-facts/" },
  { id: "little-and-often", fromDays: 0, toDays: 13, when: "day", needs: "feeds8", text: "Newborns feed little and often, day and night. It can feel as if you do nothing else.", source: "https://www.nhs.uk/baby/breastfeeding-and-bottle-feeding/breastfeeding/the-first-few-days/" },
  { id: "night-youre-up", fromDays: 0, toDays: 9999, when: "night", needs: null, text: "You're up, looking after {name}. That's a lot at this hour.", source: null },
  { id: "pram-by-the-door", fromDays: 21, toDays: 182, when: "day", needs: null, text: "A short walk with the pram can help you both. Round the block counts.", source: "https://www.nhs.uk/baby/support-and-services/sleep-and-tiredness-after-having-a-baby/" },
  { id: "night-worn-down", fromDays: 90, toDays: 365, when: "night", needs: null, text: "Months of broken nights are hard on anyone. If you're worn right down, tell your GP or health visitor.", source: "https://www.nhs.uk/baby/support-and-services/sleep-and-tiredness-after-having-a-baby/" },
  { id: "just-met", fromDays: 0, toDays: 3, when: "day", needs: null, text: "You've only just met. It's all right not to know what you're doing yet.", source: "https://www.nhs.uk/baby/breastfeeding-and-bottle-feeding/breastfeeding/the-first-few-days/" },
  { id: "night-111", fromDays: 0, toDays: 9999, when: "night", needs: null, text: "Worries grow in the dark. If it's about {name}, you can call 111 right now, all night long.", source: "https://leedscommunityhealthcare.nhs.uk/our-services-a-z/0-to-19-public-health-integrated-nursing-service-0-to-19-phins/pregnancy-and-your-new-baby/babies-and-crying-icon/" },
  { id: "cry-from-2-weeks", fromDays: 14, toDays: 41, when: "day", needs: null, text: "Many babies cry more from about 2 weeks. You haven't caused it. If the crying worries you, call 111.", source: "https://iconcope.org/advice-for/parents/infant-crying-is-normal/" },
  { id: "night-waking", fromDays: 0, toDays: 9999, when: "night", needs: null, text: "Waking at night is normal for babies. Finding it hard makes sense too.", source: "https://www.nhs.uk/best-start-in-life/baby/baby-basics/baby-myths-and-facts/" },
  { id: "still-crying-4-months", fromDays: 120, toDays: 182, when: "day", needs: null, text: "Still a lot of long crying past 4 months? See your GP. You're not making a fuss.", source: "https://www.nhs.uk/conditions/colic/" },
  { id: "someone-in-tears", fromDays: 2, toDays: 62, when: "day", needs: null, text: "If someone you love is in tears, you needn't fix it. Sit close, listen, and offer to ring for help together.", source: null },
  { id: "night-feed-needs", fromDays: 0, toDays: 41, when: "night", needs: null, text: "Newborns wake at night because they need feeding. It isn't something you did wrong.", source: "https://www.nhs.uk/baby/caring-for-a-newborn/helping-your-baby-to-sleep/" },
  { id: "cry-plan", fromDays: 7, toDays: 90, when: "day", needs: null, text: "Make a plan for the crying: who to ring, where to put {name} down safely, what calms you.", source: "https://iconcope.org/advice-for/parents/infant-crying-is-normal/" },
  { id: "first-nights", fromDays: 0, toDays: 5, when: "night", needs: null, text: "First nights are strange, and long. If you need a midwife, ask. Any hour.", source: null },
  { id: "say-yes-to-help", fromDays: 0, toDays: 9999, when: "day", needs: null, text: "If someone offers to help, say yes, and name it: a meal, the washing, an hour so you can lie down.", source: "https://www.nhs.uk/baby/support-and-services/sleep-and-tiredness-after-having-a-baby/" },
  { id: "cry-hard-to-hear", fromDays: 0, toDays: 9999, when: "day", needs: null, text: "A baby's cry is made to be hard to ignore. Being rattled by it doesn't mean you're bad at this.", source: "https://www.nhs.uk/best-start-in-life/baby/baby-basics/bonding-with-your-baby/understanding-your-baby/" },
  { id: "only-feeding", fromDays: 3, toDays: 34, when: "day", needs: "feeds8", text: "It can feel as if all you do is feed. Little by little, a pattern comes.", source: "https://www.nhs.uk/baby/breastfeeding-and-bottle-feeding/breastfeeding/the-first-few-days/" },
  { id: "your-voice", fromDays: 2, toDays: 182, when: "day", needs: null, text: "No baby minds how you sing. It's your voice that counts.", source: "https://www.nhs.uk/best-start-in-life/baby/baby-moves/" },
  { id: "night-one-thing", fromDays: 0, toDays: 9999, when: "night", needs: null, text: "Breathe out slowly. Let your shoulders drop. One thing at a time.", source: null },
  { id: "night-feed-behind-you", fromDays: 0, toDays: 9999, when: "night", needs: "nightfeed", text: "That feed is behind you. Once {name} is safely in the cot, close your eyes.", source: "https://www.nhs.uk/baby/caring-for-a-newborn/sudden-infant-death-syndrome-sids/" },
  { id: "nothing-works", fromDays: 14, toDays: 110, when: "day", needs: null, text: "Sometimes nothing you try stops the crying. That isn't you doing it wrong. If you're worried, call 111.", source: "https://www.nhs.uk/baby/caring-for-a-newborn/soothing-a-crying-baby/" },
  { id: "night-some-do", fromDays: 90, toDays: 182, when: "night", needs: null, text: "Some babies sleep longer at night by now, and some don't. It isn't a test of you.", source: "https://www.nhs.uk/baby/caring-for-a-newborn/helping-your-baby-to-sleep/" },
  { id: "dont-compare", fromDays: 14, toDays: 9999, when: "day", needs: null, text: "Babies vary a lot. Someone else's easy baby says nothing about how you're doing.", source: "https://www.nhs.uk/best-start-in-life/baby/baby-basics/baby-myths-and-facts/" },
  { id: "night-harsh-thoughts", fromDays: 0, toDays: 9999, when: "night", needs: null, text: "Thoughts can be harsh in the small hours. You don't have to keep them to yourself, even now.", source: "https://www.samaritans.org/how-we-can-help/contact-samaritan/" },
  { id: "cry-peak", fromDays: 35, toDays: 62, when: "day", needs: null, text: "Crying often peaks at about 6 to 8 weeks, then eases bit by bit. If it worries you, call 111 any time.", source: "https://iconcope.org/advice-for/parents/infant-crying-is-normal/" },
  { id: "night-step-away", fromDays: 0, toDays: 9999, when: "night", needs: null, text: "Too much crying? Lay {name} safely in the cot. A few minutes in the next room, then go back.", source: "https://www.nhs.uk/baby/caring-for-a-newborn/soothing-a-crying-baby/" },
  { id: "trust-the-worry", fromDays: 0, toDays: 9999, when: "day", needs: null, text: "If something about {name} worries you, trust that and get help. You don't have to be sure first.", source: "https://www.nhs.uk/baby/health/when-to-get-urgent-medical-help-for-babies-and-children-under-5/" },
  { id: "hundred-days", fromDays: 100, toDays: 100, when: "day", needs: "day100", text: "A hundred days. Some of them were hard. You're here.", source: null },
]

/** @type {Part[]} */
export const page = [
  { id: "crying-first-days", fromDays: 0, toDays: 13, title: "Crying",
    text: [
      "All babies cry, some much more than others. It's how they tell you they need something. Working out what takes time, and not getting it right first go doesn't make you a bad parent.",
      "Things to try: a feed, a clean nappy, holding your baby close, gentle rocking, humming or singing, a walk, a warm bath. What helps one day may not help the next.",
      "A cry is made to be hard to ignore. If it gets under your skin, that's how it works. It doesn't mean you're bad at this.",
    ],
    links: [
      { text: "Soothing a crying baby (NHS)", url: "https://www.nhs.uk/baby/caring-for-a-newborn/soothing-a-crying-baby/" },
      { text: "ICON: crying and how to cope", url: "https://iconcope.org/advice-for/parents/" },
    ] },
  { id: "crying-weeks", fromDays: 14, toDays: 62, title: "Crying",
    text: [
      "Many babies cry more from about 2 weeks. It often peaks at about 6 to 8 weeks, then eases little by little. If your baby came early, count from the due date. Afternoons and evenings are often the worst.",
      "Things to try: a feed, a clean nappy, holding your baby close, gentle rocking, humming or singing, a walk, a warm bath. What helps one day may not help the next.",
      "Sometimes nothing works. That can happen however well you do it. If your baby can't be comforted and you're worried, don't wait it out: call 111.",
      "Crying for more than 3 hours a day, on 3 or more days a week, may be colic. It's common and usually stops by 3 to 4 months. Ask your health visitor or GP, so they can check for other causes.",
    ],
    links: [
      { text: "Soothing a crying baby (NHS)", url: "https://www.nhs.uk/baby/caring-for-a-newborn/soothing-a-crying-baby/" },
      { text: "ICON: crying and how to cope", url: "https://iconcope.org/advice-for/parents/" },
      { text: "Colic (NHS)", url: "https://www.nhs.uk/conditions/colic/" },
    ] },
  { id: "crying-months", fromDays: 63, toDays: 182, title: "Crying",
    text: [
      "For many babies, crying eases after 2 to 3 months. Every baby has their own pace.",
      "Things to try: a feed, a clean nappy, holding your baby close, gentle rocking, humming or singing, a walk, a warm bath. What helps one day may not help the next.",
      "Colic usually stops by 3 to 4 months. If your baby still has long spells of crying after 4 months, see your GP. And if the crying worries you at any age, call 111.",
    ],
    links: [
      { text: "Soothing a crying baby (NHS)", url: "https://www.nhs.uk/baby/caring-for-a-newborn/soothing-a-crying-baby/" },
      { text: "ICON: crying and how to cope", url: "https://iconcope.org/advice-for/parents/" },
      { text: "Colic (NHS)", url: "https://www.nhs.uk/conditions/colic/" },
    ] },
  { id: "crying-older", fromDays: 183, toDays: 9999, title: "Crying",
    text: [
      "By now, crying is more likely to have a reason: hunger, tiredness, teeth, wanting you, or feeling unwell.",
      "Things to try: a feed, a clean nappy, holding your baby close, gentle rocking, humming or singing, a walk, a warm bath. What helps one day may not help the next.",
      "If the crying is new, or different, or worries you, call your GP or 111.",
    ],
    links: [
      { text: "Soothing a crying baby (NHS)", url: "https://www.nhs.uk/baby/caring-for-a-newborn/soothing-a-crying-baby/" },
      { text: "ICON: crying and how to cope", url: "https://iconcope.org/advice-for/parents/" },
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
    ] },
  { id: "crying-get-help", fromDays: 0, toDays: 9999, title: "When crying needs help",
    text: [
      "Trust your instincts. You don't have to be sure, and you don't have to wait until morning.",
      "Call 999 or go to A&E if your baby's cry is weak, high-pitched or never stops, or doesn't sound like their normal cry. Do the same if your baby is hard to wake, floppy, struggling to breathe, or blue, grey, pale or blotchy, or is under 3 months old with a temperature of 38C or higher.",
      "Call 111 if the crying worries you, if your baby can't be comforted, or if they don't want to feed. 111 is there day and night.",
      "These aren't the only signs. The full list is in the guide, under \"When to get help\".",
    ],
    links: [
      { text: "Call 999", url: "tel:999" },
      { text: "Call NHS 111", url: "tel:111" },
      { text: "When to get urgent medical help for babies and children under 5 (NHS)", url: "https://www.nhs.uk/baby/health/when-to-get-urgent-medical-help-for-babies-and-children-under-5/" },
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
      { text: "Breastfeeding: the first few days (NHS)", url: "https://www.nhs.uk/baby/breastfeeding-and-bottle-feeding/breastfeeding/the-first-few-days/" },
      { text: "Bottle feeding advice (NHS)", url: "https://www.nhs.uk/baby/breastfeeding-and-bottle-feeding/bottle-feeding/advice/" },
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
    ] },
  { id: "feeding-older", fromDays: 183, toDays: 9999, title: "Feeding",
    text: [
      "Solid foods start at around 6 months, next to breast milk or formula. Some days more ends up on the floor than in your baby. It's all new to them.",
      "If feeding worries you, talk to your health visitor. If your baby isn't drinking, or has fewer wet nappies than usual, call 111.",
    ],
    links: [
      { text: "Call NHS 111", url: "tel:111" },
    ] },
  { id: "sleep-early", fromDays: 0, toDays: 90, title: "Sleep",
    text: [
      "Babies wake at night, and newborns need to, for their feeds. It isn't something you did wrong.",
      "Some babies only drop off in someone's arms in the early weeks. That's common, and it's tiring.",
      "Rest when your baby sleeps, if you can. The housework can wait. If a friend offers to watch the baby while you nap, say yes.",
      "For every sleep, day and night: on their back, in their own clear cot or Moses basket, in the same room as you, for at least the first 6 months. If you might doze off, don't sit on a sofa or in an armchair with your baby.",
      "If your baby is hard to wake, call 999.",
    ],
    links: [
      { text: "Helping your baby to sleep (NHS)", url: "https://www.nhs.uk/baby/caring-for-a-newborn/helping-your-baby-to-sleep/" },
      { text: "Safer sleep (NHS)", url: "https://www.nhs.uk/baby/caring-for-a-newborn/sudden-infant-death-syndrome-sids/" },
    ] },
  { id: "sleep-months", fromDays: 91, toDays: 182, title: "Sleep",
    text: [
      "Some babies now sleep for 5 to 8 hours or longer at night, but not all. Many still wake a lot, and it's no test of you.",
      "Sleep patterns keep changing. A good week can be followed by a bad one.",
      "Months of broken nights are hard on anyone. Take turns if you can, and ask a friend or relative for help if you can't.",
      "For every sleep, day and night: on their back, in their own clear cot or Moses basket, in the same room as you, for at least the first 6 months. If you might doze off, don't sit on a sofa or in an armchair with your baby.",
    ],
    links: [
      { text: "Helping your baby to sleep (NHS)", url: "https://www.nhs.uk/baby/caring-for-a-newborn/helping-your-baby-to-sleep/" },
      { text: "Safer sleep (NHS)", url: "https://www.nhs.uk/baby/caring-for-a-newborn/sudden-infant-death-syndrome-sids/" },
    ] },
  { id: "sleep-older", fromDays: 183, toDays: 9999, title: "Sleep",
    text: [
      "Some babies sleep most of the night by now, and others still wake. Teeth, hunger and growing can all break a night.",
      "If the nights are wearing you down, talk to your health visitor. You don't have to wait until you can't go on.",
      "For every sleep, put your baby down on their back, in a clear cot. If you might doze off, don't sit on a sofa or in an armchair with your baby.",
    ],
    links: [
      { text: "Helping your baby to sleep (NHS)", url: "https://www.nhs.uk/baby/caring-for-a-newborn/helping-your-baby-to-sleep/" },
      { text: "Safer sleep (NHS)", url: "https://www.nhs.uk/baby/caring-for-a-newborn/sudden-infant-death-syndrome-sids/" },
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
      { text: "Postnatal depression (NHS)", url: "https://www.nhs.uk/mental-health/conditions/postnatal-depression/" },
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
      { text: "Postnatal depression (NHS)", url: "https://www.nhs.uk/mental-health/conditions/postnatal-depression/" },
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
      { text: "Relationships after having a baby (NHS)", url: "https://www.nhs.uk/baby/support-and-services/relationships-after-having-a-baby/" },
      { text: "Sleep and tiredness (NHS)", url: "https://www.nhs.uk/baby/support-and-services/sleep-and-tiredness-after-having-a-baby/" },
      { text: "Home-Start", url: "https://www.home-start.org.uk/" },
      { text: "Call 999", url: "tel:999" },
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
      "Checked in December 2026. Hours can change.",
    ],
    links: [
      { text: "Call 999", url: "tel:999" },
      { text: "Call NHS 111", url: "tel:111" },
      { text: "Samaritans: 116 123", url: "tel:116123" },
      { text: "Cry-sis: 0800 448 0737", url: "tel:08004480737" },
      { text: "National Breastfeeding Helpline: 0300 100 0212", url: "tel:03001000212" },
      { text: "PANDAS: support and callbacks", url: "https://pandasfoundation.org.uk/our-services/" },
    ] },
  { id: "who-to-call", fromDays: 28, toDays: 9999, title: "Who to call",
    text: [
      "Your baby is ill, or you think so: 111 day and night, or 999 if it's serious.",
      "Anything else about your baby or yourself: your health visitor or GP.",
      "For your own mental health, urgently: call 111 and choose the mental health option.",
      "Someone to talk to, about anything: Samaritans, 116 123. Free, day and night.",
      "Crying or sleepless babies: Cry-sis, 0800 448 0737. Free, every day from 9 am to 10 pm.",
      "Feeding: National Breastfeeding Helpline, 0300 100 0212. Day and night.",
      "Depression or worry around a birth, for mums, dads and partners: PANDAS. Free WhatsApp support, Monday to Friday, 9 am to 5 pm, not on bank holidays. You can also book a free callback.",
      "Checked in December 2026. Hours can change.",
    ],
    links: [
      { text: "Call 999", url: "tel:999" },
      { text: "Call NHS 111", url: "tel:111" },
      { text: "Samaritans: 116 123", url: "tel:116123" },
      { text: "Cry-sis: 0800 448 0737", url: "tel:08004480737" },
      { text: "National Breastfeeding Helpline: 0300 100 0212", url: "tel:03001000212" },
      { text: "PANDAS: support and callbacks", url: "https://pandasfoundation.org.uk/our-services/" },
    ] },
]
// </words>
