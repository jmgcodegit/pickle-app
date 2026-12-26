// One thing that travels: an entry, a deletion or a person, as { entry }, { gone: { id, at } } or { person: { id, name, updatedAt } }.
// A deletion takes the place of the entry it deletes. Read and written to the letter as the Android app does.

const KINDS = ['BREAST', 'BOTTLE', 'SLEEP', 'NAPPY', 'NOTE']
const SIDES = ['LEFT', 'RIGHT']
const MILKS = ['COLOSTRUM', 'EXPRESSED', 'FORMULA']
const STOOLS = ['MECONIUM', 'TRANSITIONAL', 'YELLOW', 'GREEN']
const MAX_TEXT = 100_000
const MAX_ML = 1_000_000
const LATEST = 4_102_444_800_000 // The year 2100, so times always make sense.

export const idOf = (item) => (item.entry ?? item.gone ?? item.person).id
export const versionOf = (item) => item.entry?.updatedAt ?? item.gone?.at ?? item.person.updatedAt

class Invalid extends Error {}
const bad = (what) => {
  throw new Invalid(what)
}

/** A number written with a fraction or an exponent, which is no time to the Android app even if it comes out whole. */
class Fraction {
  constructor(value) {
    this.value = value
  }
}

/** Keeps 12 and 12.0 apart where the browser can. @throws if it isn't JSON */
const parse = (text) =>
  JSON.parse(text, (_, value, at) => (typeof value === 'number' && at?.source && !/^-?\d+$/.test(at.source) ? new Fraction(value) : value))

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value) && !(value instanceof Fraction)

function wholeOrNull(o, name) {
  const value = o[name] ?? null
  if (value === null) return null
  return Number.isInteger(value) && value >= 0 && value <= LATEST ? value + 0 : bad(name)
}
const whole = (o, name) => wholeOrNull(o, name) ?? bad(name)

function text(o, name, max) {
  const value = o[name] ?? null
  return value === null || (typeof value === 'string' && value.length <= max) ? value : bad(name)
}

function flag(o, name) {
  const value = o[name] ?? false
  return typeof value === 'boolean' ? value : bad(name)
}

function choice(o, name, from) {
  const value = text(o, name, 100)
  return value === null || from.includes(value) ? value : bad(name)
}

function each(list, read) {
  return Array.isArray(list) ? list.map((o) => (isObject(o) ? read(o) : bad('item'))) : bad('list')
}

/** The entry in [o], all of it checked. What isn't known is left out. @throws */
export function readEntry(o) {
  const id = text(o, 'id', 100)
  if (!id?.trim()) bad('id')
  const amount = o.amountMl instanceof Fraction ? o.amountMl.value : (o.amountMl ?? null)
  if (amount !== null && !(typeof amount === 'number' && amount >= 0 && amount <= MAX_ML)) bad('amount')
  const entry = {
    id,
    kind: choice(o, 'kind', KINDS) ?? bad('kind'),
    start: whole(o, 'start'),
    end: wholeOrNull(o, 'end'),
    segments: each(o.segments ?? [], (s) => ({ side: choice(s, 'side', SIDES) ?? bad('side'), start: whole(s, 'start'), end: wholeOrNull(s, 'end') })),
    amountMl: amount === null ? null : amount + 0,
    milk: choice(o, 'milk', MILKS),
    wet: flag(o, 'wet'),
    dirty: flag(o, 'dirty'),
    stool: choice(o, 'stool', STOOLS),
    note: text(o, 'note', MAX_TEXT),
    transcript: text(o, 'transcript', MAX_TEXT),
    updatedAt: whole(o, 'updatedAt'),
    addedBy: text(o, 'addedBy', 100),
  }
  if (!isConsistent(entry)) bad('times')
  return entry
}

/** The rules the rest of the app relies on, such as a breastfeed always having a side. */
function isConsistent({ kind, start, end, segments }) {
  if (end !== null && (!(kind === 'BREAST' || kind === 'SLEEP') || end < start)) return false
  if (kind !== 'BREAST') return segments.length === 0
  if (!segments.length || segments.some((s) => s.end !== null && s.end < s.start)) return false
  if (segments.some((s, i) => i > 0 && (segments[i - 1].end === null || s.start < segments[i - 1].end))) return false
  return end === null || segments.at(-1).end !== null
}

