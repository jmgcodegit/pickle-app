/**
 * What an ordinary note is about, worked out from its words whenever it is drawn, by plain rules and offline. Nothing is stored, and the words stay as
 * they were written. When unsure a note is just a note: a wrong symbol is worse than none.
 *
 * The same as domain/NoteMeaning.kt and domain/Fever.kt in the Android app, rule for rule: test/notes-cases.json holds both to it. Pure, like domain.js.
 *
 * @typedef {import('./format.js').Entry} Entry
 * @typedef {'TEMPERATURE'|'WEIGHT'|'MEDICINE'|'VISIT'|'QUESTION'|'MILESTONE'|'SICK'|'PLAIN'|'PUMP'} NoteKind  PUMP is the mother's: she pumped, or when she means to. Never anything the baby had.
 * @typedef {{ kind: NoteKind, heading: string, rest: string, visitor: string|null, chosen: boolean }} NoteMeaning
 *   heading: short, "36.9 °C" or "Midwife visit". rest: what else the note says, or all of it where nothing can be left out without losing sense, or the name of
 *   the kind if there is nothing else. visitor: who came, if the words tell of a visit, whatever else they are about. chosen: by hand, with a marker word.
 */
import { HOUR, dateOf, ml } from './format.js'
import { readMarked, wordsOf } from './marked.js'
import { mlOf } from './pump.js'

/** @type {Record<NoteKind, string>} */
export const NOTE_KINDS = { TEMPERATURE: 'Temperature', WEIGHT: 'Weight', MEDICINE: 'Medicine', VISIT: 'Visit', QUESTION: 'Question', MILESTONE: 'Milestone', SICK: 'Unwell', PLAIN: 'Note', PUMP: 'Pumping' }

const known = new Map()
/** The same few notes are drawn again and again. @param {string|null|undefined} text @returns {NoteMeaning} */
export function noteMeaning(text) {
  const said = (text ?? '').trim()
  let found = known.get(said)
  if (!found) {
    if (known.size > 500) known.clear()
    known.set(said, found = work(said))
  }
  return found
}

const make = (kind, heading, rest, visitor = null) => ({ kind, heading, rest, visitor, chosen: false })

function work(said) {
  const marker = markerOf(said)
  if (!marker) return meaningOf(said)
  const { kind } = marker
  const label = NOTE_KINDS[kind]
  const content = said.slice(marker.length).trim()
  const marked = kind === 'QUESTION' || kind === 'VISIT' || kind === 'PUMP' ? readMarked(said) : null
  const read = marked && kind === 'PUMP' ? make(kind, marked.type === 'pumpPlan' ? 'Pumping plan' : ['Pumped', mlOf(marked) !== null && ml(mlOf(marked))].filter(Boolean).join(' '), wordsOf(marked))
    : marked ? make(kind, label, wordsOf(marked), marked.who ?? null)
    : kind === 'TEMPERATURE' ? measured(temperatures(content, true), kind, content)
      : kind === 'WEIGHT' ? measured(weights(content, true), kind, content)
        : kind === 'MEDICINE' ? medicine(content, true) : null
  return { ...make(kind, read?.heading ?? label, begin(read?.rest ?? content) || label, read?.visitor ?? null), chosen: true }
}

function meaningOf(said) {
  const text = plain(said)
  const of = (kind, heading = NOTE_KINDS[kind]) => make(kind, heading, said)
  const asks = text.endsWith('?')
  if (askSomeone.test(text) || (asks && questionWord.test(text))) return of('QUESTION')
  const visit = visitIn(said, text)
  const warmth = measured(temperatures(said), 'TEMPERATURE', said)
  if (warmth) return { ...warmth, visitor: visit?.visitor ?? null }
  if (visit && !(asks && matches(oneSentence, text))) return visit
  if (asks) return of(text.includes(' ') && !doubt.test(text) ? 'QUESTION' : 'PLAIN')
  const sick = sickness(text)
  return measured(weights(said), 'WEIGHT', said) ?? medicine(said) ?? (isMilestone(text) ? of('MILESTONE') : sick ? of('SICK', sick) : remark(said, text) ?? of('PLAIN'))
}

// ---- Words ----

const re = (source, flags = '') => new RegExp(source, flags)
/** All of it. */
const matches = (it, text) => re(`^(?:${it.source})$`).test(text)
const all = (it, text) => [...text.matchAll(re(it.source, 'g'))]

const TEMP = String.raw`(?:temps?|tmp|temperatures?|temprature|temperture|tempature|temperatur|temparature|temperatue|tempreture|temparture|fever(?:s|ish)?|thermometer)`
const WEIGH = String.raw`(?:weigh(?:ed|s|ts?|ing)?|wieght|wieghed|weigth|weigt|wt)`
/** Whoever a note might also be about. */
const OTHERS = String.raw`(?:mum|mummy|mam|mom|mama|dad|daddy|papa|nana|nan|nanny|gran|granny|grandma|grandad|grandpa|sister|brother|sibling|husband|wife|partner|hubby|aunty|auntie|aunt|uncle|cousin|toddler|dog|cat)`
const WEEKDAY = String.raw`(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|mon|tues|tue|weds|thurs|thu|fri)`
const MONTH = String.raw`(?:january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|apr|jun|jul|aug|sept|sep|oct|nov|dec)`
const SEEN = String.raw`(?:mid ?wi(?:fes|fe|ves|ve|f)|mw|health visitor|hv|gp|doctor|dr|lactation consultant|consultant|pa?ediatrician|nurse|hospital|clinic)`
/** What else has a temperature. */
const WARM = String.raw`(?:room|bedroom|nursery|bath|water|bottle|milk|formula|outside|outdoors|weather|oven|steriliser|sterilizer|washing|wash|machine|fridge|car|heatwave|house|flat|heating|incubator|pool|thermostat|radiator|sun|sunny|pram|tea|kettle|tog)`
/** What else has a weight. */
const HEAVY = String.raw`(?:car ?seat|seat|pram|buggy|pushchair|parcel|bags?|box|suitcase|nappies|formula|tubs?|tins?|powder|rice|mince|flour|dinner|limit|lift|lifting|carry|carrying|shopping|milk|bought|buy|scales?)`

