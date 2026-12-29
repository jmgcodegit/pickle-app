// One thing that travels: an entry, a deletion or a person, as { entry }, { gone: { id, at } } or { person: { id, name, updatedAt } }.
// Since 1.2.6 also { push }: where and when a phone with this app wants to be reminded (js/push.js), since 1.2.13 another one with `pump` if it is about that too, and since 1.2.8
// { role: { person, can: 'own'|'everything', by, updatedAt } }: what someone may do (js/rights.js), and since 1.2.11 { claim }, which travels as "admin":
// who is the admin, and { phone: { person, knows, updatedAt } }: what the app on someone's phone keeps to. Since 1.2.14 { device }
// and { grant }: how a phone gets into the private space (handed.js), and { doc }, see js/share/doc.js: one of the small documents that
// log.space() keeps for everyone, or its deletion. Older versions skip all seven.
// A deletion takes the place of the entry it deletes. Read and written to the letter as the Android app does.

import { fromBase64 } from './bytes.js'
import { idOfDoc, plainDoc, readDoc } from './doc.js'

const KINDS = ['BREAST', 'BOTTLE', 'SLEEP', 'NAPPY', 'NOTE']
const SIDES = ['LEFT', 'RIGHT']
const MILKS = ['COLOSTRUM', 'EXPRESSED', 'FORMULA']
const STOOLS = ['MECONIUM', 'TRANSITIONAL', 'YELLOW', 'GREEN']
/** Versions before 1.2.7 would turn down a whole nappy for one of these, so they travel as "colour", which those have never heard of. */
const NEW_STOOLS = ['BROWN', 'PALE']
export const isNewStool = (stool) => NEW_STOOLS.includes(stool)
const MAX_TEXT = 100_000
const MAX_ML = 1_000_000
const LATEST = 4_102_444_800_000 // The year 2100, so times always make sense.

export const idOfRole = (role) => `role-${role.person}`
export const idOf = (item) =>
  item.role ? idOfRole(item.role) : item.claim ? `admin-${item.claim.id}` : item.phone ? `phone-${item.phone.person}`
  : item.device ? `device-${item.device.id}` : item.grant ? `grant-${item.grant.phone}` : item.doc ? idOfDoc(item.doc) : (item.entry ?? item.gone ?? item.person ?? item.push).id
export const versionOf = (item) => item.entry?.updatedAt ?? item.gone?.at ?? (item.person ?? item.push ?? item.role ?? item.claim ?? item.phone ?? item.device ?? item.grant ?? item.doc).updatedAt
/** Not part of the log itself: what this app keeps beside it. */
export const isBeside = (item) => Boolean(item.push || item.role || item.claim || item.phone || isHanded(item) || item.doc)
/** About the private space. */
export const isHanded = (item) => Boolean(item.device || item.grant)

/** What this app says it keeps to, as { phone }. 1: the admin. */
export const KNOWS_ADMIN = 1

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

/** One that is too new for this version is left out, and the nappy kept. */
const newStool = (name) => ([...STOOLS, ...NEW_STOOLS].includes(name) ? name : null)

function each(list, read) {
  return Array.isArray(list) ? list.map((o) => (isObject(o) ? read(o) : bad('item'))) : bad('list')
}

/** The entry in [o], all of it checked. What isn't known is left out. @throws */
export function readEntry(o) {
  // Moving into the private space makes one a little longer than what older versions allow, but they never see it.
  const id = text(o, 'id', 120)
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
    stool: choice(o, 'stool', [...STOOLS, ...NEW_STOOLS]) ?? newStool(text(o, 'colour', 100)),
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

/** Where and when to remind. @throws */
function readPush(o) {
  const needed = (name) => text(o, name, 4_000) || bad(name)
  return {
    id: needed('id'),
    updatedAt: whole(o, 'updatedAt'),
    on: flag(o, 'on'),
    endpoint: needed('endpoint'),
    p256dh: needed('p256dh'),
    auth: needed('auth'),
    vapidPublic: needed('vapidPublic'),
    vapidPrivate: needed('vapidPrivate'),
    minutes: whole(o, 'minutes'),
    fromStart: flag(o, 'fromStart'),
    person: text(o, 'person', 100),
    test: wholeOrNull(o, 'test'),
    // About when to pump, not about feeds. Then `minutes` is 0: versions from before pumping don't know this one, and would remind of a feed.
    pump: flag(o, 'pump') || null,
    // About tasks: "mine", or "anyone" for those that anyone can do as well. Again `minutes` is 0.
    tasks: ['mine', 'anyone'].includes(o.tasks) ? o.tasks : null,
  }
}

/** What someone may do. @throws */
function readRole(o) {
  const person = string(o, 'person')
  const can = string(o, 'can')
  if (!person.trim() || person.length > 100) bad('person')
  if (can !== 'own' && can !== 'everything') bad('can')
  return { person, can, by: string(o, 'by'), updatedAt: long(o, 'updatedAt') }
}

/** Someone, or something, by its id. @throws */
function someone(o, name, orNobody = false) {
  const id = string(o, name)
  return id.length > 100 || (!orNobody && !id.trim()) ? bad(name) : id
}

/** Who is the admin, see adminOf in js/rights.js. @throws */
const readClaim = (o) => ({
  id: someone(o, 'id'), person: someone(o, 'person', true), by: someone(o, 'by'), after: someone(o, 'after', true), at: long(o, 'at'), updatedAt: long(o, 'updatedAt'),
})

/** @throws */
const readPhone = (o) => ({ person: someone(o, 'person'), knows: long(o, 'knows'), updatedAt: long(o, 'updatedAt') })

const named = (o, name) => { const id = string(o, name); return /^[A-Za-z0-9_.:-]{1,100}$/.test(id) ? id : bad(name) }
const publicKey = (o, name) => { const key = string(o, name); return fromBase64(key)?.length === 65 ? key : bad(name) }

/** A phone that can be let into the private space, and whose it is. @throws */
const readDevice = (o) => ({ id: named(o, 'id'), person: named(o, 'person'), key: publicKey(o, 'key'), updatedAt: long(o, 'updatedAt') })

/** The way in, for one phone. @throws */
function readGrant(o) {
  const box = string(o, 'box')
  if (!box || box.length > 2_000) bad('box')
  return {
    phone: named(o, 'phone'), person: named(o, 'person'), space: named(o, 'space'), pumping: String(o.pumping).toLowerCase() === 'true', to: publicKey(o, 'to'), by: named(o, 'by'),
    byPerson: named(o, 'byPerson'), byKey: publicKey(o, 'byKey'), once: publicKey(o, 'once'), box, updatedAt: long(o, 'updatedAt'),
  }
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
  [isNewStool(e.stool) ? 'colour' : 'stool']: given(e.stool),
  note: given(e.note),
  transcript: given(e.transcript),
  updatedAt: e.updatedAt,
  addedBy: given(e.addedBy),
})

