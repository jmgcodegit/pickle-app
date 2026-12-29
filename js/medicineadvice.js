/**
 * What NHS pages say around medicines in general, word for word where it stands in quotation marks. All of it was read on 28 December 2026. Nothing here is about any one medicine, and
 * the app adds no advice of its own. Made from the Android app's domain/MedicineAdvice.kt: change nothing here.
 */
/** Said beside a time that nothing is logged for. */
export const MISSED_DOSE = 'The leaflet says what to do about a missed dose, or ask a pharmacist.'
export const ABOUT_MEDICINES = 'This is a memory aid. It shows what was typed from the box and what was logged, and knows nothing about any medicine. The label and whoever prescribed it come first.'

/** Page last reviewed 7 May 2026. */
export const breastfeedingPage = { title: 'Breastfeeding and medicines (NHS)', url: 'https://www.nhs.uk/baby/breastfeeding-and-bottle-feeding/breastfeeding-and-lifestyle/medicines/' }
export const TELL_PHARMACIST = 'Tell the pharmacist you are breastfeeding or pumping.'
/** Page last reviewed 21 June 2023, next review due 21 June 2026. */
const anaphylaxis = { title: 'Anaphylaxis (NHS)', url: 'https://www.nhs.uk/conditions/anaphylaxis/' }
/** Page last reviewed 15 October 2026. */
const clot = { title: 'Pulmonary embolism (NHS)', url: 'https://www.nhs.uk/conditions/pulmonary-embolism/' }
/** No review date on the page. */
const body = { title: 'Your body after the birth (NHS)', url: 'https://www.nhs.uk/pregnancy/labour-and-birth/your-body/' }
/** The page gives no date. */
const bleeding = { title: 'The early postnatal period (East Suffolk and North Essex NHS)', url: 'https://www.esneft.nhs.uk/leaflet/postnatal-information-for-the-early-postnatal-period/' }
/** Page last reviewed 26 April 2024. */
const suicidal = { title: 'Help for suicidal thoughts (NHS)', url: 'https://www.nhs.uk/mental-health/feelings-symptoms-behaviours/behaviours/help-for-suicidal-thoughts/' }
/** Page last reviewed 24 March 2026. */
const paracetamol = { title: 'Paracetamol for adults (NHS)', url: 'https://www.nhs.uk/medicines/paracetamol-for-adults/' }

export const CANT_WAIT = 'Ring 999 now'
/** Shortened only by leaving things out: the signs are the pages' own words. */
export const cantWait = [
  { heading: 'It may be a serious allergic reaction if', signs: [
    'your lips, mouth, throat or tongue suddenly become swollen',
    'you’re breathing very fast or struggling to breathe',
    'your throat feels tight or you’re struggling to swallow',
    'your skin, tongue or lips turn blue, grey or pale',
    'you suddenly become very confused, drowsy or dizzy',
  ] },
  { heading: 'It may be a blood clot in the lung or another serious condition if', signs: [
    'you have difficulty breathing which comes on suddenly',
    'you feel pain in your chest or upper back',
    'your heart is beating very fast',
    'someone has passed out',
  ] },
  { heading: 'After a birth', signs: ['sudden or very heavy blood loss from your vagina, possibly feeling faint, rapid heartbeat'] },
  { heading: 'If your life is in danger', signs: ['you have seriously harmed yourself, for example by taking a drug overdose, or you feel that you may be about to harm yourself'] },
]
export const BLEEDING_ELSE = 'Any other bleeding you are worried about: ring your maternity unit or midwife straight away.'

/** As the page about one common medicine says of that, and the leaflet of any. */
export const SAME_INGREDIENT = 'Two medicines with different names can have the same ingredient. A pharmacist can look over the whole list with you.'
export const TOO_MUCH = 'Taken more than the label says, or not sure? Ring 111.'
export const DONT_STOP = '“Do not stop taking prescribed medicines without talking to your GP.”'

export const medicineSources = [anaphylaxis, clot, body, bleeding, suicidal, breastfeedingPage, paracetamol]