const askSomeone = re(String.raw`^(?:(?:i |we )?(?:need|want|must|remember|don't forget|dont forget|have|got|to)(?: to)? )?ask:? (?:(?:the |our |my )?${SEEN}|whether|if|about|why|how|when|what|which|where)\b|^questions? (?:for|about|whether|if)\b|^q ?:`)
const questionWord = re(String.raw`^(?:is|isn't|are|aren't|can|could|should|shall|do|does|did|why|what|when|how|which|who|where|will|would|has|have|any|may)\b`)
const oneSentence = /[^.,;!]*/
/** "Wet nappy at 3?" isn't something to ask anybody. */
const doubt = re(String.raw`\b(?:maybe|perhaps|not sure|think)\b|\d ?(?:am|pm)? ?\?+$`)
const negative = re(String.raw`\b(?:no|not|didn'?t|don'?t|doesn'?t|hasn'?t|haven'?t|wasn'?t|isn'?t|won'?t|can'?t|without|forgot|forgotten|missed|skip|skipped|never|refused|stopped)\b`)
const adult = re(String.raw`\b(?:i|my|me|mine|myself|${OTHERS}s?)\b`)
const planned = re(String.raw`\b(?:tomorrow|coming|will|going to|next|due|booked|book|appointment|between|cancelled|on (?:the )?\d|${WEEKDAY}|\d+(?:st|nd|rd|th)? ${MONTH})\b`)

/** As long as what was written, so that a place in it is a place in the note. */
const plain = (text) => text.replace(/[A-Z’‘\u00A0\t\r\n]/g, (it) => (it >= 'A' && it <= 'Z' ? it.toLowerCase() : it === '’' || it === '‘' ? "'" : ' '))

const joint = re(String.raw`^[\s,.;:!?–—✓✔-]+(?:(?:and|but|so) )?`)
/** What follows a heading, on its own: "At quarter past two". */
const begin = (text) => text.replace(joint, '').trim().replace(/^[a-z]/, (it) => it.toUpperCase())

const breaks = re(String.raw`[,;!?]|\.(?= |$)| (?:and|then|but) `)
/** The words before a place in the text, no further back than where the clause begins. */
function before(text, at) {
  const last = all(breaks, text.slice(0, at)).at(-1)
  return text.slice(last ? last.index + last[0].length : 0, at)
}

// ---- Numbers ----

const SMALL = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ')
const TENS = 'twenty thirty forty fifty sixty seventy eighty ninety'.split(' ')

/** "Thirty six point eight", for a note without a digit. As in voice/Numbers.kt, as far as anything here is measured. */
function inDigits(text) {
  if (/\d/.test(text)) return text
  const words = text.split(' ')
  const underHundred = (i) => {
    if (SMALL.includes(words[i])) return [SMALL.indexOf(words[i]), i + 1]
    const ten = (TENS.indexOf(words[i] === 'fourty' ? 'forty' : words[i]) + 2) * 10
    if (ten < 20) return null
    const unit = SMALL.indexOf(words[i + 1])
    return unit > 0 && unit < 10 ? [ten + unit, i + 2] : [ten, i + 1]
  }
  const out = []
  for (let i = 0; i < words.length;) {
    let read = words[i] === 'a' && words[i + 1] === 'hundred' ? [1, i + 1] : underHundred(i)
    if (!read) { out.push(words[i++]); continue }
    if (words[read[1]] === 'hundred') {
      const rest = underHundred(words[read[1] + 1] === 'and' ? read[1] + 2 : read[1] + 1)
      read = [read[0] * 100 + (rest?.[0] ?? 0), rest?.[1] ?? read[1] + 1]
    }
    let digits = ''
    let at = read[1] + 1
    if (words[read[1]] === 'point') for (let digit; (digit = words[at] === 'oh' ? [0, at + 1] : underHundred(at)); at = digit[1]) digits += digit[0]
    out.push(digits ? `${read[0]}.${digits}` : String(read[0]))
    i = digits ? at : read[1]
  }
  return out.join(' ')
}

const figure = re(String.raw`\d+(?:[.,]\d+)*`)
const phoneNumber = re(String.raw`(?:\+|\b0)\d[\d ()-]{6,}\d`)
/** A price, "size2", or the second half of "12:38", "27/12" and "38+2". */
const notMeasured = re(String.raw`[£$a-z]$|\d[:+]$|(?:^|[^.,\d])\d+/$`)
const goesOn = re(String.raw`^[:+]\d|^/\d+(?![.,\d])`)
/** "Temp38.2" */
const glued = re(String.raw`\b(?:${TEMP}|${WEIGH})$`)
const otherUnit = re(String.raw`^ ?(?:hours?|hrs?|h|weeks?|wks?|days?|months?|mins?|minutes?|secs?|seconds?|mls?|oz|ounces?|lbs?|pounds?|kgs?|kilos?|grams?|g|cm|mm|m|inch(?:es)?|%|percent|pence|p|am|pm|times|years?|st|nd|rd|th|o'clock|x|drops?|${MONTH})(?![a-z])`)

