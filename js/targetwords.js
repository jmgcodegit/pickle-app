/**
 * The numbers, rules and words of "Milk in 24 hours", the weights and the trends. Those of web/test/targets.json, the one source for both apps, each checked against its page.
 * Change them there, and here to match: the tests compare the two. Days are days of life, both included. Used by js/targets.js, js/weights.js and js/trends.js.
 */

/** Millilitres in 24 hours for each kilogram. Beyond placeBelow and placeAbove it is said; null: never. */
export const usualPerKilo = [
  { fromDays: 0, toDays: 0, low: 5, middle: 15, high: 25, placeBelow: null, placeAbove: null },
  { fromDays: 1, toDays: 1, low: 10, middle: 25, high: 60, placeBelow: null, placeAbove: null },
  { fromDays: 2, toDays: 2, low: 35, middle: 50, high: 75, placeBelow: null, placeAbove: null },
  { fromDays: 3, toDays: 3, low: 70, middle: 90, high: 135, placeBelow: 35, placeAbove: null },
  { fromDays: 4, toDays: 4, low: 70, middle: 120, high: 140, placeBelow: 70, placeAbove: null },
  { fromDays: 5, toDays: 5, low: 90, middle: 135, high: 150, placeBelow: 70, placeAbove: null },
  { fromDays: 6, toDays: 6, low: 105, middle: 140, high: 175, placeBelow: 90, placeAbove: null },
  { fromDays: 7, toDays: 7, low: 120, middle: 150, high: 200, placeBelow: 105, placeAbove: 200 },
  { fromDays: 8, toDays: 182, low: 120, middle: 150, high: 200, placeBelow: 120, placeAbove: 200 },
]

/** No more than this in 24 hours, however heavy the baby. */
export const usualAtMost = [
  { milk: 'FORMULA', fromDays: 0, toDays: 182, low: 840, middle: 950, high: 1200 },
  { milk: 'EXPRESSED', fromDays: 28, toDays: 182, low: 700, middle: 750, high: 900 },
  { milk: 'MIXED', fromDays: 28, toDays: 182, low: 700, middle: 850, high: 1200 },
]

/** By the baby's age: after how many days a weight is an old one. */
export const weightOldAfter = [
  { fromDays: 0, toDays: 27, value: 14 },
  { fromDays: 28, toDays: 182, value: 35 },
]

/** By the baby's age: how many feeds a day to divide by if the log can't tell. */
export const usualFeeds = [
  { fromDays: 0, toDays: 83, value: 8 },
  { fromDays: 84, toDays: 125, value: 6 },
  { fromDays: 126, toDays: 182, value: 5 },
]

/** Millilitres in one feed, whatever the weight. Only for the first week: later no page says it for both milks. */
export const usualEachFeed = [
  { fromDays: 0, toDays: 0, low: 2, high: 10 },
  { fromDays: 1, toDays: 1, low: 5, high: 15 },
  { fromDays: 2, toDays: 2, low: 15, high: 30 },
  { fromDays: 3, toDays: 6, low: 30, high: 60 },
]

/** How many a day the guidance expects, by what the feeds were: any, anyBreastMilk or onlyFormula. */
export const guideRules = [
  { of: 'WET', fromDays: 1, toDays: 2, atLeast: 1, milk: 'any', words: 'UNICEF: 1 to 2 or more a day' },
  { of: 'WET', fromDays: 3, toDays: 4, atLeast: 3, milk: 'any', words: 'UNICEF: 3 to 4 or more a day' },
  { of: 'WET', fromDays: 5, toDays: 182, atLeast: 6, milk: 'any', words: 'NHS: at least 6 a day from day 5' },
  { of: 'POOS', fromDays: 1, toDays: 3, atLeast: 1, milk: 'any', words: 'UNICEF: 1 or more a day' },
  { of: 'POOS', fromDays: 4, toDays: 27, atLeast: 2, milk: 'anyBreastMilk', words: 'NHS: at least 2 a day in the first few weeks' },
  { of: 'POOS', fromDays: 4, toDays: 55, atLeast: 1, milk: 'onlyFormula', words: 'NHS: at least 1 a day on formula' },
  { of: 'FEEDS', fromDays: 1, toDays: 1, atLeast: 3, milk: 'any', words: 'UNICEF: at least 3 to 4 on the first day' },
  { of: 'FEEDS', fromDays: 2, toDays: 41, atLeast: 8, milk: 'anyBreastMilk', words: 'UNICEF: 8 to 12 a day' },
]

