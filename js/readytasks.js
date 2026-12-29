/**
 * Tasks to choose from, all to be changed as wanted. What is about safety is word for word from the page it names, read on 28 December 2026. The app adds nothing to it, and where
 * the maker says less than the NHS, the NHS stands here. The same words as in the Android app (domain/ReadyTasks.kt).
 *
 * @typedef {{ title: string, steps?: string[], how?: string, again?: import('./tasks.js').Again, time?: number, daysOld?: number, guide?: boolean }} ReadyTask  daysOld: the last day, counted from the birth.
 */
const EVERY_DAY = { days: [1, 2, 3, 4, 5, 6, 7] }

export const readyTasks = /** @type {ReadyTask[]} */ ([
  {
    title: 'Change the steriliser water',
    steps: [
      'Pour the old solution away.',
      `Follow the manufacturer's instructions.`,
      'Milton tablets: Fill your unit with 5L of cold water, add 1 Milton Tablet. Let the tablet fully dissolve.',
      'Make sure there are no air bubbles trapped in the bottles or teats when putting them in the sterilising solution.',
      'Your steriliser should have a floating cover or a plunger to keep all the equipment under the solution.',
      'Leave feeding equipment in the sterilising solution for at least 30 minutes.',
    ],
    how: `Change the sterilising solution every 24 hours.\n\nFrom the NHS page on sterilising baby bottles, last reviewed 24 February 2023: https://www.nhs.uk/baby/breastfeeding-and-bottle-feeding/bottle-feeding/sterilising-baby-bottles/\n\nThe tablet is from Milton's own page: https://www.miltonbaby.co.uk/products/sterilising/sterilising-tablets/`,
    again: { every: 24, unit: 'hours', fromLast: true },
  },
  {
    title: 'Wash and sterilise the bottles and pump parts',
    steps: [
      'Clean bottles, teats and other feeding equipment in hot, soapy water as soon as possible after feeds.',
      'Use a clean bottle brush to clean bottles (only use this brush for cleaning bottles), and a small teat brush to clean the inside of teats.',
      'Rinse all your equipment in clean, cold running water before sterilising.',
      `Put it in the steriliser, and follow the manufacturer's instructions.`,
      'Wash and dry your hands before handling sterilised equipment.',
    ],
    how: `It's best to leave bottles and teats in the steriliser or pan until you need them.\n\nWhat can be sterilised of a pump is in its own booklet.\n\nFrom the NHS page on sterilising baby bottles, last reviewed 24 February 2023: https://www.nhs.uk/baby/breastfeeding-and-bottle-feeding/bottle-feeding/sterilising-baby-bottles/`,
    again: EVERY_DAY,
    time: 1200,
  },
  {
    title: 'How to make up a bottle',
    steps: [
      'Fill the kettle with at least 1 litre of fresh tap water (do not use water that has been boiled before).',
      'Boil the water. Then leave the water to cool for no more than 30 minutes, so that it remains at a temperature of at least 70C.',
      'Clean and disinfect the surface you are going to use.',
      `It's important that you wash your hands.`,
      'If you are using a cold-water steriliser, shake off any excess solution from the bottle and the teat, or rinse them with cooled boiled water from the kettle (not tap water).',
      'Stand the bottle on the cleaned, disinfected surface.',
      `Follow the manufacturer's instructions and pour the amount of water you need into the bottle. Double check that the water level is correct. Always put the water in the bottle first, while it is still hot, before adding the powdered formula.`,
      `Loosely fill the scoop with formula powder, according to the manufacturer's instructions, then level it using either the flat edge of a clean, dry knife or the leveller provided. Different formulas come with different scoops. Make sure you only use the scoop that comes with the formula.`,
      'Holding the edge of the teat, put it into the retaining ring, check it is secure, then screw the ring tightly onto the bottle. Make sure the ring is attached firmly.',
      'Cover the teat with the cap and shake the bottle until the powder is dissolved.',
      `It's important to cool the formula so it's not too hot to drink. Do this by holding the bottle (with the lid on) under cold running water.`,
      'Test the temperature of the formula on the inside of your wrist before giving it to your baby. It should be body temperature, which means it should feel warm or cool, but not hot.',
      'If there is any made-up formula left in the bottle after a feed, throw it away.',
    ],
    how: 'From the NHS page on making up baby formula, last reviewed 31 August 2023: https://www.nhs.uk/baby/breastfeeding-and-bottle-feeding/bottle-feeding/making-up-baby-formula/',
    guide: true,
  },
  {
    title: 'Refill the changing bag',
    steps: [
      'Nappies',
      'Wipes and nappy bags',
      'A change of clothes',
      'Muslins',
    ],
  },
  {
    title: 'Wash the babygrows',
    again: { every: 3, unit: 'days', fromLast: true },
  },
  {
    title: 'Empty the nappy bin',
    again: EVERY_DAY,
  },
  {
    title: 'Buy nappies',
  },
  {
    title: 'Buy wipes',
  },
  {
    title: 'Buy formula',
    how: 'The same one as now. Write its name here.',
  },
  {
    title: 'Vitamin D drops',
    how: 'Only if your midwife or health visitor said so. How much is what they told you, or what the bottle says.',
    again: EVERY_DAY,
    time: 540,
  },
  {
    title: 'Register the birth',
    how: 'All births in England, Wales and Northern Ireland must be registered within 42 days of the child being born.\n\nYou should do this at the local register office for the area where the baby was born or at the hospital before the mother leaves.\n\nYou should take your child’s personal child health record or ‘red book’ as some registrars may ask to see it.\n\nFrom GOV.UK: https://www.gov.uk/register-birth',
    daysOld: 42,
  },
  {
    title: 'Register the baby with a GP',
    how: 'Register your baby with your GP as early as possible in case you need their help.\n\nFrom the NHS page on services for new parents, last reviewed 27 April 2026: https://www.nhs.uk/baby/support-and-services/services-and-support-for-parents/',
  },
  {
    title: 'Where the nappies are',
    how: 'Upstairs: \nDownstairs: ',
    guide: true,
  },
  {
    title: 'How the pram folds',
    guide: true,
  },
])

/** Not saved yet. [today] and [born] are days since 1970, and [born] is null if nobody has said. @param {ReadyTask} ready @param {() => string} newId @returns {import('./tasks.js').Task} */
export function asTask({ title, steps = [], how = '', again = null, time = null, daysOld = null, guide = false }, newId, today, born) {
  const last = daysOld !== null && born !== null ? born + daysOld : null
  return {
    id: newId(), title, steps: steps.map((text) => ({ id: newId().slice(0, 8), text })), how, people: null, onlyThem: false,
    plan: again ? { day: today, time, again } : last === null ? null : { day: last, time: null, again: null },
    // Days before, as the office may be booked up.
    remind: daysOld === null ? [0] : [0, 7 * 24 * 60, 14 * 24 * 60], nag: null, guide, by: '', at: 0,
  }
}