function figures(text) {
  const phones = all(phoneNumber, text)
  return all(figure, text).filter((it) => {
    return !notMeasured.test(text.slice(0, it.index).replace(glued, ' ')) && !goesOn.test(text.slice(it.index + it[0].length)) && !phones.some((phone) => it.index >= phone.index && it.index < phone.index + phone[0].length)
  }).map((it) => ({ digits: it[0], from: it.index, to: it.index + it[0].length }))
}

/**
 * A heading of what was measured, and the rest.
 * Each reading is { shown, value, from, to, clear: fit to be a heading, sure: the baby's own, and new, under: written as "under" value }.
 * @returns {NoteMeaning|null}
 */
function measured({ list, text, opening, anyway = false }, kind, said) {
  const shown = list.filter((it) => it.clear)
  if (!shown.length) return anyway ? make(kind, NOTE_KINDS[kind], said) : null
  const one = shown.length === 1 && matches(opening, text.slice(0, shown[0].from)) ? shown[0] : null
  // A number written as words moves everything behind it.
  const rest = !one ? said : matches(opening, plain(begin(text.slice(one.to)))) ? NOTE_KINDS[kind] : text.length === said.length ? begin(said.slice(one.to)) : said
  return make(kind, [...new Set(shown.map((it) => it.shown))].slice(0, 3).join(', '), rest)
}

// ---- Temperature ----

const temp = re(String.raw`\b${TEMP}(?![a-z])`)
const degrees = re(String.raw`^ ?(?:(?:°|º|degrees?|deg)(?: ?(?:celsius|centigrade|c|fahrenheit|f)\b)?|(?:celsius|centigrade|c|fahrenheit|f)\b)`)
const tempFigure = re(String.raw`\d{2,3}(?:\.\d{1,2})?`)
const tempOpening = re(String.raw`(?:(?:she|he|her|his|the|baby|[a-z]+'s) )*(?:${TEMP}(?![a-z])\.?)?(?: (?:is|was|now|of|at|taken|reading|says|read))*[ :=–-]*`)
const hers = re(String.raw`\b(?:her|his|baby|baby'?s) ${TEMP}\b`)
const someoneElses = re(String.raw`\b(?:my|${OTHERS}(?:'?s)?) (?:own )?${TEMP}\b|\b(?:i|${OTHERS})(?:'ve|'s| have| has| had)?(?: got)? (?:a|the) (?:high |slight |bit of a )?${TEMP}\b|\b(?:i'm|i am|i was|me|${OTHERS})(?:'s| is| was)?[: ]*$`)
/** Neither the bath she had before nor the milk she drank is what was measured. */
const aside = re(String.raw`(?:after|before|since|during|post) (?:(?:her|his|the|a) )?${WARM}\b|\d+ ?(?:ml|oz)(?: of)?(?: expressed| breast)?(?: milk| formula)?`)
const warm = re(String.raw`\b${WARM}\b`)
const somewhere = re(String.raw`^(?:in|of|for|on)(?: the| our| her| a)? ${WARM}\b|^(?:outside|outdoors|out)\b`)
const supposed = re(String.raw`\b(?:if|should|unless|until|aim|target|limit|supposed|normal (?:body )?${TEMP}|normal (?:is|range))\b|\bnot $`)
const over = re(String.raw`\b(?:over|above|more than|higher than|at least) $`)
const under = re(String.raw`\b(?:under|below|less than|lower than) $`)
const orMore = re(String.raw`^ ?or (?:more|over|above|higher)\b`)
const before24h = re(String.raw`\b(?:yesterday|last (?:night|week)|days? ago|earlier this week|${WEEKDAY})\b`)
const somebodys = re(String.raw`\b([a-z]+)'s ${TEMP}\b`)
const nobodys = ['baby', 'she', 'he', 'it', 'today', 'tonight', 'morning', 'evening']
/** A number that begins the note, or is all that is said of her. */
const firstFigure = re(String.raw`^(?:(?:baby|she|he)(?:'?s| is| was)? )?(?:now |still )?\d\d[.,]\d\d?(?![\d.,])|^(?:baby|she|he)(?:'?s| is| was) (?:now |still )?\d\d[.!? ]*$`)
/** How a baby with a fever, or far too cold, is described. Beside a number it is worth asking. */
const burning = re(String.raw`\b(?:hot|boiling|burning|111|999|a&e)\b`)
const unlikeHer = re(String.raw`\b(?:warm|cold|shivery|clammy|floppy|sleepy|drowsy|limp|(?:under|in) (?:her |his |the )?(?:arm|armpit|ear)|armpit|forehead)\b`)
const hotThing = re(String.raw`\b${WARM} (?:is |was |too |very |a bit |quite |still )*(?:hot|warm|cold|boiling)\b|\b(?:hot|warm|cold|boiling) (?:day|night|${WARM})\b`)
const aboutUs = re(String.raw`^(?:i|i'm|my|me|${OTHERS})\b`)
const sheOrHe = re(String.raw`\b(?:she|he|her|his|him|baby)\b`)

