/**
 * What the words on a box or a pharmacy's label say about a medicine, once a phone has read them off a picture. Only what is certain is taken, and it becomes a draft that a person holds
 * against the box. A label also carries somebody's name and address: whatever isn't about the medicine goes no further than this file. As in the Android app (domain/MedicineLabel.kt), by
 * the same cases (test/medicines/labels.json).
 *
 * Better empty than wrong: a word the reader wasn't sure of, a number that looks odd, or two readings of one picture that differ, and the field stays empty and says so. A label that says
 * "THREE times a day" names no times of the day, so none are filled in.
 *
 * @typedef {{ text: string, tall?: number }} SeenLine  As it was read. A word that wasn't read surely begins with ¿. tall: how high its letters are, beside those of the other lines.
 * @typedef {'name'|'strength'|'amount'|'when'|'lasts'|'count'} Field
 * @typedef {{ one: import('./medicinelist.js').Pasted, said: string, doubts: Field[], left: string[], several: boolean }} ReadLabel
 *   said: how to take it, in the label's own words. doubts: what is there, but not surely. left: other words from it, without any that may be a name. several: there are two medicines on it.
 */
import { NOTHING } from './medicinelist.js'

export const UNSURE = '¿'

const FORMS = 'tablets?|capsules?|caplets?|sachets?|patch(?:es)?|suppositor(?:y|ies)|pessar(?:y|ies)|lozenges?|pastilles?|syringes?|suspension|solution|syrup|liquid|elixir|cream|ointment|gel|lotion|drops|injection|inhaler|spray|granules|powder|mouthwash'
const COUNTED = 'tablets?|capsules?|caplets?|sachets?|patch(?:es)?|suppositor(?:y|ies)|pessar(?:y|ies)|lozenges?|pastilles?|syringes?'
const KINDS = 'oral|eye|ear|nasal|nose|vaginal|film[- ]coated|coated|gastro[- ]resistant|modified[- ]release|prolonged[- ]release|slow[- ]release|chewable|soluble|dispersible|effervescent|orodispersible|hard|soft|pre-filled|m/r|e/c|sugar[- ]free'
const NUMBER = '\\d{1,3}(?:,\\d{3})+|\\d+(?:\\.\\d+)?'
const WEIGHT = 'micrograms?|nanograms?|milligrams?|grams?|mcg|µg|mg|g|units?|iu|mmol|%'
const FORM = new RegExp(`^(?:(?:${KINDS}) )*(?:${FORMS})(?: (?:for )?(?:injection|oral (?:suspension|solution)))?(?![\\w-])`, 'i')
const FORM_BEFORE = new RegExp(`(?:^| )((?:(?:${KINDS}) )*(?:${FORMS}))$`, 'i')
const STRENGTH = new RegExp(`(?:^|[ (])((?:${NUMBER}) ?(?:${WEIGHT})(?: ?(?:/|per|in) ?(?:(?:${NUMBER}) ?)?(?:ml|g|mg|dose|hours?|puff|spray|drop|tablet|capsule))?(?: ?[/+] ?(?:${NUMBER}) ?(?:${WEIGHT}))*)(?![\\w%])`, 'i')
/** Something that was meant to be one, with letters among its digits or a unit that isn't one. */
const LIKE_STRENGTH = /(?:^| )[\dOoIl|SBZ!.,]*[\d|!][\dOoIl|SBZ!.,]* ?(?:m[gq9]|rn[gq]|nng|mcq|mcg|[uµp]g|g|micro\w*|units?)(?!\w)/i
/** Something else belongs to it that wasn't understood: "100 mg 5 ml". How many are in the box may follow. */
const GOES_WITH = new RegExp(`^(?:[/+]|per(?!\\w)|\\d+(?!\\d| ?(?:x )?(?:${COUNTED})))`, 'i')
/** So much in how much? Without that it isn't all of it. */
const LIQUID = /(?:suspension|solution|syrup|liquid|elixir|drops|injection)$/i
const LEAST_COUNT = 4