export const plainPerson = (p) => ({ id: p.id, name: p.name, updatedAt: p.updatedAt })

/** [test] is only there once one has been asked for, and [pump] or [tasks] only if that is what it is about. */
const plainPush = (p) => ({
  id: p.id, updatedAt: p.updatedAt, on: p.on, endpoint: p.endpoint, p256dh: p.p256dh, auth: p.auth, vapidPublic: p.vapidPublic, vapidPrivate: p.vapidPrivate,
  minutes: p.minutes, fromStart: p.fromStart, person: given(p.person), test: given(p.test), pump: p.pump || undefined, tasks: given(p.tasks),
})

const plainRole = (r) => ({ person: r.person, can: r.can, by: r.by, updatedAt: r.updatedAt })

const plainClaim = (c) => ({ id: c.id, person: c.person, by: c.by, after: c.after, at: c.at, updatedAt: c.updatedAt })
const plainPhone = (p) => ({ person: p.person, knows: p.knows, updatedAt: p.updatedAt })

const plainDevice = (d) => ({ id: d.id, person: d.person, key: d.key, updatedAt: d.updatedAt })
const plainGrant = (g) => ({
  phone: g.phone, person: g.person, space: g.space, pumping: g.pumping || undefined, to: g.to, by: g.by, byPerson: g.byPerson, byKey: g.byKey, once: g.once, box: g.box, updatedAt: g.updatedAt,
})

export function itemText({ entry, gone, person, push, role, claim, phone, device, grant, doc }) {
  if (doc) return write({ doc: plainDoc(doc) })
  if (device) return write({ device: plainDevice(device) })
  if (grant) return write({ grant: plainGrant(grant) })
  if (claim) return write({ admin: plainClaim(claim) })
  if (phone) return write({ phone: plainPhone(phone) })
  if (role) return write({ role: plainRole(role) })
  if (push) return write({ push: plainPush(push) })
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
    if (isObject(root.push)) return { push: readPush(root.push) }
    if (isObject(root.role)) return { role: readRole(root.role) }
    if (isObject(root.admin)) return { claim: readClaim(root.admin) }
    if (isObject(root.phone)) return { phone: readPhone(root.phone) }
    if (isObject(root.device)) return { device: readDevice(root.device) }
    if (isObject(root.grant)) return { grant: readGrant(root.grant) }
    const doc = readDoc(root.doc)
    if (doc) return { doc }
  } catch {
    // Not for this version of the app.
  }
  return null
}

/** What matters most first, for when there is a lot: who may do what, names, deletions, then entries from the newest. */
export function inOrder(items) {
  const rank = (item) => (item.role ? -2 : item.claim || item.phone || isHanded(item) ? -1 : item.person || item.push ? 0 : item.gone || item.doc ? 1 : 2)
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
  if (isBeside(a) || isBeside(b)) return by(versionOf(a), versionOf(b)) || by(itemText(a), itemText(b))
  if (a.person || b.person) return by(a.person.updatedAt, b.person.updatedAt) || by(a.person.name, b.person.name)
  return by(versionOf(a), versionOf(b)) || by(Boolean(a.entry), Boolean(b.entry)) || (a.entry && b.entry ? by(inWords(a.entry), inWords(b.entry)) : 0)
}
