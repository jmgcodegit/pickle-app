// Bytes as text and back, as strict as the Android app is about it.

const encoder = new TextEncoder()
const decoder = new TextDecoder('utf-8', { ignoreBOM: true })
export const utf8 = (text) => encoder.encode(text)
export const fromUtf8 = (bytes) => decoder.decode(bytes)

export function join(...parts) {
  const all = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let at = 0
  for (const part of parts) {
    all.set(part, at)
    at += part.length
  }
  return all
}

const URL_SAFE = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'
const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'

function toLetters(bytes, letters, size) {
  let out = ''
  let held = 0
  let bits = 0
  for (const byte of bytes) {
    held = ((held << 8) | byte) & 0xffff
    bits += 8
    while (bits >= size) {
      bits -= size
      out += letters[(held >> bits) & ((1 << size) - 1)]
    }
  }
  return bits ? out + letters[(held << (size - bits)) & ((1 << size) - 1)] : out
}

/** Null if a letter doesn't belong, or, if [strict], if the bits left over aren't zero. */
function fromLetters(text, letters, size, strict) {
  const out = new Uint8Array(Math.floor((text.length * size) / 8))
  let held = 0
  let bits = 0
  let n = 0
  for (const letter of text) {
    const value = letters.indexOf(letter)
    if (value < 0) return null
    held = ((held << size) | value) & 0xffff
    bits += size
    if (bits >= 8) {
      bits -= 8
      out[n++] = (held >> bits) & 0xff
    }
  }
  if (strict && (bits >= size || held & ((1 << bits) - 1))) return null
  return out
}

export const toBase32 = (bytes) => toLetters(bytes, BASE32, 5)
export const fromBase32 = (text) => fromLetters(text, BASE32, 5, false)

/** URL-safe, without the padding. */
export const toBase64 = (bytes) => toLetters(bytes, URL_SAFE, 6)

/** With or without its padding, but not with half of it. Null if it isn't base64. */
export function fromBase64(text) {
  const bare = text.replace(/={1,2}$/, '')
  if (bare !== text && text.length % 4) return null
  return fromLetters(bare, URL_SAFE, 6, true)
}

export const sameBytes = (a, b) => a.length === b.length && a.every((byte, i) => byte === b[i])