/** As Android's own JSON writes it, which is particular about slashes. Half an emoji is escaped, so that it arrives as it was. */
export const write = (value, indent) => JSON.stringify(value, null, indent).replaceAll('/', '\\/')

const given = (value) => value ?? undefined

/** [e] with everything in its usual order, and without what is empty. */
export const plainEntry = (e) => ({
  id: e.id,
  kind: e.kind,
  start: e.start,
  end: given(e.end),
  segments: e.segments.length ? e.segments.map((s) => ({ side: s.side, start: s.start, end: given(s.end) })) : undefined,
  wet: e.wet || undefined,
  dirty: e.dirty || undefined,
  amountMl: given(e.amountMl),
  milk: given(e.milk),
  stool: given(e.stool),
  note: given(e.note),
  transcript: given(e.transcript),
  updatedAt: e.updatedAt,
  addedBy: given(e.addedBy),
})

export const plainPerson = (p) => ({ id: p.id, name: p.name, updatedAt: p.updatedAt })

export function itemText({ entry, gone, person }) {
  if (entry) return write({ entry: plainEntry(entry) })
  return write(gone ? { gone: { id: gone.id, at: gone.at } } : { person: plainPerson(person) })
}

// Android's JSON is easy-going about these two.
function string(o, name) {
  const value = o[name] instanceof Fraction ? o[name].value : o[name]
  return value === undefined ? bad(name) : typeof value === 'object' && value !== null ? JSON.stringify(value) : String(value)
}
function long(o, name) {
  const value = o[name] instanceof Fraction ? o[name].value : o[name]
  const number = typeof value === 'number' ? value : typeof value === 'string' && value.trim() ? Number(value) : NaN
  return Number.isNaN(number) ? bad(name) : Math.trunc(number)
}

/** Null if it makes no sense. */
export function readItem(text) {
  try {
    const root = parse(text)
    if (!isObject(root)) return null
    if (isObject(root.entry)) return { entry: readEntry(root.entry) }
    if (isObject(root.gone)) return { gone: { id: string(root.gone, 'id'), at: long(root.gone, 'at') } }
    if (isObject(root.person)) {
      return { person: { id: string(root.person, 'id'), name: string(root.person, 'name'), updatedAt: long(root.person, 'updatedAt') } }
    }
  } catch {
    // Not for this version of the app.
  }
  return null
}

/** What matters most first, for when there is a lot: names, deletions, then entries from the newest. */
export function inOrder(items) {
  const rank = (item) => (item.person ? 0 : item.gone ? 1 : 2)
  return [...items].sort((a, b) => rank(a) - rank(b) || (a.entry && b.entry ? b.entry.start - a.entry.start : 0))
}

/** How Kotlin would write a Double. */
function double(value) {
  if (value === null) return 'null'
  if (value === 0 || (value >= 1e-3 && value < 1e7)) return Number.isInteger(value) ? `${value}.0` : String(value)
  const [digits, power] = value.toExponential().split('e')
  return `${digits.includes('.') ? digits : `${digits}.0`}E${Number(power)}`
}

/** Exactly what Kotlin's Entry.toString() says, since that is what decides when both phones changed something in the same millisecond. */
export const inWords = (e) =>
  `Entry(id=${e.id}, kind=${e.kind}, start=${e.start}, end=${e.end}, segments=[${e.segments
    .map((s) => `Segment(side=${s.side}, start=${s.start}, end=${s.end})`)
    .join(', ')}], amountMl=${double(e.amountMl)}, milk=${e.milk}, wet=${e.wet}, dirty=${e.dirty}, stool=${e.stool}, note=${e.note}, ` +
  `transcript=${e.transcript}, updatedAt=${e.updatedAt}, addedBy=${e.addedBy})`

const by = (a, b) => (a < b ? -1 : a > b ? 1 : 0)

/** More than 0 if [a] is the newer version of the same thing. The newest wins; for a tie any fixed rule will do, so long as both phones share it. */
export function compare(a, b) {
  if (a.person || b.person) return by(a.person.updatedAt, b.person.updatedAt) || by(a.person.name, b.person.name)
  return by(versionOf(a), versionOf(b)) || by(Boolean(a.entry), Boolean(b.entry)) || (a.entry && b.entry ? by(inWords(a.entry), inWords(b.entry)) : 0)
}