/** What was measured on the baby, as far as the words tell. [name] is the baby's, for "Pickle's temp". */
function temperatures(said, marked = false, name = '') {
  const text = inDigits(plain(said))
  const named = marked || temp.test(text)
  // Nobody said temperature, but a worried parent may not: then it asks.
  const worrying = !named && !hotThing.test(text) && !(aboutUs.test(text) && !sheOrHe.test(text))
  const isBurning = worrying && burning.test(text)
  const isPerhaps = isBurning || (worrying && unlikeHer.test(text))
  const opens = !named && firstFigure.test(text)
  const doubtful = text.endsWith('?') || adult.test(text) || before24h.test(text) || all(somebodys, text).some((it) => !nobodys.includes(it[1]) && it[1] !== plain(name))
  const found = figures(text)
  const list = found.map((it, i) => {
    // "38 5" was dictated.
    const next = found[i + 1]
    const point = next && it.digits.length === 2 && next.digits.length === 1 && text.slice(it.to, next.from) === ' ' && !otherUnit.test(text.slice(next.to)) ? next : null
    const digits = point ? `${it.digits}.${point.digits}` : it.digits.replaceAll(',', '.')
    const unit = degrees.exec(text.slice((point ?? it).to))?.[0] ?? ''
    const to = (point ?? it).to + unit.length
    const after = text.slice(to)
    if (!matches(tempFigure, digits) || (!unit && (otherUnit.test(after) || (!named && !isBurning && !(isPerhaps && digits.includes('.')) && !(opens && i === 0))))) return null
    const written = Number(digits)
    const scale = unit.replace(/[ °º]/g, '').replace(/deg(?:rees?)?/, '').slice(0, 1)
    const isFahrenheit = scale === 'f' || (!scale && written >= 93 && written <= 110)
    // "Temp 385" has lost its point.
    const pointless = !isFahrenheit && !digits.includes('.') && written >= 340 && written <= 429
    const value = isFahrenheit ? Math.round(((written - 32) * 500) / 9) / 100 : pointless ? written / 10 : written
    const clause = before(text, it.from)
    const isUnder = under.test(clause)
    if (value < 32 || value > 43 || (isUnder && value > 36) || supposed.test(clause)) return null
    if (warm.test(clause.replace(re(aside.source, 'g'), ' ')) || (!named && (hotThing.test(text) || somewhere.test(after.trimStart()) || (!isPerhaps && warm.test(text))))) return null
    if (someoneElses.test(clause) || (someoneElses.test(text.slice(0, it.from)) && !hers.test(text))) return null
    const isOver = over.test(clause)
    const exact = !isUnder && !pointless && !isOver && !orMore.test(after) && !somewhere.test(after.trimStart())
    return {
      shown: `${isUnder ? 'under ' : isOver ? 'over ' : ''}${pointless ? `${digits.slice(0, 2)}.${digits.slice(2)}` : digits} °${isFahrenheit ? 'F' : 'C'}`, value, from: it.from, to,
      clear: exact && (named || Boolean(unit && (digits.includes('.') || sheOrHe.test(text)))),
      sure: marked || (exact && named && !doubtful), under: isUnder,
    }
  }).filter(Boolean)
  return { list, text, opening: tempOpening }
}

// ---- Weight ----

const weigh = re(String.raw`\b${WEIGH}(?![a-z])`)
const weightOpening = re(String.raw`(?:(?:she|he|her|his|the|new|today's|baby|[a-z]+'s) )*(?:${WEIGH}(?![a-z]))?(?: in\b)?(?: (?:is|was|now|today|of|her|him|at))*[ :=–-]*`)
const kilos = re(String.raw`^ ?(?:kgs?|kilos?|kilograms?|kilogrammes?)(?![a-z])`)
const grams = re(String.raw`^ ?(?:g|gr|grams?|grammes?|gms?)(?![a-z])`)
const pounds = re(String.raw`^ ?(?:lbs?|pounds?)(?![a-z])`)
const ounces = re(String.raw`^[ ,]*(\d{1,2})(?![\d.])( ?(?:oz|ounces?)(?![a-z]))?`)
const percent = re(String.raw`^ ?(?:%|percent)`)
const changed = re(String.raw`\b(?:up|down|gained?|gaining|lost|losing|loss|gain|put on|dropped|plus|minus)\b(?: (?:by|of|about|another|a|just|only|around|nearly|almost|over))*[ +-]*$`)
const changing = re(String.raw`^ ?(?:up|down|more|less|heavier|lighter|gain|loss|lost|gained|since)\b(?! (?:by |from |to |of )?\d)`)
const wished = re(String.raw`\b(?:should|target|aim|needs? to|if|until|when|wants?|limit|not|by ${WEEKDAY})\b`)
const heavy = re(String.raw`\b${HEAVY}\b`)
const birthWeight = re(String.raw`\bbirth ?${WEIGH}\b[a-z :]*$`)
/** "3.42 kg, birth weight", but not "3.3 kg, birth weight 3.42 kg", where that is the other one. */
const asBirthWeight = re(String.raw`^[ ,;:(–-]*(?:(?:is|was|that's|as) )?(?:(?:her|his|the|baby's) )?(?:birth ?${WEIGH}|(?:at|when) (?:birth|born))\b(?![a-z :,=]*\d)`)
const asBorn = re(String.raw`\b(?:born|at birth)(?: (?:at|on|was|is|she|he|weigh(?:ed|ing|t)?))*[ ,:=-]*$`)
const justNamed = re(String.raw`\b${WEIGH}(?: (?:is|was|now|today|of))*[ :=-]*$`)
const thousands = re(String.raw`\d{3,5}|\d{1,2}[.,]\d{3}`)

