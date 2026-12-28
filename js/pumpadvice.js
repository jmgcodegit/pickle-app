/**
 * What NHS pages say about how often to express, word for word, and never without being asked: only behind "More". Read on 28 December 2026. They are about building up milk for a
 * baby who isn't feeding at the breast. The app sets no target of its own, neither how often nor how much. The same words as in the Android app (domain/PumpAdvice.kt).
 */
const hints = { title: 'Expressing: hints, tips and more help (NHS)', url: 'https://www.nhs.uk/best-start-in-life/baby/feeding-your-baby/breastfeeding/expressing-your-breast-milk/hints-tips-and-more-help/' }
/** Approved 3 December 2025, version 4. */
const goldenRules = {
  title: 'Golden rules for expressing your milk (Cambridge University Hospitals NHS)',
  url: 'https://cuh.nhs.uk/patient-information/golden-rules-for-expressing-your-milk-if-your-baby-is-not-latching-at-your-breast-yet',
}
/** Last reviewed 17 March 2023. */
const mastitis = { title: 'Mastitis (NHS)', url: 'https://www.nhs.uk/conditions/mastitis/' }

export const PUMP_ABOUT = 'This is general advice for the time in which milk is building up, for a baby who isn\'t feeding at the breast. Your midwife knows you, and may say something else.'

/** `said` is as on the page. */
export const pumpAdvice = [
  { said: 'Aim to express 8 to 12 times within 24 hours (including once at night).', by: 'NHS, Best Start in Life', page: hints },
  { said: 'Express at least 8 to 10 times in a 24 hour period. This doesn’t have to be every three hours - you can fit the expressing around you.', by: 'Cambridge University Hospitals', page: goldenRules },
  { said: 'Avoid gaps of longer than four hours during the day and six hours during the night between expressing.', by: 'Cambridge University Hospitals', page: goldenRules },
]

export const PUMP_ASK = 'Questions about pumping, or if it hurts: your midwife or health visitor, or the National Breastfeeding Helpline, 24 hours a day.'
export const PUMP_HELPLINE = '0300 100 0212'

/** The signs, and when to ring, are the page's. */
export const PUMP_CALL = 'A swollen area on a breast that is hot and painful to touch, perhaps red, perhaps with a high temperature, aches or shivers, can be mastitis. ' +
  'Ask for an urgent GP appointment or ring 111 if you have that and feel very unwell, or it is getting worse quickly. ' +
  'See a GP if it isn\'t starting to get better after 12 to 24 hours of treating it at home.'

export const pumpSources = [hints, goldenRules, mastitis]