/** A loss of at least fromPercent and under toPercent of the weight at birth. As in "Worth a call" level 1 is for today and 2 for now; 0 only tells. */
export const weightLosses = [
  { fromPercent: 0, toPercent: 8, level: 0, title: 'Usual in the first days', text: 'Most babies lose some weight at first. It usually stops after 3 or 4 days, and most are back to birth weight by 3 weeks.', source: 'https://www.nice.org.uk/guidance/ng75/chapter/Recommendations' },
  { fromPercent: 8, toPercent: 10, level: 1, title: 'A bit more than most', text: 'Tell your midwife today, so they can look at how feeding goes. Many hospitals weigh again within a day or two.', source: 'https://www.sfh-tr.nhs.uk/media/dl2l4pdr/pil202508-03-nwl-neonatal-weight-loss-in-the-first-six-weeks.pdf' },
  { fromPercent: 10, toPercent: 12, level: 2, title: 'A tenth of birth weight or more', text: "Ring your midwife today, or 111 if you can't reach them. Your baby and a feed should be looked at. Hard to wake or not feeding? Call 999.", source: 'https://www.nice.org.uk/guidance/ng75/chapter/Recommendations' },
  { fromPercent: 12, toPercent: 100, level: 2, title: 'A lot of weight lost', text: 'Ring your midwife or 111 now: a doctor should see your baby today. Hard to wake, or not feeding? Call 999.', source: 'https://www.mkuh.nhs.uk/wp-content/uploads/2022/10/Weight-Management-in-the-Newborn-.pdf' },
]

export const weightStillFalling = { fromDays: 5, toDays: 27, level: 1, text: 'Lower than the last weight. Loss usually stops after 3 or 4 days. Ring your midwife today.', source: 'https://www.nice.org.uk/guidance/ng75/chapter/Recommendations' }

export const weightRegain = [
  { fromDays: 14, toDays: 20, level: 1, text: "Not back to birth weight yet. About 1 baby in 5 isn't at 2 weeks. Tell your midwife or health visitor, so they can look at feeding.", source: 'https://www.sfh-tr.nhs.uk/media/dl2l4pdr/pil202508-03-nwl-neonatal-weight-loss-in-the-first-six-weeks.pdf' },
  { fromDays: 21, toDays: 182, level: 2, text: 'Not back to birth weight by 3 weeks. Ring your midwife, health visitor or GP today. Hard to wake or not feeding? Call 999.', source: 'https://www.nhs.uk/baby/babys-development/height-weight-and-reviews/baby-height-and-weight/' },
]

/** What is often gained between those days, and what is said of less than slowBelow grams a day over at least minDays. */
export const weightGain = { fromDays: 14, toDays: 91, words: 'Often about 150 to 200 g a week in the first 3 months', minDays: 7, slowBelow: 20, slow: 'Slower than many babies. One weight can mislead: before or after a feed, or other scales. Ask your health visitor at the next chance.' }

/** For a time of up to so many days: the fewest whole ones in it that say anything. */
export const trendMinDays = [[3, 3], [7, 5], [14, 10], [30, 20]]
export const TREND_FACTOR = 2.5

/**
 * How much one day differs from the next without meaning anything: scatterShare of the average or, with scatterRoot, its square root, but at least scatterMin.
 * A change is only one if it is also changeShare of the average and change. A gap is in minutes.
 */
export const trendLines = [
  { of: 'ML', scatterShare: 0.15, scatterMin: 0, scatterRoot: false, changeShare: 0.1, change: 40 },
  { of: 'SIZE', scatterShare: 0.15, scatterMin: 0, scatterRoot: false, changeShare: 0.1, change: 10 },
  { of: 'GAP', scatterShare: 0.15, scatterMin: 0, scatterRoot: false, changeShare: 0.1, change: 20 },
  { of: 'FEEDS', scatterShare: 0.15, scatterMin: 1, scatterRoot: false, changeShare: 0, change: 1 },
  { of: 'WET', scatterShare: 0, scatterMin: 1.3, scatterRoot: false, changeShare: 0, change: 1 },
  { of: 'POOS', scatterShare: 0, scatterMin: 1.3, scatterRoot: true, changeShare: 0, change: 1 },
]