function weights(said, marked = false) {
  const { text, list, anyway } = allWeights(said, marked)
  const best = list.find((it) => !birthWeight.test(text.slice(0, it.from))) ?? list[0]
  return { list: best ? [best] : [], text, opening: weightOpening, anyway }
}

function allWeights(said, marked) {
  const text = inDigits(plain(said))
  const named = marked || weigh.test(text)
  const aboutElse = (words) => adult.test(words) || heavy.test(words)
  let anyway = false
  const list = figures(text).map((it) => {
    const head = text.slice(0, it.from)
    const clause = before(text, it.from)
    const after = text.slice(it.to)
    if (aboutElse(named ? head : text) || wished.test(clause)) return null
    const [kg, g, lb, of100] = [kilos, grams, pounds, percent].map((unit) => unit.exec(after)?.[0])
    const unit = kg ?? g ?? lb ?? of100
    if (unit !== undefined && (changed.test(clause) || changing.test(after.slice(unit.length)))) { anyway = true; return null }
    const shown = it.digits.replaceAll(',', '.')
    const value = Number(shown)
    if (Number.isNaN(value)) return null
    const hasPoint = shown.includes('.')
    // "3,420 g"
    const whole = matches(thousands, it.digits) ? Number(shown.replace('.', '')) : 0
    const reading = (words, kilograms, length = 0) => ({ shown: words, value: kilograms, from: it.from, to: it.to + length, clear: true, sure: true, under: false })
    if (kg !== undefined) return (named ? value >= 0.4 && value <= 15 : hasPoint && value >= 1.5 && value <= 12) ? reading(`${shown} kg`, value, kg.length) : null
    if (g !== undefined) return (named ? whole >= 400 && whole <= 15_000 : whole >= 1500 && whole <= 6000 && !head.trim() && !after.slice(g.length).trim()) ? reading(`${whole} g`, whole / 1000, g.length) : null
    if (lb !== undefined) {
      const rest = after.slice(lb.length)
      const found = hasPoint ? null : ounces.exec(rest)
      const oz = found && Number(found[1]) < 16 && (found[2] || !otherUnit.test(rest.slice(found[0].length))) ? found : null
      if (value < 1 || value > 30 || (!named && !oz)) return null
      return oz ? reading(`${shown} lb ${oz[1]} oz`, (value + Number(oz[1]) / 16) * 0.45359237, lb.length + oz[0].length) : reading(`${shown} lb`, value * 0.45359237, lb.length)
    }
    // "Weight 3.42" or "weight 3420", but "weighed at 3.30" is a time.
    if ((!justNamed.test(head) && !(marked && !head.trim())) || unit !== undefined || otherUnit.test(after)) return null
    if (hasPoint && value >= 1.5 && value <= 12) return reading(`${shown} kg`, value)
    return whole >= 1500 && whole <= 9999 ? reading(`${whole} g`, whole / 1000) : null
  }).filter(Boolean)
  return { text, list, anyway }
}

// ---- Medicine ----

const medicines = [
  ['Vitamin D', String.raw`vit[a-z]*\.? ?d3?`],
  ['Vitamin K', String.raw`vit[a-z]*\.? ?k`],
  ['Vitamin drops', String.raw`abidec|dalivit`],
  ['Calpol', String.raw`calpol`],
  ['Paracetamol', String.raw`par[ae]cet[aeo]mol`],
  ['Infacol', String.raw`infacol`],
  ['Gripe water', String.raw`gripe ?water`],
  ['Ibuprofen', String.raw`ibuprofen|nurofen`],
  ['Antibiotics', String.raw`antibiotics?|amoxicillin|flucloxacillin`],
  ['Gaviscon', String.raw`gaviscon`],
  ['Colief', String.raw`colief`],
  ['Dentinox', String.raw`dentinox`],
  ['Lactulose', String.raw`lactulose`],
  ['Nystatin', String.raw`nystatin`],
].map(([name, pattern]) => [name, re(String.raw`\b(?:${pattern})(?![a-z0-9])`)])
const vaccination = re(String.raw`\b(?:jabs?|vaccin[a-z]*|immuni[sz]ations?|injections?)\b`)
const someMedicine = re(String.raw`\b(?:medicine|medication|meds)\b`)
const given = re(String.raw`\b(?:gave|given|had|took|taken|dose|done|got|after)\b`)
const giving = re(String.raw`\b(?:i|we|${OTHERS}) (?:just |have |has )?(?:gave|given)\b`)
const notNow = re(String.raw`\b(?:buy|need|needs|needed|order|ordered|run out|ran out|out of|more|pick up|collect|tomorrow|next|due|booked|book|remember|reminder|should|if|when|until|prescription|start|chemist|pharmacy|ask|asked|will|on (?:the )?\d|${WEEKDAY}|\d+(?:st|nd|rd|th)? ${MONTH})\b`)
const aboutIt = re(String.raw`^ ?(?:is|are|isn't|expires?|leaflet|bottle|syringe|in the|on the|works?|helps)\b`)
const medicineOpening = re(String.raw`(?:(?:i|we|${OTHERS}) )?(?:just )?(?:gave|given|had|took|done)?(?: ?(?:her|him|his|baby|the|some))* ?`)
const medicineTail = re(String.raw`^(?: (?:drops?|syrup|suspension))?(?: (?:was|all))?(?: (?:given|done|taken|had))?(?![a-z])`)

