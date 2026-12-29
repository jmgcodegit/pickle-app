// How the private space's key reaches a phone that may have it, through the shared room, which everyone in the log can read. As PrivateItems.kt on
// Android, to the byte: test/private/cases.json.
//
//   { device: { id: phone, person, key: its public key, updatedAt } }, at the place "item device-<phone>": each phone says so once.
//   { grant: { phone, person, space, pumping: true or left out, to: its public key, by: phone, byPerson, byKey: the sender's public key, once: a public key
//     used once, box: what only that phone can open, updatedAt } }, at the place "item grant-<phone>".
//
// Whoever has the shared key can write such items too. So who is let in is asked, with a code that is the same on both phones, and a grant only opens with
// the sender's key that the phone knows already: it proves who made it. Keys and boxes are base64url without padding.
import { fromBase64, fromUtf8, join, toBase64, utf8 } from './bytes.js'

const { subtle } = crypto
const CURVE = { name: 'ECDH', namedCurve: 'P-256' }
const ABOUT = 'pickle private 1'
const NONCE = new Uint8Array(12)
const A_ROOM = /^[A-Za-z0-9_-]{22}$/
const sha256 = async (text) => new Uint8Array(await subtle.digest('SHA-256', utf8(text)))

// The curve's own numbers. Not every browser may look whether a point is on it, and another one could give the private key away.
const P = 0xffffffff00000001000000000000000000000000ffffffffffffffffffffffffn
const B = 0x5ac635d8aa3a93e7b3ebbd55769886bc651d06b0cc53b0f63bce3c3e27d2604bn
const number = (bytes) => bytes.reduce((n, byte) => (n << 8n) | BigInt(byte), 0n)
function isPoint(key) {
  if (key?.length !== 65 || key[0] !== 4) return false
  const [x, y] = [number(key.slice(1, 33)), number(key.slice(33))]
  return x < P && y < P && (y * y - (x * x * x - 3n * x + B)) % P === 0n
}

/** A new pair of keys: { public: base64url, private }. The private half can't be read by anybody, this app included, unless [open]. */
export async function newPair(open = false) {
  const { publicKey, privateKey } = await subtle.generateKey(CURVE, open, ['deriveBits'])
  return { public: toBase64(new Uint8Array(await subtle.exportKey('raw', publicKey))), private: open ? await subtle.exportKey('jwk', privateKey) : privateKey }
}

/** From its number, 32 bytes, and its point, both as base64url. For the shared cases. */
export function pairOf(secret, open) {
  const point = fromBase64(open)
  return { public: open, private: { kty: 'EC', crv: 'P-256', d: secret, x: toBase64(point.slice(1, 33)), y: toBase64(point.slice(33)) } }
}

/** What both of two pairs come to: 32 bytes. Null if [theirs] isn't a proper key. */
export async function agree(mine, theirs) {
  const key = fromBase64(theirs)
  if (!isPoint(key)) return null
  try {
    const secret = mine.private instanceof CryptoKey ? mine.private : await subtle.importKey('jwk', mine.private, CURVE, false, ['deriveBits'])
    return new Uint8Array(await subtle.deriveBits({ name: 'ECDH', public: await subtle.importKey('raw', key, CURVE, false, []) }, secret, 256))
  } catch {
    return null
  }
}

/** "1234 5678 9012", for two people to compare: whoever wants to pass their phone off as another's would have to hit all of it. */
export async function codeOf(key) {
  const bytes = await sha256(`pickle code 1|${key}`)
  const pairs = Array.from({ length: 6 }, (_, i) => String((bytes[2 * i] * 256 + bytes[2 * i + 1]) % 100).padStart(2, '0'))
  return pairs.join('').match(/.{4}/g).join(' ')
}

/** What a private space is called where others can read it. */
export const spaceOf = async (room) => toBase64((await sha256(`pickle space 1|${room}`)).slice(0, 16))

/** None of the parts can have a "|" in it. */
const beside = (room, g) => [ABOUT, room, g.space, g.person, g.phone, g.to, g.byPerson, g.by, g.byKey, g.once, g.updatedAt].join('|')

/** From the key used once, so that no two are alike, and from the sender's own, so that nobody else can have made it. */
async function lock(once, own, room, grant) {
  const from = await subtle.importKey('raw', join(once, own), 'HKDF', false, ['deriveKey'])
  return subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: utf8(ABOUT), info: utf8(beside(room, grant)) }, from, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
}
const how = (room, grant) => ({ name: 'AES-GCM', iv: NONCE, additionalData: utf8(beside(room, grant)), tagLength: 128 })

/**
 * Locks [way] for one phone alone, in the log at [room]. [way]: { room, key, at } or { out: true, at }, where [at] is when that private space began. [to] is
 * { id, person, key } of that phone, [from] { id, person, pair } of this one. Null if [to] hasn't a proper key. [once] is only for tests to choose.
 */
export async function seal({ way, space, pumping, to, from, room, updatedAt }, once = undefined) {
  // Each lock is used for one box only, so the nonce can be nothing.
  const single = once ?? (await newPair())
  const grant = { phone: to.id, person: to.person, space, pumping: Boolean(pumping), to: to.key, by: from.id, byPerson: from.person, byKey: from.pair.public, once: single.public, updatedAt }
  const [first, second] = [await agree(single, to.key), await agree(from.pair, to.key)]
  if (!first || !second) return null
  const text = JSON.stringify(way.out ? { at: way.at, out: true } : { at: way.at, room: way.room, key: toBase64(way.key) })
  const box = await subtle.encrypt(how(room, grant), await lock(first, second, room, grant), utf8(text))
  return { ...grant, box: toBase64(new Uint8Array(box)) }
}

/** { room, key, at } or { out: true, at }. Null unless it was made for [mine], by the phone whose key is [sender], and nothing about it has been changed since. */
export async function openGrant(grant, room, mine, sender) {
  if (sender !== grant.byKey || grant.to !== mine.public) return null
  try {
    const [first, second] = [await agree(mine, grant.once), await agree(mine, grant.byKey)]
    if (!first || !second) return null
    const text = JSON.parse(fromUtf8(await subtle.decrypt(how(room, grant), await lock(first, second, room, grant), fromBase64(grant.box))))
    if (!Number.isSafeInteger(text.at)) return null
    if (text.out === true) return { out: true, at: text.at }
    const key = fromBase64(text.key)
    return A_ROOM.test(text.room) && key?.length === 32 ? { room: text.room, key, at: text.at } : null
  } catch {
    return null
  }
}
