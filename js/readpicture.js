/**
 * What can be done to a picture in grey before its words are read, and what the reader found, made into lines. Pure: js/reader.js puts it to work on the phone.
 *
 * @typedef {{ w: number, h: number, grey: Uint8Array }} Picture
 */
import { rowsOf } from './medicinelabel.js'

/** Below these, of 100, a word or its least sure letter isn't certain. On the made-up pictures (test/reader) every wrong number was below. */
const SURE_WORD = 82
const SURE_LETTER = 90
const NOISE = 30
/** A line that still slopes more than this is seen from the side. Its letters lean, and a 9 may look like a 2. In radians: a degree and a half. */
const SLANT = 0.026
const PAPER = 235

/** Red, green, blue and see-through become grey. @returns {Picture} */
export function greyOf(/** @type {{ width: number, height: number, data: Uint8ClampedArray }} */ { width: w, height: h, data }) {
  const grey = new Uint8Array(w * h)
  for (let i = 0; i < grey.length; i++) grey[i] = (data[4 * i] * 77 + data[4 * i + 1] * 150 + data[4 * i + 2] * 29) >> 8
  return { w, h, grey }
}

/** Between four neighbours. */
const between = (grid, w, at, u, v) => (grid[at] * (1 - u) + grid[at + 1] * u) * (1 - v) + (grid[at + w] * (1 - u) + grid[at + w + 1] * u) * v

/** A shadow over half of the label is taken away: every spot is measured by how light the paper around it is. */
export function evened({ w, h, grey }) {
  const block = 24
  const [across, down] = [Math.max(2, Math.ceil(w / block)), Math.max(2, Math.ceil(h / block))]
  let light = new Float32Array(across * down)
  for (let j = 0; j < down; j++) for (let i = 0; i < across; i++) {
    const many = new Uint32Array(256)
    let all = 0
    for (let y = Math.min(h - 1, j * block); y < Math.min(h, (j + 1) * block); y += 2) for (let x = Math.min(w - 1, i * block); x < Math.min(w, (i + 1) * block); x += 2) { many[grey[y * w + x]]++; all++ }
    let value = 255
    for (let sum = many[value]; sum < all * 0.15 && value > 0;) sum += many[--value]
    light[j * across + i] = value
  }
  for (let pass = 0; pass < 2; pass++) {
    const next = new Float32Array(light.length)
    for (let j = 0; j < down; j++) for (let i = 0; i < across; i++) {
      let [sum, all] = [0, 0]
      for (let y = Math.max(0, j - 2); y <= Math.min(down - 1, j + 2); y++) for (let x = Math.max(0, i - 2); x <= Math.min(across - 1, i + 2); x++) { sum += light[y * across + x]; all++ }
      next[j * across + i] = sum / all
    }
    light = next
  }
  const out = new Uint8Array(w * h)
  for (let y = 0; y < h; y++) {
    const v = Math.min(down - 1.001, Math.max(0, y / block - 0.5))
    for (let x = 0; x < w; x++) {
      const u = Math.min(across - 1.001, Math.max(0, x / block - 0.5))
      out[y * w + x] = Math.min(255, (grey[y * w + x] / Math.max(24, between(light, across, (v | 0) * across + (u | 0), u % 1, v % 1))) * PAPER)
    }
  }
  return { w, h, grey: out }
}

export function scaled({ w, h, grey }, by) {
  const [wide, high] = [Math.round(w * by), Math.round(h * by)]
  const out = new Uint8Array(wide * high)
  for (let y = 0; y < high; y++) {
    const v = Math.min(h - 1.001, y / by)
    for (let x = 0; x < wide; x++) { const u = Math.min(w - 1.001, x / by); out[y * wide + x] = between(grey, w, (v | 0) * w + (u | 0), u % 1, v % 1) }
  }
  return { w: wide, h: high, grey: out }
}

const DEGREE = Math.PI / 180
/** How much the lines of words slope, in radians. At the right angle the dark dots gather in rows. */
export function slopeOf({ w, h, grey }) {
  const by = 3
  const [wide, high] = [Math.floor(w / by), Math.floor(h / by)]
  const dots = []
  const at = (x, y) => grey[y * by * w + x * by]
  for (let y = 2; y < high - 2; y++) for (let x = 2; x < wide - 2; x++) if (at(x, y) < 150 && Math.max(at(x, y - 2), at(x, y + 2)) - at(x, y) > 70) dots.push(x - wide / 2, y - high / 2)
  if (dots.length < 400) return 0
  const clear = (degrees) => {
    const [sine, cosine] = [Math.sin(degrees * DEGREE), Math.cos(degrees * DEGREE)]
    const rows = new Uint32Array(2 * (wide + high))
    for (let i = 0; i < dots.length; i += 2) rows[Math.round(dots[i + 1] * cosine - dots[i] * sine + wide + high)]++
    let sum = 0
    for (let i = 1; i < rows.length; i++) sum += (rows[i] - rows[i - 1]) ** 2
    return sum
  }
  let [best, most] = [0, clear(0)]
  const look = (degrees) => { const it = clear(degrees); if (it > most) [best, most] = [degrees, it] }
  for (let it = -20; it <= 20; it += 0.5) look(it)
  for (let it = best - 0.5, end = best + 0.5; it <= end; it += 0.1) look(it)
  return best * DEGREE
}

export function turned({ w, h, grey }, angle) {
  if (Math.abs(angle) < 0.004) return { w, h, grey }
  const out = new Uint8Array(w * h).fill(PAPER)
  const [sine, cosine] = [Math.sin(angle), Math.cos(angle)]
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const [u, v] = [(x - w / 2) * cosine - (y - h / 2) * sine + w / 2, (x - w / 2) * sine + (y - h / 2) * cosine + h / 2]
    if (u >= 0 && v >= 0 && u < w - 1.01 && v < h - 1.01) out[y * w + x] = between(grey, w, (v | 0) * w + (u | 0), u % 1, v % 1)
  }
  return { w, h, grey: out }
}

/** The picture ready for the reader, twice: two sizes, so that what is read by chance is hardly read twice. */
export function readyToRead(/** @type {Picture} */ picture) {
  const even = evened(picture)
  const slope = slopeOf(even)
  const level = turned(even, slope)
  return { slope, pictures: [level, scaled(level, 0.8)] }
}

/**
 * [lines]: { slope, words: { text, sure, least: 0 to 100, box: [left, top, right, bottom] } }, as the reader found them in a picture of [w] by [h] that was turned by [slope]. What touches the
 * edge may have lost a digit there, so it isn't certain.
 */
export function linesOf(lines, { w, h }, slope) {
  const [sine, cosine] = [Math.sin(slope), Math.cos(slope)]
  const isInside = (x, y) => { const u = (x - w / 2) * cosine - (y - h / 2) * sine; const v = (x - w / 2) * sine + (y - h / 2) * cosine; return Math.abs(u) < w * 0.488 && Math.abs(v) < h * 0.488 }
  return rowsOf(lines.map((line) => line.words.filter((it) => it.sure > NOISE).map(({ text, sure, least, box: [left, top, right, bottom], box }) =>
    ({ text, box, isSure: sure >= SURE_WORD && least >= SURE_LETTER && Math.abs(line.slope) < SLANT && isInside(left, top) && isInside(right, bottom) && isInside(left, bottom) && isInside(right, top) }))))
}