function medicine(said, marked = false) {
  const text = plain(said)
  if (!marked && (negative.test(text) || notNow.test(text) || adult.test(text.replace(re(giving.source, 'g'), ' ')))) return null
  const named = medicines.map(([name, pattern]) => ({ name, found: pattern.exec(text) })).filter((it) => it.found).sort((a, b) => a.found.index - b.found.index)[0]
  if (named) {
    const { name, found } = named
    const end = found.index + found[0].length
    const tail = text.slice(end)
    if (!marked && aboutIt.test(tail)) return null
    if (!matches(medicineOpening, text.slice(0, found.index))) return make('MEDICINE', name, said)
    return make('MEDICINE', name, begin(said.slice(end + (medicineTail.exec(tail)?.[0].length ?? 0))) || NOTE_KINDS.MEDICINE)
  }
  if (marked || !given.test(text)) return null
  return vaccination.test(text) ? make('MEDICINE', 'Vaccination', said) : someMedicine.test(text) ? make('MEDICINE', NOTE_KINDS.MEDICINE, said) : null
}

// ---- Visits, and what was said ----

const visitors = [
  ['Midwife', String.raw`mid ?wi[a-z]*|mw`],
  ['Health visitor', String.raw`health visitor|hv`],
  ['GP', String.raw`gp`],
  ['Doctor', String.raw`doctor|dr`],
  ['Lactation consultant', String.raw`lactation consultant`],
  ['Consultant', String.raw`consultant`],
  ['Paediatrician', String.raw`pa?ediatrician`],
  ['Nurse', String.raw`nurse`],
  ['Hospital', String.raw`hospital`],
  ['Clinic', String.raw`clinic`],
].map(([name, pattern]) => [name, re(pattern)])
const visitorIn = (words) => visitors.find(([, pattern]) => matches(pattern, words))?.[0] ?? null

const came = re(String.raw`(?:^|[.,;!] ?| and )(?:the |our |a )?(${SEEN})(?: (?!(?:brown|who|never|didnt|hasnt|not|nearly|almost|only|still|and|said|rang|is|has|visit|came|been|just)\b)[a-z]+)?(?:'s| has| have| is| was)?(?: just| already| finally)? (been|came|visited|visit|popped (?:in|round|by|over)|stopped by|dropped (?:in|by)|here|arrived|left(?= at|,|$))(?: (?:round|over|in|by|again|to see (?:us|her|him|baby)|to visit)\b)*(?![a-z'])`)
const went = re(String.raw`(?:^|[.,;!] ?| and )(?:we |i )?(?:just )?(?:saw|seen by|went to(?: see)?|been to(?: see)?|visited|visited by|visit from|back from) (?:the |our |a )?(${SEEN})(?![a-z'])(?! (?:car park|shop|bag|parking))`)

function visitIn(said, text) {
  const isPlan = planned.test(text)
  const byThem = came.exec(text)
  const there = went.exec(text)
  const found = byThem && (byThem[2] !== 'visit' || !isPlan) ? byThem
    : there && !isPlan && !adult.test(text.slice(there.index + there[0].length).split(',')[0]) ? there : null
  if (!found) return null
  const who = visitorIn(found[1])
  return make('VISIT', `${who} visit`, found.index === 0 ? begin(said.slice(found[0].length)) || NOTE_KINDS.VISIT : said, who)
}

const remarked = re(String.raw`^(?:the |our |a )?(${SEEN})(?: (?:is|was|just|also|really|very|has))* (?:said|says|rang|called|phoned|told|advised|advises|happy|checked|pleased|recommended|recommends|suggested|suggests|showed|thinks|thought|reckons|confirmed|explained|wants|weighed|mentioned|examined|looked|impressed|concerned|worried|texted|emailed|not worried|not concerned)\b`)
const remarkAfter = re(String.raw`^(?:the |our )?(${SEEN})(?:'s (?:advice|tips?|comments?))? ?: *(?=[a-z])`)
const laterOn = re(String.raw`^(?:(?:on|at|coming|due|next|tomorrow|will|booked|appointment|${WEEKDAY})\b)`)

function remark(said, text) {
  const first = remarkAfter.exec(text)
  if (first) return laterOn.test(text.slice(first[0].length)) ? null : make('VISIT', visitorIn(first[1]), begin(said.slice(first[0].length)))
  const found = remarked.exec(text)
  return found && make('VISIT', visitorIn(found[1]), said)
}

// ---- Milestones and sickness ----

