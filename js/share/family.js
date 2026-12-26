import { fromBase32, fromBase64, fromUtf8, join, sameBytes, toBase32, toBase64, utf8 } from './bytes.js'

// A family is { database, room, key }: where its database is, the name of its room there, and the secret (32 bytes) that locks it.
// Whoever has all three can read and write the log, so none of it is ever written to the console.

const { subtle } = crypto

/** A test's own server, and only for a page that comes from this computer itself. */
const testing = () => !globalThis.location || /^(127\.0\.0\.1|localhost)$/.test(globalThis.location.hostname)
const FIREBASE = /^[a-z0-9-]+\.(firebaseio\.com|[a-z0-9-]+\.firebasedatabase\.app)$/

/** [text] as a proper address, or null if it can't be a Firebase database's. */
export function databaseAddress(text) {
  const trimmed = text.trim().replace(/^["'<>]+|["'<>]+$/g, '')
  if (testing() && trimmed.startsWith('http://127.0.0.1:')) return trimmed
  const host = trimmed.toLowerCase().replace(/^https:\/\//, '').replace(/^http:\/\//, '').split('/')[0].split('?')[0]
  return FIREBASE.test(host) ? `https://${host}` : null
}

const NAME = 'PICKLE'
const FORMAT = 1
const ROOM = 16
const KEY = 32
const CHECK = 4

const check = async (content) => new Uint8Array(await subtle.digest('SHA-256', join(utf8(NAME + FORMAT), content))).slice(0, CHECK)

/** The text behind the QR code. Capitals and digits, and a full stop to show where it ends. */
export async function writeInvite(family) {
  const content = join(fromBase64(family.room), family.key, utf8(family.database.replace(/^https:\/\//, '')))
  return `${NAME}${FORMAT}:${toBase32(join(content, await check(content)))}.`
}

/** { family }, or { message } for the person. */
export async function readInvite(text) {
  // Messages get wrapped, quoted and padded with invisible characters on the way.
  const found = String(text ?? '').toUpperCase().replace(/[^A-Z0-9:.]/g, '').match(/PICKLE(\d{1,3}):([A-Z2-7]*)(\.?)/)
  if (!found) return { message: "That isn't an invite from Pickle Tracker. Copy the one the other parent's app shows." }
  const [, format, body, end] = found
  if (Number(format) > FORMAT) return { message: 'That invite is from a newer version of the app. Close this one, open it again, then try once more.' }
  if (!end) return { message: 'Part of the invite is missing. Copy all of it, up to the full stop.' }
  const bytes = fromBase32(body)
  const content = bytes.slice(0, Math.max(0, bytes.length - CHECK))
  const address = fromUtf8(content.slice(ROOM + KEY))
  const database = address && databaseAddress(address)
  if (!database || !sameBytes(await check(content), bytes.slice(content.length))) {
    return { message: 'That invite is damaged. Copy it again.' }
  }
  return { family: { database, room: toBase64(content.slice(0, ROOM)), key: content.slice(ROOM, ROOM + KEY) } }
}

export const newRoom = () => toBase64(crypto.getRandomValues(new Uint8Array(ROOM)))
export const sameFamily = (a, b) => a === b || Boolean(a && b && a.database === b.database && a.room === b.room && sameBytes(a.key, b.key))
