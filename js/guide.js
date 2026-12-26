/**
 * "What to expect", with the words of the Android app's domain/Guide.kt, which were checked sentence by sentence against the NHS pages in `guideSources`.
 * Made from that file: change nothing here. Shown as information, never as a target, score or alarm.
 *
 * `short` is what to read at 3 am. Android gives each sentence of it a line of its own: short.replace(/\.$/, '').split('. ')
 * @typedef {{ full: string, short: string }} Fact
 * @typedef {{ age: string, feeds: Fact, wet: Fact, poos: Fact, sleep: Fact }} Guide
 */
import { dayOfLife, monthsBetween } from './format.js'

const sixWet = {
  full: 'At least 6 heavy, wet nappies every 24 hours, whether breast, bottle or both.',
  short: 'At least 6 heavy, wet nappies every 24 hours, whether breast, bottle or both.',
}

const newbornSleep = {
  full: "Most newborns sleep more than they're awake. It varies, but can be around 18 hours in 24. They wake in the night because they need feeding. If your baby is hard to wake, call 999.",
  short: 'It varies, but can be around 18 hours in 24. If your baby is hard to wake, call 999.',
}

/** @type {Guide} */
const firstWeek = {
  age: 'First week',
  feeds: {
    full: 'Very often. Breastfed babies may feed every 1 to 3 hours in the first few days. As a very rough guide, they should have at least 8 to 12 feeds every 24 hours. On formula, expect small feeds, little and often, whenever your baby seems hungry.',
    short: 'Breastfed: at least 8 to 12 feeds every 24 hours. On formula: small feeds, little and often.',
  },
  wet: {
    full: 'Probably only 2 or 3 in the whole of the first 48 hours. By day 5, at least 6 heavy, wet ones every 24 hours.',
    short: 'Probably only 2 or 3 in the whole of the first 48 hours. By day 5, at least 6 heavy, wet ones every 24 hours.',
  },
  poos: {
    full: 'Sticky and greenish-black at first, turning yellow after a few days. If breastfed, at least 2 soft, yellow ones a day from the fourth day, each the size of a £2 coin. On formula, at least 1 a day.',
    short: 'If breastfed, at least 2 soft, yellow ones a day from the fourth day. On formula, at least 1 a day.',
  },
  sleep: newbornSleep,
}

/** @type {Guide} */
const firstWeeks = {
  age: '1 to 6 weeks',
  feeds: {
    full: "As a very rough guide, breastfed babies should have at least 8 to 12 feeds every 24 hours in the first few weeks. On formula, follow your baby's lead.",
    short: "Breastfed: at least 8 to 12 feeds every 24 hours in the first few weeks. On formula: follow your baby's lead.",
  },
  wet: sixWet,
  poos: {
    full: 'Breastfed: at least 2 soft, yellow ones a day for the first few weeks, perhaps one at every feed. On formula: at least 1 a day and up to 5, firmer and darker.',
    short: 'Breastfed: at least 2 soft, yellow ones a day for the first few weeks. On formula: at least 1 a day and up to 5.',
  },
  sleep: newbornSleep,
}

/** @type {Guide} */
const toThreeMonths = {
  age: '6 weeks to 3 months',
  feeds: {
    full: 'As often, and for as long, as your baby wants. Babies vary a lot in how often and how much.',
    short: 'As often, and for as long, as your baby wants.',
  },
  wet: sixWet,
  poos: {
    full: "Breastfed: after about 6 weeks, some babies go several days without one. On formula: can go down to once a day after a few months. If they're soft, it isn't constipation. Under 8 weeks, ask your midwife, health visitor or GP if there's been none for 2 to 3 days.",
    short: "Breastfed: after about 6 weeks, some babies go several days without one. On formula: can go down to once a day after a few months. Under 8 weeks, ask your midwife, health visitor or GP if there's been none for 2 to 3 days.",
  },
  sleep: {
    full: 'Every baby is different, and some sleep much more than others. Most still wake again and again in the night for the first few months.',
    short: 'Some sleep much more than others. Most still wake again and again in the night for the first few months.',
  },
}

