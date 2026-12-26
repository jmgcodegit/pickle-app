import { fromBase64, fromUtf8, join, toBase64, utf8 } from './bytes.js'

const { subtle } = crypto
const HMAC = { name: 'HMAC', hash: 'SHA-256' }
const NONCE = 12

/** Raise when older versions of the app couldn't make sense of what this one writes. */
export const FORMAT = 1

/** Written by a later version of the app. */
export function isNewer(closed) {
  const dot = closed.indexOf('.')
  const format = dot < 0 ? '' : closed.slice(0, dot)
  return /^[+-]?\d{1,10}$/.test(format) && Number(format) <= 0x7fffffff && Number(format) > FORMAT
}

async function hmac(key, text) {
  const signing = await subtle.importKey('raw', key, HMAC, false, ['sign'])
  return new Uint8Array(await subtle.sign('HMAC', signing, utf8(text)))
}

/**
 * Locks everything before it leaves the phone: AES-256-GCM, tied to its place and version, so that whoever runs the database can
 * neither read it nor swap one thing for another.
 */
export class Vault {
  #room
  #lock
  #names
  #places = new Map()

  static async of(family) {
    const vault = new Vault()
    vault.#room = family.room
    // One secret, a different key for each job.
    vault.#lock = await subtle.importKey('raw', await hmac(family.key, 'pickle lock'), 'AES-GCM', false, ['encrypt', 'decrypt'])
    vault.#names = await subtle.importKey('raw', await hmac(family.key, 'pickle names'), HMAC, false, ['sign'])
    return vault
  }

  /** Where something is kept. Always a valid name in the database, and says nothing about what it is. */
  async place(what) {
    let place = this.#places.get(what)
    if (!place) {
      place = toBase64(new Uint8Array(await subtle.sign('HMAC', this.#names, utf8(what))).slice(0, 16))
      this.#places.set(what, place)
    }
    return place
  }

  #how(iv, place, version) {
    return { name: 'AES-GCM', iv, additionalData: utf8(`${FORMAT}|${this.#room}|${place}|${version}`), tagLength: 128 }
  }

  async close(place, version, text) {
    const nonce = crypto.getRandomValues(new Uint8Array(NONCE))
    const locked = await subtle.encrypt(this.#how(nonce, place, version), this.#lock, utf8(text))
    return `${FORMAT}.${toBase64(join(nonce, new Uint8Array(locked)))}`
  }

  /** Null if it wasn't locked with this family's key, for this place and version. */
  async open(place, version, closed) {
    if (!closed.startsWith(`${FORMAT}.`)) return null
    const bytes = fromBase64(closed.slice(closed.indexOf('.') + 1))
    if (!bytes || bytes.length < NONCE) return null
    try {
      return fromUtf8(await subtle.decrypt(this.#how(bytes.slice(0, NONCE), place, version), this.#lock, bytes.slice(NONCE)))
    } catch {
      return null
    }
  }
}