const COUNT_WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, fourteen: 14 }
const MANY = `${Object.keys(COUNT_WORDS).join('|')}|\\d{1,3}`
const HOW_MUCH = `(?:one and a half|half|a half|a quarter|one|two|three|four|five|six|eight|ten|½|\\d{1,2}(?:\\.\\d{1,2})?)`
const UNIT = `(?:(?:of )?an? )?(?:(?:\\d{1,2}(?:\\.\\d)? ?ml )?(?:${COUNTED}|spoonfuls?|teaspoonfuls?|puffs?|drops?|sprays?|applicatorfuls?|doses?)|ml)`
const AMOUNT = `${HOW_MUCH}(?: ?(?:or|to|-) ?${HOW_MUCH})?(?: ?${UNIT}(?!\\w))?`
const VERB = 'take|give|swallow|chew|suck|inhale|insert|dissolve|inject|instil|put|use|spray|place|apply'
const TAKE = new RegExp(`(?:^| )(?:${VERB}) (?:up to )?((?:the contents of )?${AMOUNT}|thinly|sparingly|a thin layer|a small amount)(?![\\w.])(?! ?(?:or|to|-|and a) ?(?!be ))`, 'i')
const TO_BE_TAKEN = new RegExp(`(?:^| )(${AMOUNT}) to be (?:taken|given|used|swallowed|chewed|sucked|inhaled|inserted|dissolved|applied|injected|put)(?!\\w)`, 'i')
/** What may stand behind "ONE" by itself. Anything else is a word for what it is one of, and wasn't understood. */
const GOES_ON = /^(?:$|[.,;]|(?:once|twice|one|two|three|four|five|six|\d) (?:times|to be)|(?:once|twice|every|each|daily|at|in the|to be|when|with|before|after|for|on|as|if|a day|now|only)(?!\w))/i
/** Told to take something, and what stands there is no number. */
const LIKE_AMOUNT = new RegExp(`(?:^| )(?:take|give) (?:\\S+ (?:${COUNTED}|spoonfuls?|ml)|${HOW_MUCH})(?!\\w)`, 'i')
/** More than one amount, one after the other. It takes a person to type those. */
const CHANGES = /(?:^| )(?:then|first (?:day|dose|week)|day \d|week \d|initially|increas\w+|reduc\w+|loading|followed by|alternating|as directed|on day)(?!\w)/i
const NOT_HOW = /(?:^| )(?:do not|don't|never|unless|if|consult|ask|contact|stop|seek|discard|warning)(?!\w)/i

/** What is printed on labels in the United Kingdom, word by word, as far as it isn't somebody's name. Any other word is never shown, only the name of the medicine from its own place. */
const WORDS = new Set(`a about absorb acting active actuation add adult adults advice after afternoon alcohol alcoholic all allow allowed alternate alternately am an and another any anything applied apply are area areas as at avoid away
be because bed bedtime been before begin below best between bottle breakfast breathing but by can capsule capsules caplet caplets carefully carton cause chew chewed children clean clear cold colour coloured complete completed contact contain containing contains
contents cool course cream crush crushed daily dark day days direct directed discard dissolve dissolved do doctor does dose doses drink drinking drive drop drops drowsy dry during each ear effervescent eight either else empty evening evenings evenly
every exposure external extra eye fast feel finish finished first five flammable following food for four freeze fridge from full fully gel give given glass go good half happens has have hour hours how if immediately in indigestion inhale inhaled inject
injection insert inserted into iron is it just keep kept label last leaflet least leave less light like liquid lozenge lozenges machinery machines make makes maximum may meal meals mealtimes medicine medicines midday milk minimum minutes mix ml mixed month months more
morning mornings mouth mouthful moved much must naked near necessary need needed needs never next night nights nine no noon nose not nothing of off on once one only open opened opening operate or other ointment out outside over own pack pain part passed
patch patches per persists pessary pessaries pharmacist plenty pm powder product products prescribed protect protected put puff puffs quantity quarter reach read reaction red refrigerator regular regularly relief remedies remove required rest rinse room
sachet sachets same second seek seven shake sight sip sit six skin sleepy slowly small smoke smoking so solution soluble some sparingly spaced space spaces spoon spoonful spoonfuls spray sprays standing stay still stomach stop store stored strong such suck sucked sugar sun sunlight sunlamps
suppository suppositories suspension swallow swallowed syringe syringes syrup tablet tablets take taken taking teaspoonful teaspoonfuls tell tells temperature ten than that the then these they thin thinly this three throughout time times to told tools treatment
twelve twice two under undiluted unless until up upright urine use used using waking warm warning water week weekly weeks well when whether while whole wine with within without you your zinc zone calcium antacids upset upsets potassium`.split(/\s+/))
/** What makes a sentence one to keep: these are about taking it. */
const WARNS = /(?:^| )(?:food|meals?|alcohol|drive|whole|chew\w*|crush\w*|water|sleepy|drowsy|sun\w*|milk|indigestion|iron|stomach|course|stop\w*|external|shake|fridge|refrigerator|dissolved?|evenly|regular\w*|calcium|anything|contain\w*|upright|space\w*|mouth|flammable|urine)(?!\w)/i
/** A line that begins like this begins something new, also where the full stop before it wasn't read. */
const BEGINS = /^(?:take|give|apply|use|do not|don't|warning|swallow|keep|if|contains|shake|this|these|space|avoid|for external|store|discard|complete|finish|with|dissolve|suck|chew|may|not to|maximum|no more|not more|leave|inject|insert|inhale|put|your|you|adults?|only|follow|remove|spread|to be)(?!\w)/i

const PRIVATE = [
  /(?:^|[^a-z])(?:mr|mrs|ms|miss|mx|dr|master|prof|professor|rev|sir|lady)[. ]+[a-z]/i, /(?:^| )(?:patient|name|dob|d\.o\.b|born|birth|nhs|hosp|hospital|surgery|clinic|pharmacy|chemists?|dispensary|dispensed|prescriber|address|tel|phone|fax|ltd|plc|limited|www\S*)(?![a-z])/i, /[@#]|https?:/i,
  /(?:^| )(?:road|rd|street|st|lane|ln|avenue|ave|crescent|terrace|gardens|grove|mews|flat|house)(?![a-z])/i, /(?:^|\D)\d{1,2} ?[/.-] ?\d{1,2} ?[/.-] ?(?:\d{4}|\d{2})(?!\d)/, /(?:^| )\d{1,2}(?:st|nd|rd|th)? (?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.? \d{2,4}(?!\d)/i,
  /(?:^|[ ,])[A-Z]{1,2}\d[\dA-Z]? ?\d(?!MG|ML|CM|KG|TH)[A-Z]{2}(?![A-Za-z])/, /(?:^|\D)0\d{2,4} ?\d{3}/, /\d{6}/, /\d{3} \d{3} \d{4}/,
]
const ENDINGS = new Set(['xl', 'mr', 'sr', 'la', 'ec', 'xr', 'cr', 'pr', 'ds', 'sf', 'm/r', 'e/c'])
const CHILDREN = /reach|sight of|children/i

/** @typedef {{ text: string, weak: [number, number][], tall: number }} Seen  weak: where a word stands that wasn't read surely. */

/** One line without marks, stray strokes and double spaces. @returns {Seen} */
function seen({ text, tall = 1 }) {
  const all = { text: '', weak: [], tall }
  for (let word of text.replaceAll('\u03bc', '\u00b5').replace(/[\u2018\u2019]/g, "'").replace(/[\u2013\u2014]/g, '-').split(/\s+/)) {
    const isWeak = word.includes(UNSURE)
    word = word.replaceAll(UNSURE, '')
    if (!/[a-z\d%½]/i.test(word) && !(all.text && /^[-/+]$/.test(word))) continue
    // A scratch, and not a number or a unit that came out wrongly.
    if (isWeak && /^[^\doils|bzgmµ/+-]{1,2}$/i.test(word) && !WORDS.has(word.toLowerCase())) continue
    if (all.text) all.text += ' '
    if (isWeak) all.weak.push([all.text.length, all.text.length + word.length])
    all.text += word
  }
  return all
}
const isSure = (line, from, to) => !line.weak.some(([a, b]) => a < to && b > from)
const joined = (a, b) => ({ text: `${a.text} ${b.text}`, weak: [...a.weak, ...b.weak.map(([from, to]) => [from + a.text.length + 1, to + a.text.length + 1])], tall: a.tall })
const isPrivate = ({ text }) => PRIVATE.some((it) => it.test(text))
/** Where the first group of [found] stands. */
const placeOf = (found) => { const from = found.index + found[0].indexOf(found[1]); return [from, from + found[1].length] }
const wordsOf = (text) => text.toLowerCase().split(/[^a-z']+/).filter(Boolean)
const same = (text) => text.toLowerCase().replace(/[^a-z\d.,/%µ½]/g, '').replace(/[.,]+$/, '')
const first = (text) => text.replace(/^./, (it) => it.toUpperCase())
/** "thiS" is how a reader sees "this". Only for the words that labels use. */
const plainly = (text) => first(text.replace(/[a-z]*[a-z][a-z]*/gi, (it) => (/[a-z]/.test(it) && /.[A-Z]/.test(it) ? it[0] + it.slice(1).toLowerCase() : it)))

/** Whether every number in it looks like one that somebody would print. */
function isGoodStrength(text, line) {
  if (/(?:^|[^\d.,])0\d/.test(text) || /\.(?:000|\d{4,})/.test(text) || /\d,(?!\d{3}(?!\d))/.test(text) || /\d{6}/.test(text)) return false
  if (!/(?:tablet|capsule|caplet)/i.test(line)) return true
  const found = /^([\d.,]+) ?(mg|g|grams?)(?![a-z])/i.exec(text)
  return !found || Number(found[1].replaceAll(',', '')) <= (/^m/i.test(found[2]) ? 2000 : 2)
}

/** Null if it can't be the name of a medicine as it stands. */
function goodName(text) {
  const words = text.split(' ')
  if (!text || words.length > 4 || !/^[a-z]{4}/i.test(words[0])) return null
  for (const [i, word] of words.entries()) {
    if (ENDINGS.has(word.toLowerCase()) && i > 0) continue
    // A digit or a capital in the middle of a word is a letter that was read wrongly, and so is a small l where a capital I would be.
    if (!/^[a-z][a-z'-]{2,}$/i.test(word) || (/.[A-Z]/.test(word) && word !== word.toUpperCase()) || /^l[^aeiouy']/.test(word) || WORDS.has(word.toLowerCase())) return null
    // A gap where there is none: "Examp lin".
    if (i > 0 && /^[a-z]/.test(word) && /^[A-Z]/.test(text)) return null
  }
  return text === text.toLowerCase() ? first(text) : text
}

const NOT_SURE = Symbol('not sure')

/**
 * Lines as a recogniser finds them, put into rows: it often sees two where a label has one with a gap in it. [pieces]: words with their places, level, each { text, isSure, box: [left, top, right, bottom] }.
 * @returns {SeenLine[]}
 */
export function rowsOf(/** @type {{ text: string, isSure: boolean, box: number[] }[][]} */ pieces) {
  const rows = []
  const middle = (list) => { const sorted = list.toSorted((a, b) => a - b); return sorted[Math.floor(sorted.length / 2)] }
  for (const words of pieces.filter((it) => it.length)) {
    const [left, right] = [Math.min(...words.map((it) => it.box[0])), Math.max(...words.map((it) => it.box[2]))]
    const tall = middle(words.map((it) => it.box[3] - it.box[1]))
    const top = middle(words.map((it) => (it.box[1] + it.box[3]) / 2))
    // The end of one that is near to this one's beginning says more about a line that isn't quite level.
    const row = rows.find((it) => (left >= it.right || right <= it.left) && Math.abs(top - it.middle) < Math.min(tall, it.tall) * 0.5 && Math.max(tall, it.tall) < Math.min(tall, it.tall) * 1.6)
    if (row) { row.words.push(...words); row.left = Math.min(left, row.left); row.right = Math.max(right, row.right) } else rows.push({ words: [...words], left, right, tall, middle: top })
  }
  rows.sort((a, b) => a.middle - b.middle)
  return rows.map(({ words, tall }) => ({ text: words.toSorted((a, b) => a.box[0] - b.box[0]).map((it) => (it.isSure ? it.text : UNSURE + it.text)).join(' '), tall }))
}

/** One reading by itself. Every field is what is there, null if it isn't, or NOT_SURE. */
function readOnce(lines) {
  const all = lines.map(seen).filter((it) => it.text)
  const isLabel = all.some(isPrivate)
  const open = all.filter((it) => !isPrivate(it))
  const used = new Set()
  /** @type {{ name: string|null, strength: string, isSure: boolean, at: number, hasForm: boolean }[]} */
  const named = []
  const bare = []
  const contained = []
  const counts = []
  let isLikeOne = false
  const count = (line, text, from) => counts.push(isSure(line, from, from + text.length) && !/^0/.test(text) && Number(text) >= LEAST_COUNT && Number(text) <= 1000 ? Number(text) : NOT_SURE)

  for (const [at, line] of open.entries()) {
    const { text } = line
    const alone = new RegExp(`^(?:pack of |x ?)?(\\d{1,4}) ?(?:x )?(?:(?:${KINDS}) )*(?:${COUNTED})$`, 'i').exec(text) ?? /^(?:quantity|qty)\W*(\d{1,4})(?: (?:tablets|capsules|sachets))?$/i.exec(text) ?? /^(?:pack of |x ?)(\d{1,4})$/i.exec(text)
    if (alone) { count(line, alone[1], alone.index + alone[0].lastIndexOf(alone[1])); used.add(at); continue }
    const found = STRENGTH.exec(text)
    if (!found) {
      const like = !BEGINS.test(text) && LIKE_STRENGTH.exec(text)
      if (!like) continue
      isLikeOne = true
      const before = text.slice(0, like.index).replace(/^\d{1,4} (?:x )?/i, '')
      if (before) named.push({ name: isSure(line, 0, like.index) ? goodName(before.replace(/(?: [\d.,]+)+$/, '')) : null, strength: '', amount: '', isSure: false, at, hasForm: false })
      used.add(at)
      continue
    }
    const [from, to] = placeOf(found)
    let before = text.slice(0, from).replace(/[ (]+$/, '')
    const after = text.slice(to).replace(/^[ ),]+/, '')
    if (BEGINS.test(text) || /(?:^| )(?:contains?|containing|equivalent)(?!\w)/i.test(before)) { if (/contain|equiv/i.test(before)) { contained.push({ text: found[1], isSure: isSure(line, from, to) }); used.add(at) } continue }
    const form = FORM.exec(after)?.[0] ?? null
    const ahead = form ? null : FORM_BEFORE.exec(before)
    // So many grams alone are what a tube or a jar holds.
    if (/^[\d.,]+ ?(?:g|grams?)$/i.test(found[1]) && !new RegExp(`(?:${COUNTED}|powder|granules)`, 'i').test(text)) { used.add(at); continue }
    used.add(at)
    if (ahead) before = before.slice(0, ahead.index)
    const many = /^(\d{1,4}) ?(?:x )?(?=\D|$)/i.exec(before)
    const isCounted = new RegExp(`(?:${COUNTED})`, 'i').test(form ?? ahead?.[1] ?? '')
    if (many) { before = before.slice(many[0].length).trim(); if (isCounted) count(line, many[1], 0) }
    const rest = form ? after.slice(form.length) : ''
    const behind = /^\W*(?:x ?|qty:? ?)?(\d{1,4})\)?$/i.exec(rest)
    if (behind && isCounted) count(line, behind[1], text.length - behind[0].length + behind[0].lastIndexOf(behind[1]))
    const start = ahead ? ahead.index + (ahead[0].length - ahead[1].length) : from
    const strength = `${text.slice(start, to)}${form ? ` ${form}` : ''}`
    const good = isGoodStrength(found[1], text) && isSure(line, start, to + (form ? form.length + 1 : 0)) && !/(?:\d|[.,])$/.test(before) && !GOES_WITH.test(text.slice(to).trim()) && !(LIQUID.test(form ?? ahead?.[1] ?? '') && !/\/|per|%/.test(found[1]))
    const one = { name: null, seemsNamed: Boolean(before), strength, amount: found[1], isSure: good, at, hasForm: Boolean(form ?? ahead) }
    if (before) {
      const place = text.indexOf(before)
      one.name = isSure(line, place, place + before.length) ? goodName(before.replace(/(?: [\d.,]+)+$/, '')) : null
      named.push(one)
    } else bare.push(one)
  }

  const known = named.filter((it) => it.name)
  const several = new Set(known.map((it) => same(it.name))).size > 1
  const strengths = [...named, ...bare]
  let strength = null
  if (strengths.length || isLikeOne) {
    const main = strengths.find((it) => it.isSure && it.hasForm) ?? strengths.find((it) => it.isSure)
    const isOne = main && !several && strengths.every((it) => it.isSure && same(it.amount) === same(main.amount)) && (!contained.length || contained.some((it) => it.isSure && same(it.text) === same(main.amount))) && !isLikeOne
    strength = isOne ? main.strength : NOT_SURE
    // On a box the form often has a line of its own.
    if (isOne && !main.hasForm) for (const at of [main.at + 1, main.at - 1]) {
      const form = open[at] && FORM.exec(open[at].text)
      if (!form || form[0].length !== open[at].text.length || open[at].weak.length) continue
      strength = LIQUID.test(form[0]) && !/\/|per|%/.test(main.amount) ? NOT_SURE : `${strength} ${form[0]}`
      used.add(at)
      break
    }
  }
  let name = several ? NOT_SURE : known[0]?.name ?? null
  if (!name && named.length) name = NOT_SURE
  if (!name && bare.length) name = nameNear(open, bare[0], isLabel, used, counts, count) ?? NOT_SURE
  if (!name && !strengths.length && isLikeOne) name = NOT_SURE

  const sentences = sentencesOf(open, used)
  const { amount, takes, how, lasts, said, taken } = directions(sentences)
  const note = []
  const left = []
  for (const it of sentences) {
    if (CHILDREN.test(it.text) || (taken.has(it) && said !== NOT_SURE)) continue
    const isKnown = areKnown(it.text)
    if (!taken.has(it) && isKnown && !it.weak.length && !it.isCut && WARNS.test(it.text)) note.push(plainly(it.text.replace(/[ .,;]+$/, '')))
    else { const words = blanked(it); if (words) left.push(plainly(words)) }
  }
  const surest = counts.length ? (counts.every((it) => it === counts[0]) ? counts[0] : NOT_SURE) : null
  return { name, strength, amount, takes, how, lasts, said, note, left, several, count: surest }
}

/** On a box the name stands big and by itself. On a label it doesn't: what stands by itself there may be a person. */
function nameNear(open, { at, seemsNamed }, isLabel, used, counts, count) {
  if (seemsNamed) return null
  const above = open[at - 1]
  if (isLabel) {
    const found = above && !used.has(at - 1) && /^(\d{1,4}) ?(?:x )?(\D+)$/.exec(above.text)
    if (!found || above.weak.length) return null
    used.add(at - 1)
    const name = goodName(found[2])
    if (name) count(above, found[1], 0)
    return name
  }
  const some = open.map((it, i) => ({ it, i, name: used.has(i) || it.weak.length ? null : goodName(it.text) })).filter((it) => it.name)
  if (!some.length) return null
  const [big, next] = some.toSorted((a, b) => b.it.tall - a.it.tall)
  if (open.some((it, i) => i !== big.i && it.tall > big.it.tall && it.weak.length < it.text.split(' ').length) || (next && next.it.tall * 1.25 > big.it.tall && same(next.name) !== same(big.name))) return null
  used.add(big.i)
  return big.name
}

/** The lines put together again into sentences. A line with a word on it that labels don't use stays by itself. */
function sentencesOf(open, used) {
  const all = []
  let last = null
  for (const [at, line] of open.entries()) {
    if (used.has(at)) { last = null; continue }
    const isKnown = areKnown(line.text)
    const isNew = /[.!?]$/.test(last?.text ?? '.') || (BEGINS.test(line.text) && !/^[a-z]/.test(line.text))
    // Where a line can't be read, what stood before it may not be all of it.
    if (last && !isKnown && !isNew) last.isCut = true
    last = isKnown && !isNew ? (all.pop(), joined(last, line)) : line
    all.push(last)
    if (!isKnown) last = null
  }
  return all.flatMap((it) => {
    const parts = []
    let from = 0
    for (const end of it.text.matchAll(/[.!?;](?= |$)/g)) { parts.push([from, end.index + 1]); from = end.index + 2 }
    if (from < it.text.length) parts.push([from, it.text.length])
    return parts.map(([a, b]) => ({ text: it.text.slice(a, b), weak: it.weak.filter(([x, y]) => x < b && y > a).map(([x, y]) => [x - a, y - a]), tall: it.tall, isCut: (it.isCut && b === it.text.length) || (a === 0 && /^[a-z]/.test(it.text)) }))
  }).filter((it) => /[a-z\d]/i.test(it.text))
}
/** What it contains may be called anything. */
const areKnown = (text) => wordsOf(text.replace(/(contains|containing) (?!an?\b)([a-z]+)/gi, '$1')).every((it) => WORDS.has(it))

/** The same with a dot for each word that may be a name or wasn't read surely, or null if there is little left. */
function blanked(it) {
  let at = 0
  const words = it.text.split(' ').map((word) => { const from = at; at += word.length + 1; return isSure(it, from, from + word.length) && (/^[\d.,]+\.?$/.test(word) || (/[a-z]/i.test(word) && !/\d/.test(word) && wordsOf(word).every((one) => WORDS.has(one)))) ? word : '…' })
  const known = words.filter((word) => /[a-z]{2}/i.test(word)).length
  return known >= 2 && known * 2 > words.length ? words.join(' ').replace(/…(?: …)+/g, '…') : null
}

const number = (text) => COUNT_WORDS[text.toLowerCase()] ?? Number(text)
const HOURS = [1, 2, 3, 4, 5, 6, 8, 12, 24, 48, 72]

/** How much, how often and how long. Whatever says it in two ways is left to a person. */
function directions(sentences) {
  const found = []
  const taken = new Set()
  let isLikeOne = false
  for (const [i, it] of sentences.entries()) {
    const isAbout = !NOT_HOW.test(it.text.replace(/if (?:needed|required|necessary)/gi, ''))
    const how = isAbout && (TO_BE_TAKEN.exec(it.text) ?? TAKE.exec(it.text))
    if (!how) { if (isAbout && LIKE_AMOUNT.test(it.text)) isLikeOne = true; continue }
    const [, to] = placeOf(how)
    if (/(?:^| )(?:quarter|half|one|two|three|four|five|six|eight|ten|½|\d+)$/i.test(how[1]) && !GOES_ON.test(it.text.slice(to).trim())) isLikeOne = true
    found.push({ it, amount: how })
    taken.add(it)
    // What goes on in a sentence of its own.
    for (let next = i + 1; sentences[next] && /^(?:for|every|at|when|each|once|twice|only when|if needed|if required)(?!\w)(?! external)/i.test(sentences[next].text) && !NOT_HOW.test(sentences[next].text.replace(/^if (?:needed|required)/i, '')); next++) { found.push({ it: sentences[next], amount: null }); taken.add(sentences[next]) }
  }
  for (const it of sentences) if (!taken.has(it) && /(?:maximum|no more than|not more than|not take more than|at most|at least|leave|then |followed by)/i.test(it.text) && /(?:times|doses|hours|tablets|capsules|days)/i.test(it.text) && found.length && !/before or|food|milk|indigestion/i.test(it.text) && areKnown(it.text)) { taken.add(it); found.push({ it, amount: null }) }
  const result = { amount: null, takes: null, how: null, lasts: null, said: null, taken }
  if (!found.length) return { ...result, amount: isLikeOne ? NOT_SURE : null, how: isLikeOne ? NOT_SURE : null }

  const amounts = found.filter((it) => it.amount).map(({ it, amount }) => { const [from, to] = placeOf(amount); return isSure(it, from, to) && isGoodAmount(amount[1]) ? amount[1].trim() : NOT_SURE })
  const text = found.map(({ it }) => it.text.replace(/[ .;]+$/, '')).join('. ')
  const weak = found.some(({ it }) => it.weak.length)
  const isKnown = areKnown(text)
  const isChanging = CHANGES.test(text)
  result.amount = !isChanging && !isLikeOne && amounts.every((it) => it !== NOT_SURE && same(it) === same(amounts[0])) ? plainly(amounts[0]) : NOT_SURE
  if (result.amount !== NOT_SURE) result.takes = takesOf(result.amount)
  result.said = weak || !isKnown ? NOT_SURE : plainly(text)
  // A word that wasn't read may turn the rest round.
  if (isChanging) return { ...result, how: NOT_SURE, lasts: NOT_SURE }
  result.lasts = daysOf(found.map(({ it }) => it))
  result.how = weak || !isKnown ? NOT_SURE : howOften(text)
  return result
}

function isGoodAmount(text) {
  const [, digits, unit] = /^(\d+(?:\.\d+)?)(?: ?(ml))?/i.exec(text) ?? []
  return !digits || (!/^0\d/.test(digits) && Number(digits) > 0 && Number(digits) <= (unit ? 20 : 10))
}
/** Only where it is so many of what is in the box. */
function takesOf(amount) {
  const text = amount.toLowerCase().replace(new RegExp(` (?:of )?(?:an? )?(?:${COUNTED})$`, 'i'), '')
  if (text === 'half' || text === '½' || text === 'a half') return 0.5
  return text === 'one and a half' ? 1.5 : COUNT_WORDS[text] ?? (/^\d+$/.test(text) ? Number(text) : null)
}

function daysOf(all) {
  const days = new Set()
  for (const it of all) {
    if (/(?:^| )(?:for|course of) (?:up to |at least |about )/i.test(it.text)) continue
    if (new RegExp(`(?:^| )for (?:${MANY}) ?(?:to|or|-) ?(?:${MANY}) (?:days?|weeks?)`, 'i').test(it.text)) return NOT_SURE
    const found = new RegExp(`(?:^| )for ((?:${MANY}) (?:days?|weeks?))(?!\\w)`, 'i').exec(it.text)
    if (!found) { if (/(?:^| )for \S+ ?(?:days?|weeks?)(?!\w)/i.test(it.text)) return NOT_SURE; continue }
    const [many, unit] = found[1].split(' ')
    const value = number(many) * (/^w/i.test(unit) ? 7 : 1)
    if (!isSure(it, ...placeOf(found)) || /^0/.test(many) || value < 1 || value > 100) return NOT_SURE
    days.add(value)
  }
  return days.size > 1 ? NOT_SURE : [...days][0] ?? null
}

/** Only what the label itself says by the clock or by the hour: "THREE times a day" gives nothing here. */
function howOften(text) {
  const isNeeded = /(?:^| )(?:when|if|as|only when) (?:needed|required|necessary)(?!\w)/i.test(text)
  const every = [...text.matchAll(new RegExp(`(?:^| )(?:every (${MANY}) hours?|(${MANY})[- ]hourly)(?!\\w)`, 'gi'))].map((it) => number(it[1] ?? it[2]))
  const isLikeEvery = /(?:hourly|every (?:\S+ ){1,3}hours?)(?!\w)/i.test(text)
  const clocks = [...text.matchAll(/(?:^| )(\d{1,2})(?:[.:](\d{2}))? ?([ap]m)?(?![\w.:])/gi)].filter((it) => it[3] || it[2])
  const isAtClock = /(?:^| )at \d{1,2}(?:[.:]\d{2})? ?(?:[ap]m)?(?![\w.:])/i.test(text)
  const each = /(?:^| )(?:every other day|every second day|on alternate days|alternate days)(?!\w)/i.test(text) ? 2 : null
  const times = {}
  if (isAtClock) for (const [, h, m, half] of clocks) {
    const [hour, minute] = [Number(h), Number(m ?? 0)]
    if (minute > 59 || (half ? hour < 1 || hour > 12 : hour > 23 || h.length < 2)) return NOT_SURE
    times[(half ? (hour % 12) + (/^p/i.test(half) ? 12 : 0) : hour) * 60 + minute] = ''
  }
  const many = Object.keys(times).length
  const often = /(?:^| )(once|twice|(?:one|two|three|four|five|six|\d) times)(?: a day| daily| each day| every day)(?!\w)/i.exec(text)?.[1].toLowerCase()
  const asOften = often === 'once' ? 1 : often === 'twice' ? 2 : often ? number(often.split(' ')[0]) : null
  if (isNeeded) {
    if (many) return null
    const gap = new RegExp(`(?:at least|leave|minimum of) (${MANY}) hours? (?:between (?:each dose|doses|each)|apart|before (?:taking )?(?:another|the next))`, 'i').exec(text)
    const most = new RegExp(`(?:maximum(?: of)?|no more than|not more than|not take more than|at most) (${MANY}) (?:times|doses) (?:in|every|per|a) (?:any )?(?:24 hours|24 hour|day)`, 'i').exec(text)
    const hours = gap && number(gap[1])
    if ((hours && !HOURS.includes(hours)) || (most && number(most[1]) > 12)) return NOT_SURE
    return { needed: true, gap: hours ? hours * 60 : null, most: most ? number(most[1]) : null }
  }
  if (many) return isLikeEvery || clocks.length !== many || (asOften && asOften !== many) ? null : { times, each }
  if (isLikeEvery) return every.length === 1 && !often && !each && !/maximum|more than|at most/i.test(text) ? (HOURS.includes(every[0]) ? { every: every[0] * 60 } : NOT_SURE) : null
  return each ? { each } : null
}

/** What two readings of one picture agree on. */
function agreed(all, field, isSame = same) {
  const values = all.map((it) => it[field])
  if (values.every((it) => it === null)) return null
  return values.every((it) => it !== null && it !== NOT_SURE && isSame(it) === isSame(values[0])) ? values.find((it) => typeof it === 'string' && /[A-Z]/.test(it)) ?? values[0] : NOT_SURE
}

/** [readings]: the same picture, read more than once in different ways. What they don't agree on is left empty. @returns {ReadLabel} */
export function readLabel(/** @type {(SeenLine|string)[][]} */ readings) {
  const all = readings.map((lines) => readOnce(lines.map((it) => (typeof it === 'string' ? { text: it } : it))))
  const doubts = []
  const take = (field, isSame) => { const it = agreed(all, field, isSame); if (it === NOT_SURE) { doubts.push(field === 'how' || field === 'said' ? 'when' : field); return null } return it }
  const one = { ...NOTHING, times: {}, days: [], apart: {}, notRead: [] }
  if (!all.length) return { one, said: '', doubts, left: [], several: false }
  one.name = take('name') ?? ''
  one.strength = take('strength') ?? ''
  one.amount = take('amount') ?? ''
  const how = take('how', JSON.stringify)
  const said = take('said') ?? ''
  if (how) { one.times = { ...how.times }; one.each = how.each ?? null; one.every = how.every ?? null; one.needed = how.needed ?? false; one.gap = how.gap ?? null; one.most = how.most ?? null }
  one.lasts = take('lasts', String)
  one.count = take('count', String)
  // There is a medicine on it, so there is a name to look for.
  if (one.name || one.strength || one.amount) for (const field of ['strength', 'name']) if (!one[field] && !doubts.includes(field)) doubts.unshift(field)
  if (one.count !== null && one.amount) one.takes = all[0].takes
  const inAll = (field) => all[0][field].filter((it, i, them) => them.indexOf(it) === i && all.every((other) => other[field].some((words) => same(words) === same(it))))
  const notes = inAll('note')
  one.note = notes.join('\n')
  const left = [...all.flatMap((it) => it.note).filter((it) => !notes.some((note) => same(note) === same(it))), ...all[0].left]
  return { one, said, doubts: Object.keys(FIELDS).filter((it) => doubts.includes(it)), left: left.filter((it, i) => left.findIndex((other) => same(other) === same(it)) === i), several: all.some((it) => it.several) }
}

const FIELDS = { name: 'its name', strength: 'the strength', amount: 'how much to take', when: 'how often', lasts: 'for how long', count: 'how many are in the box' }
/** What to say above the fields. */
export const labelNotes = (/** @type {ReadLabel} */ { one, doubts, left, several }) => [
  several && 'There is more than one medicine in this picture. Take a picture of one at a time.',
  doubts.length > 0 && `Not read surely, so left empty: ${doubts.map((it) => FIELDS[it]).join(', ')}. Look at the box.`,
  one.count !== null && one.takes === null && `It says there are ${one.count} in the box. If you want them counted down, type that below, and how many go each time.`,
  one.count !== null && one.takes !== null && `There were ${one.count} in the box when it was new. If some are gone, change that below.`,
  left.length > 0 && `Also on it: ${left.join('; ')}`,
].filter(Boolean)
/** What to say beside when to take it, or null. */
export function labelHow(/** @type {ReadLabel} */ { one, said }) {
  const isTimed = Object.keys(one.times).length > 0 || one.every !== null || one.needed
  return said ? `The label says: “${said}”.${isTimed ? '' : ' It names no time of the day, so nothing is filled in here.'}` : null
}
/** Whether anything of a medicine was found. */
export const isEmptyLabel = ({ one }) => !one.name && !one.strength && !one.amount
/** For the fields: how many are in the box only goes with how many go each time. */
export const labelDraft = ({ one }) => (one.takes === null ? { ...one, count: null } : one)