const HERS = String.raw`(?:her |his |baby's |the |our |[a-z]+'s )`
const FIRST = String.raw`(?:very )?(?:first|1st) `
const milestones = [
  String.raw`^${HERS}?${FIRST}(?:ever |proper |real |little )?(?:bath|smiles?|laugh|giggle|walk|outing|trip|drive|car ride|swim|haircut|christmas|easter|halloween|birthday|new year|tooth|teeth|words?(?! from)|steps?|solids|solid food|latch|crawl|roll|night (?:at|in|out|away)|night$|day (?:at|out|home)|cuddles?|holiday|snow|taste|time(?! (?:mum|dad|parent|buyer)))\b`,
  String.raw`^(?:her |his |baby's )${FIRST}(?:ever )?(?:bottle|poo|wee|nappy|feed)\b(?!.*\b(?:today|of the day|this morning|tonight|since)\b)`,
  String.raw`^${HERS}?${FIRST}ever \b`,
  String.raw`\bfor the first time\b`,
  String.raw`^(?:(?:she|he|baby) )?(?:just )?(?:smiled|rolled over|laughed|giggled|sat up|crawled|stood up|held (?:her|his) head up|slept through (?:the |all )?night|slept through$)`,
  String.raw`\b(?:cord|stump)(?: stump| clamp)?(?: has| finally| just| is)* (?:fell|came|dropped|fallen|come) off\b`,
].map((it) => re(it))
const notYet = re(String.raw`\b(?:yet|waiting|wait|before|nearly|almost|tomorrow|next|booked|due|will|plan|ready for|on ${WEEKDAY})\b`)

function isMilestone(text) {
  const found = milestones.map((it) => it.exec(text)).find(Boolean)
  if (!found) return false
  const end = found.index + found[0].length
  const clause = before(text, end) + text.slice(end).split(breaks)[0]
  return !negative.test(clause) && !notYet.test(clause)
}

const sicknesses = [
  ['Sick', String.raw`\bsick\b(?! (?:of|note|pay|days?|leave|bag))|\bvomit[a-z]*|\bthr(?:ew|own|owing) up\b|\bpuked\b`],
  ['Rash', String.raw`\brash(?:es)?\b(?! (?:cream|decision))`],
  ['Cough', String.raw`\bcough(?:s|ing|ed)?\b`],
  ['Cold', String.raw`\b(?:has|got|have|caught|having|with) a (?:bit of a |slight |little )?cold\b(?! [a-z])`],
  ['Fever', String.raw`\bfever(?:ish)?\b|\b(?:high|has a|got a|slight|running a) ${TEMP}\b`],
  ['Diarrhoea', String.raw`\bdiarr?ho?ea\b`],
  ['Jaundice', String.raw`\bjaundiced?\b`],
  ['Unwell', String.raw`\b(?:poorly|unwell)\b`],
].map(([name, pattern]) => [name, re(pattern)])
const notSick = re(String.raw`\b(?:feel|felt|worried|off|in) sick\b|\b(?:better|gone|clear|cleared|less|cream|bought|buy|if|tomorrow|will|jabs?|vaccine|tests?|check|bowl|fine|ok|normal)\b`)

function sickness(text) {
  if (negative.test(text) || adult.test(text) || notSick.test(text) || (temp.test(text) && warm.test(text))) return null
  return sicknesses.find(([, pattern]) => pattern.test(text))?.[0] ?? null
}

// ---- Choosing by hand ----

/** What there is to choose from after "Automatic". The note then begins with that word. @type {NoteKind[]} */
export const NOTE_CHOICES = ['TEMPERATURE', 'WEIGHT', 'MEDICINE', 'VISIT', 'QUESTION', 'MILESTONE', 'PLAIN']

const marked = re(String.raw`^(temperature|weight|medicine|milestone|note|visit|question|answered|pumped|pumping plan) *:`)

/** @returns {{ kind: NoteKind, length: number }|null} */
function markerOf(text) {
  const found = marked.exec(plain(text))
  return found && { kind: found[1] === 'answered' ? 'QUESTION' : found[1].startsWith('pump') ? 'PUMP' : NOTE_CHOICES.find((it) => plain(NOTE_KINDS[it]) === found[1]), length: found[0].length }
}

/** What was chosen, or null for "Automatic". @param {string|null|undefined} text @returns {NoteKind|null} */
export const chosenKind = (text) => markerOf((text ?? '').trimStart())?.kind ?? null

const SOMEONE = 'Someone'
const tempWord = re(String.raw`^${TEMP}\b[ :.]*`)
const weightWord = re(String.raw`^${WEIGH}(?: in)?\b[ :.]*`)

/** The note as it reads once [kind] is chosen. Null is "Automatic", and takes the marker word away again. @param {string} text @param {NoteKind|null} kind */
export function withKind(text, kind) {
  const written = text.trimStart()
  const marker = markerOf(written)
  if ((marker?.kind ?? null) === kind) return text
  const content = written.slice(marker?.length ?? 0).trimStart()
  let without = content
  // Without the word a number alone would say nothing.
  if ((marker?.kind === 'TEMPERATURE' || marker?.kind === 'WEIGHT') && kind === null && content) without = `${NOTE_KINDS[marker.kind]} ${content}`
  if (marker?.kind === 'VISIT') {
    const visit = readMarked(written)
    // What the choice itself put on the first line goes again with it.
    if (visit) without = visit.more !== null && (visit.who === SOMEONE || meaningOf(visit.more).visitor === visit.who) ? visit.more : wordsOf(visit)
  }
  const after = (word) => without.slice(word.exec(plain(without))?.[0].length ?? 0)
  switch (kind) {
    case null: return without
    case 'TEMPERATURE': return `${NOTE_KINDS[kind]}: ${after(tempWord)}`
    case 'WEIGHT': return `${NOTE_KINDS[kind]}: ${after(weightWord)}`
    case 'VISIT': {
      const only = visitorIn(plain(without.trim()))
      return !without.trim() ? 'Visit: ' : only ? `Visit: ${only}` : `Visit: ${meaningOf(without).visitor ?? SOMEONE}\n${without}`
    }
    default: return `${NOTE_KINDS[kind]}: ${without}`
  }
}