/** @type {Guide} */
const toSixMonths = {
  age: '3 to 6 months',
  feeds: {
    full: 'As often, and for as long, as your baby wants. Fewer night feeds as they grow.',
    short: 'As often, and for as long, as your baby wants.',
  },
  wet: {
    full: 'Still plenty of heavy, wet nappies. Fewer than usual can be a sign of dehydration, so call 111.',
    short: 'Still plenty of heavy, wet nappies. Fewer than usual can be a sign of dehydration, so call 111.',
  },
  poos: {
    full: "Breastfed: may go several days without one. On formula: can be about once a day. If they're soft, it isn't constipation.",
    short: 'Breastfed: may go several days without one. On formula: can be about once a day.',
  },
  sleep: {
    full: 'Some may sleep for 5 to 8 hours or longer at night, but not all.',
    short: 'Some may sleep for 5 to 8 hours or longer at night, but not all.',
  },
}

/** @type {Guide} */
const toOneYear = {
  age: '6 to 12 months',
  feeds: {
    full: 'Breast milk or formula, alongside solid foods from around 6 months. Some babies no longer need night feeds.',
    short: 'Breast milk or formula, alongside solid foods from around 6 months. Some babies no longer need night feeds.',
  },
  wet: {
    full: 'Fewer than usual can be a sign of dehydration, so call 111.',
    short: 'Fewer than usual can be a sign of dehydration, so call 111.',
  },
  poos: {
    full: 'Varies from day to day. By their first birthday, 2 a day is average.',
    short: 'Varies from day to day. By their first birthday, 2 a day is average.',
  },
  sleep: {
    full: 'Some sleep for around 15 hours, most of it at night.',
    short: 'Some sleep for around 15 hours, most of it at night.',
  },
}

export const allGuides = [firstWeek, firstWeeks, toThreeMonths, toSixMonths, toOneYear]

/** The guide for how old she is on `date`. Null if the birth date isn't set, is still to come, or was over a year ago. @param {import('./format.js').Baby} baby @param {string} date @returns {Guide|null} */
export function guideFor(baby, date) {
  const days = dayOfLife(baby, date)
  if (days == null) return null
  const months = monthsBetween(baby.born, date)
  return days < 7 ? firstWeek : days < 42 ? firstWeeks : months < 3 ? toThreeMonths : months < 6 ? toSixMonths : months < 12 ? toOneYear : null
}

/** "What to expect in the first week", "What to expect from 1 to 6 weeks". */
export const guideQuestion = (/** @type {Guide} */ guide) =>
  guide === firstWeek ? `What to expect in the ${guide.age.toLowerCase()}` : `What to expect from ${guide.age}`

/** What else to know in the first week. `day` is her day of life, or null if there's no telling. @param {Guide} guide @param {number|null} day @returns {string[]} */
export const guideNotes = (guide, day) => guide !== firstWeek ? [] : [
  ...(day == null || day <= 2 ? ["If your baby hasn't had a first poo or wee by 24 hours old, call your midwife or 111 straight away."] : []),
  "This app calls the day of birth day 0. Others may count it as day 1, so if you're between two days, go by the earlier one.",
]

/** Word for word from the NHS page guideSources.URGENT, complete and in its order, and credited as that. Add nothing to it. */
export const callAmbulanceIf = [
  'has swollen lips, tongue or throat with difficulty swallowing or talking',
  'is breathing very fast or has difficulty breathing – they may make grunting noises or suck in their tummy when they breathe',
  'has blue, grey, pale or blotchy (mottled) skin, lips or tongue – on black or brown skin, this may be easier to see on the palms of their hands or soles of their feet',
  'has skin that feels cold or damp (clammy) to touch',
  'has a rash that does not fade when you press it',
  'has a very high temperature – 38C or higher in babies under 3 months old, or 39C or higher in babies 3 to 6 months old',
  'has a very low temperature – less than 36C, or feels cold to touch or is shivery',
  'has a weak, high-pitched or continuous cry',
  'has fainted, is difficult to wake, or cannot be woken',
  'has not had a pee in the past 12 hours',
  'is having a seizure (fit)',
]

/** From other pages, so kept apart from the list above. */
export const alsoCallAmbulanceIf = [
  'has green or yellow-green vomit, or vomit with blood in it',
  'has yellow skin or eyes and is under 24 hours old, very sleepy, not feeding, floppy or stiff, or has no wet nappies',
]

export const askUrgentlyIf = [
  "isn't feeding, or refuses feeds",
  'has fewer wet nappies than usual, a sunken soft spot on their head, or few or no tears',
  "keeps being sick and can't keep milk down",
  "hasn't done a poo for around 3 days and has a swollen or sore tummy, or is straining or bleeding",
  'has blood in their poo',
  'has yellow skin or eyes, dark pee, or pale, creamy poo. Keep a bit of the poo to show them',
  'is over 3 months and has a high temperature (38C or more) with other signs of illness, or for 5 days or more',
]