export const targetText = {
  inRange: "In the usual range for this weight. Babies differ, so go by your baby's cues, wet nappies and weight, not the number.",
  lowerEnd: "In the range, at the lower end. The NHS's rough guide is 150 to 200 ml per kg. Wet nappies and weight gain tell you more.",
  below: 'Less than usual for this weight. Is everything logged? If so, tell your midwife or health visitor today. Fewer wet nappies than usual? Ring 111.',
  belowUrgent: 'Hard to wake, not feeding, or no wee for 12 hours? Call 999 or go to A&E.',
  above: "More than usual for this weight. Some babies do take more. Let them stop when they show they've had enough; the bottle needn't be finished.",
  aboveMore: "Often sick after feeds, or you're not sure? Ask your midwife or health visitor. Don't cut down on your own.",
  firstDays: "Amounts are tiny at first and grow each day, so there's no judging by ml yet. Wet and dirty nappies tell you more.",
  firstWeek: 'In the first week the usual amount goes up day by day.',
  notAGoal: "A rough guide, not a goal. Go by your baby's cues, wet nappies and weight.",
  breast: "By bottle only. What your baby has at the breast isn't in this, so it can't say if it's a lot or a little.",
  missingAmount: "A bottle has no amount, so this can't say where your baby is in the range.",
  notCovered: 'Needs a full 24 hours in the log before it can compare.',
  earlyOrIll: "Born early, small, ill, jaundiced or very sleepy? These numbers aren't for them. Go by what your midwife or doctor told you.",
  lostTooMuch: 'While weight is being watched, go by the feeding plan from your midwife or doctor, not by this range.',
  byBirthWeight: 'Goes by birth weight until your baby is back to it.',
  noWeight: 'Add a weight to see the usual range. The last one in the red book will do.',
  oldWeight: 'Weighed {n} days ago. Your baby may be heavier now, so the range may be a little low. Got a newer weight? Add it.',
  noExtraWeighing: 'No need to weigh more often: after 2 weeks the NHS says at most once a month, unless your health visitor asks.',
  noCentiles: 'No centile lines here. Your health visitor plots those in the red book.',
  checked: 'From public NHS, NICE and other pages. Not checked by a clinician.',
  nhsLine: 'NHS: around 150 to 200 ml per kg a day from the end of the first week to 6 months',
}

/** Said beside more milk or more wet nappies in the first week. */
export const UP_IN_THE_FIRST_WEEK = 'Going up is expected in the first week'

export const targetSources = [
  { title: 'Sherwood Forest Hospitals NHS: How to use syringes and cups to feed your baby', url: 'https://www.sfh-tr.nhs.uk/media/3u2bmi2y/how-to-use-syringes-and-cups-to-feed-your-baby.pdf' },
  { title: 'Worcestershire Acute Hospitals NHS: Weight loss management for infants up to 4 weeks', url: 'https://apps.worcsacute.nhs.uk/KeyDocumentPortal/Home/DownloadFile/4526' },
  { title: 'NHS 111 Wales: Formula milk, common questions', url: 'https://111.wales.nhs.uk/livewell/pregnancy/bottleformulacommonquest/' },
  { title: 'Start4Life and UNICEF: Guide to bottle feeding', url: 'https://derbyshirehealthcareft.nhs.uk/download_file/view/1356/1177' },
  { title: 'HSE Ireland: How much breast milk to express', url: 'https://www2.hse.ie/babies-children/breastfeeding/expressing-pumping/how-much-breast-milk-express/' },
]

export const weightSources = [
  { title: 'NICE NG75: Faltering growth', url: 'https://www.nice.org.uk/guidance/ng75/chapter/Recommendations' },
  { title: 'Sherwood Forest Hospitals NHS: Neonatal weight loss in the first six weeks', url: 'https://www.sfh-tr.nhs.uk/media/dl2l4pdr/pil202508-03-nwl-neonatal-weight-loss-in-the-first-six-weeks.pdf' },
  { title: 'Milton Keynes University Hospital NHS: Weight management in the newborn', url: 'https://www.mkuh.nhs.uk/wp-content/uploads/2022/10/Weight-Management-in-the-Newborn-.pdf' },
  { title: "NHS: Your baby's weight and height", url: 'https://www.nhs.uk/baby/babys-development/height-weight-and-reviews/baby-height-and-weight/' },
  { title: 'HSE Ireland: Weight gain in breastfed babies', url: 'https://www2.hse.ie/babies-children/breastfeeding/a-good-start/weight-gain-breastfed-babies/' },
]