/** Whether to ask, once, if this is for the list of questions, or tells of a visit. @returns {'QUESTION'|'VISIT'|null} */
export function offerFor(/** @type {string|null|undefined} */ text) {
  const it = noteMeaning(text)
  return it.chosen ? null : it.kind === 'QUESTION' ? 'QUESTION' : it.visitor !== null ? 'VISIT' : null
}

// ---- From the log ----

function unmarked(entry) {
  const said = (entry.note ?? '').trim()
  const marker = markerOf(said)
  return { marker: marker?.kind ?? null, content: said.slice(marker?.length ?? 0).trim() }
}

/** Weights and temperatures in the notes that began within `from` to `to` (exclusive), oldest first: for the page for a midwife, under "Written in notes". @param {Entry[]} entries */
export const measuredInNotes = (entries, { from, to }) => entries.filter((it) => it.kind === 'NOTE' && it.start >= from && it.start < to)
  .sort((a, b) => a.start - b.start || (a.id < b.id ? -1 : 1)).flatMap((entry) => {
    const { marker, content } = unmarked(entry)
    return [['TEMPERATURE', temperatures], ['WEIGHT', weights]].flatMap(([kind, read]) => {
      if (marker !== null && marker !== kind && marker !== 'VISIT') return []
      const found = read(content, marker === kind)
      return found.list.some((it) => it.clear) ? [{ entry, meaning: measured(found, kind, content) }] : []
    })
  })

const roughly = re(String.raw`\b(?:about|around|roughly|nearly|almost|approx(?:imately)?|over|under|at least|maybe|perhaps|think|probably|guess|between|yesterday|last (?:night|week)|days? ago|weeks? ago)\b|~|\?`)

/**
 * The weight in a note and, if it is told as well or instead, the weight at birth, each as { shown, value (kg), sure } or null. What someone called anything else, or only asks
 * about, isn't one. For js/weights.js. @param {Entry} entry @returns {[{ shown: string, value: number, sure: boolean }|null, { shown: string, value: number, sure: boolean }|null]}
 */
export function weightsIn(entry) {
  const { marker, content } = unmarked(entry)
  if (entry.kind !== 'NOTE' || (marker !== null && marker !== 'VISIT' && marker !== 'WEIGHT') || (marker === null && content.endsWith('?'))) return [null, null]
  const { text, list } = allWeights(content.replace(/birthweight/gi, 'birth weight'), marker === 'WEIGHT')
  const isBirth = (it) => { const head = text.slice(0, it.from); return birthWeight.test(head) || asBorn.test(head) || asBirthWeight.test(text.slice(it.to)) }
  // "3.2 kg" alone is a weight to go by, but only one that is called so is sure.
  const sure = !roughly.test(text) && (marker === 'WEIGHT' || weigh.test(text))
  const told = (it) => (it ? { shown: it.shown, value: it.value, sure } : null)
  return [told(list.find((it) => !isBirth(it))), told(list.find(isBirth))]
}

export const ASK_IF_HERS = 'Was that your baby’s temperature?'

/** Whole calendar months. */
function monthsBetween(born, day) {
  const [a, b] = [born, day].map((it) => it.split('-').map(Number))
  return (b[0] - a[0]) * 12 + b[1] - a[1] - (b[2] < a[2] ? 1 : 0)
}

/**
 * A temperature in a note for which the NHS says 999 or A&E: 38C or more under 3 months old, 39C or more from 3 to 6 months, or less than 36C.
 * Unless it is `sure` that this was measured on the baby, ask ASK_IF_HERS first. The answer is kept in the note itself, with withKind.
 * The latest one in the last 6 hours, but a sure one before any other. Without a birth date it goes by the youngest babies. `name` is the baby's.
 * @param {Entry[]} entries @param {number} now @param {string|null} born  'YYYY-MM-DD'
 * @returns {{ entry: Entry, shown: string, celsius: number, high: boolean, sure: boolean }|null}  shown: much as it was written, "38.4 °C", "over 38 °C". high: otherwise it is too low
 */
export function feverIn(entries, now, born, name = '') {
  return entries.filter((it) => it.kind === 'NOTE' && it.start > now - 6 * HOUR && it.start <= now).map((entry) => {
    const day = dateOf(entry.start)
    if (born && born > day) return null
    const months = born ? monthsBetween(born, day) : 0
    if (months >= 6) return null
    const high = months < 3 ? 38 : 39
    const { marker, content } = unmarked(entry)
    // What someone called a plain note, or anything else, isn't one.
    if (marker !== null && marker !== 'VISIT' && marker !== 'TEMPERATURE') return null
    const worst = temperatures(content, marker === 'TEMPERATURE', name).list.filter((it) => it.value >= high || it.value < 36 || it.under)
      .sort((a, b) => b.sure - a.sure || Math.abs(b.value - 37) - Math.abs(a.value - 37))[0]
    return worst ? { entry, shown: worst.shown, celsius: worst.value, high: worst.value >= high, sure: worst.sure } : null
  }).filter(Boolean).sort((a, b) => b.sure - a.sure || b.entry.start - a.entry.start || (a.entry.id < b.entry.id ? 1 : -1))[0] ?? null
}