export const talkToSomeoneIf = [
  "you're worried about feeding, or think your baby isn't getting enough milk",
  "your baby is under 8 weeks old and hasn't done a poo for 2 to 3 days, especially if they're gaining weight slowly",
  'their poos clearly change, such as very smelly, very watery or harder',
]

/** In the order to list them. */
export const guideSources = {
  FIRST_DAYS: { title: 'Breastfeeding: the first few days', reviewed: 'September 2026', url: 'https://www.nhs.uk/baby/breastfeeding-and-bottle-feeding/breastfeeding/the-first-few-days/' },
  ENOUGH_MILK: { title: 'Breastfeeding: is my baby getting enough milk?', reviewed: 'April 2026', url: 'https://www.nhs.uk/baby/breastfeeding-and-bottle-feeding/breastfeeding-problems/enough-milk/' },
  FORMULA: { title: 'Bottle feeding advice', reviewed: 'April 2024', url: 'https://www.nhs.uk/baby/breastfeeding-and-bottle-feeding/bottle-feeding/advice/' },
  FORMULA_QUESTIONS: { title: 'Formula milk: common questions', reviewed: 'September 2023', url: 'https://www.nhs.uk/baby/breastfeeding-and-bottle-feeding/bottle-feeding/formula-milk-questions/' },
  NAPPIES: { title: "How to change your baby's nappy", reviewed: 'August 2024', url: 'https://www.nhs.uk/baby/caring-for-a-newborn/how-to-change-your-babys-nappy/' },
  SLEEP: { title: 'Helping your baby to sleep', reviewed: 'January 2025', url: 'https://www.nhs.uk/baby/caring-for-a-newborn/helping-your-baby-to-sleep/' },
  SOLIDS: { title: "Your baby's first solid foods", reviewed: 'February 2026', url: 'https://www.nhs.uk/baby/weaning-and-feeding/babys-first-solid-foods/' },
  URGENT: { title: 'When to get urgent medical help for babies and children under 5', reviewed: 'August 2026', url: 'https://www.nhs.uk/baby/health/when-to-get-urgent-medical-help-for-babies-and-children-under-5/' },
  JAUNDICE: { title: 'Jaundice in babies', reviewed: 'March 2026', url: 'https://www.nhs.uk/conditions/jaundice-in-babies/' },
  REFLUX: { title: 'Reflux in babies', reviewed: 'June 2025', url: 'https://www.nhs.uk/conditions/reflux-in-babies/' },
  DEHYDRATION: { title: 'Dehydration', reviewed: 'May 2026', url: 'https://www.nhs.uk/conditions/dehydration/' },
  VOMITING: { title: 'Diarrhoea and vomiting', reviewed: 'December 2023', url: 'https://www.nhs.uk/symptoms/diarrhoea-and-vomiting/' },
  FEVER: { title: 'High temperature (fever) in children', reviewed: 'January 2024', url: 'https://www.nhs.uk/symptoms/fever-in-children/' },
}

/** The sentences around the lists on Android's page, for the same places. The helpline is 0300 100 0212; the credit links to guideSources.URGENT. */
export const guideWords = {
  rough: 'A rough guide only, not medical advice. If your baby came early or has been unwell, go by what your own midwife or doctor told you.',
  instincts: "Trust your instincts. If your baby is unwell and you think something is seriously wrong, get medical help straight away. You don't need a number in this app to be worried.",
  ambulance: 'Call 999 or go to A&E if your baby',
  credit: 'Information from the NHS website, as at 25/12/26',
  alsoAmbulance: 'Also call 999 if your baby',
  urgent: 'Call NHS 111, or ask for an urgent GP or midwife appointment, if your baby',
  worried: "Or call 111 if you're worried about any symptom or don't know what to do.",
  talk: 'Talk to your midwife, health visitor or GP if',
  helpline: 'The National Breastfeeding Helpline is open 24 hours a day, every day. They can help with mixed feeding too.',
  checked: 'We checked this guide against these pages in December 2026. They may have changed since, so tap one for the latest.',
  licence: 'Contains public sector information licensed under the Open Government Licence v3.0. This app is not made, checked or endorsed by the NHS.',
  /** Under the heading in the summary, after "First week". */
  everyBaby: 'A rough guide only. Every baby is different.',
  licenceUrl: 'https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/',
}
