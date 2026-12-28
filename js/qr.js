// Draws a QR code as ISO 18004 says, with error correction level M. The same as PlainQr.kt, which draws the iPhone app's.

// For each version from 1 on: the check bytes of a block, and the number of blocks. An invite is version 7.
const CHECKS = [10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26]
const BLOCKS = [1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16]
const CAPITALS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:'

/** What is in the code: two capitals or digits take 11 bits instead of 16, so an invite, which is all of those, gets bigger squares. */
function written(text) {
  if (text && [...text].every((it) => CAPITALS.includes(it))) {
    const pairs = text.match(/.{1,2}/g).map((two) => (two.length === 2 ? [CAPITALS.indexOf(two[0]) * 45 + CAPITALS.indexOf(two[1]), 11] : [CAPITALS.indexOf(two), 6]))
    return { mode: 2, length: text.length, lengthBits: (version) => (version < 10 ? 9 : 11), parts: pairs }
  }
  const bytes = [...new TextEncoder().encode(text)]
  return { mode: 4, length: bytes.length, lengthBits: (version) => (version < 10 ? 8 : 16), parts: bytes.map((it) => [it, 8]) }
}

/** All the bytes that fit, once the fixed patterns are taken off. */
function fullSize(version) {
  let squares = (16 * version + 128) * version + 64
  if (version >= 2) {
    const marks = Math.floor(version / 7) + 2
    squares -= (25 * marks - 10) * marks - 55
    if (version >= 7) squares -= 36
  }
  return Math.floor(squares / 8)
}
const dataSize = (version) => fullSize(version) - CHECKS[version - 1] * BLOCKS[version - 1]

function message(version, said) {
  const size = dataSize(version)
  const bits = []
  const add = (value, length) => { for (let i = length - 1; i >= 0; i--) bits.push((value >> i) & 1) }
  add(said.mode, 4)
  add(said.length, said.lengthBits(version))
  for (const [value, length] of said.parts) add(value, length)
  add(0, Math.min(4, size * 8 - bits.length))
  add(0, (8 - (bits.length % 8)) % 8)
  for (let filler = 0xec; bits.length < size * 8; filler ^= 0xec ^ 0x11) add(filler, 8)
  return Array.from({ length: size }, (_, i) => bits.slice(i * 8, i * 8 + 8).reduce((byte, bit) => byte * 2 + bit, 0))
}

/** Cut into blocks, each with its check bytes, and shuffled, so that a scratch hits a little of each. */
function withChecks(version, data) {
  const blocks = BLOCKS[version - 1]
  const checks = CHECKS[version - 1]
  const short = Math.floor(data.length / blocks)
  const shortBlocks = blocks - (data.length % blocks)
  const by = divisor(checks)
  let from = 0
  const cut = Array.from({ length: blocks }, (_, i) => data.slice(from, (from += short + (i < shortBlocks ? 0 : 1))))
  const rest = cut.map((it) => remainder(it, by))
  const all = []
  for (let i = 0; i <= short; i++) for (const it of cut) if (i < it.length) all.push(it[i])
  for (let i = 0; i < checks; i++) for (const it of rest) all.push(it[i])
  return all
}

function times(a, b) {
  let product = 0
  for (let bit = 7; bit >= 0; bit--) {
    product = (product << 1) ^ ((product >>> 7) * 0x11d)
    product ^= ((b >>> bit) & 1) * a
  }
  return product
}

function divisor(degree) {
  const result = new Array(degree).fill(0)
  result[degree - 1] = 1
  let root = 1
  for (let n = 0; n < degree; n++) {
    for (let i = 0; i < degree; i++) result[i] = times(result[i], root) ^ (result[i + 1] ?? 0)
    root = times(root, 2)
  }
  return result
}

function remainder(data, by) {
  let result = new Array(by.length).fill(0)
  for (const byte of data) {
    const factor = byte ^ result[0]
    result = result.map((_, i) => (result[i + 1] ?? 0) ^ times(by[i], factor))
  }
  return result
}

const isTurned = [
  (x, y) => (x + y) % 2, (x, y) => y % 2, (x) => x % 3, (x, y) => (x + y) % 3, (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2,
  (x, y) => ((x * y) % 2) + ((x * y) % 3), (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2, (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2,
]

class Code {
  constructor(version) {
    this.size = version * 4 + 17
    const empty = () => Array.from({ length: this.size }, () => new Array(this.size).fill(false))
    this.black = empty()
    /** Squares that hold no data. */
    this.fixed = empty()
    const { size } = this
    for (let i = 0; i < size; i++) {
      this.#fix(6, i, i % 2 === 0)
      this.#fix(i, 6, i % 2 === 0)
    }
    for (const [x, y] of [[3, 3], [size - 4, 3], [3, size - 4]]) {
      for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
        const ring = Math.max(Math.abs(dx), Math.abs(dy))
        if (x + dx >= 0 && x + dx < size && y + dy >= 0 && y + dy < size) this.#fix(x + dx, y + dy, ring !== 2 && ring !== 4)
      }
    }
    const marks = this.#marks(version)
    const last = marks.at(-1)
    for (const x of marks) for (const y of marks) {
      if ((x === 6 && y === 6) || (x === 6 && y === last) || (x === last && y === 6)) continue
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) this.#fix(x + dx, y + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1)
    }
    this.#format(0)
    if (version >= 7) {
      let rest = version
      for (let i = 0; i < 12; i++) rest = (rest << 1) ^ ((rest >>> 11) * 0x1f25)
      const bits = (version << 12) | rest
      for (let i = 0; i < 18; i++) {
        const [far, near] = [size - 11 + (i % 3), Math.floor(i / 3)]
        this.#fix(far, near, ((bits >> i) & 1) === 1)
        this.#fix(near, far, ((bits >> i) & 1) === 1)
      }
    }
  }

  #fix(x, y, isBlack) {
    this.black[y][x] = isBlack
    this.fixed[y][x] = true
  }

  /** The middles of the small squares, along each side. */
  #marks(version) {
    if (version === 1) return []
    const count = Math.floor(version / 7) + 2
    const step = Math.floor((version * 4 + count * 2 + 1) / (count * 2 - 2)) * 2
    return [6, ...Array.from({ length: count - 1 }, (_, i) => this.size - 7 - (count - 2 - i) * step)]
  }

  /** Which mask it is, twice. Level M is 0. */
  #format(mask) {
    let rest = mask
    for (let i = 0; i < 10; i++) rest = (rest << 1) ^ ((rest >>> 9) * 0x537)
    const bits = ((mask << 10) | rest) ^ 0x5412
    const bit = (i) => ((bits >> i) & 1) === 1
    for (let i = 0; i <= 5; i++) this.#fix(8, i, bit(i))
    this.#fix(8, 7, bit(6))
    this.#fix(8, 8, bit(7))
    this.#fix(7, 8, bit(8))
    for (let i = 9; i <= 14; i++) this.#fix(14 - i, 8, bit(i))
    for (let i = 0; i <= 7; i++) this.#fix(this.size - 1 - i, 8, bit(i))
    for (let i = 8; i <= 14; i++) this.#fix(8, this.size - 15 + i, bit(i))
    this.#fix(8, this.size - 8, true)
  }

  fill(bytes, mask) {
    this.#format(mask)
    let i = 0
    let up = true
    for (let right = this.size - 1; right > 0; right -= 2) {
      if (right === 6) right--
      for (let step = 0; step < this.size; step++) for (const x of [right, right - 1]) {
        const y = up ? this.size - 1 - step : step
        if (this.fixed[y][x]) continue
        const isSet = i < bytes.length * 8 && ((bytes[i >> 3] >> (7 - (i % 8))) & 1) === 1
        this.black[y][x] = isSet !== (isTurned[mask](x, y) === 0)
        i++
      }
      up = !up
    }
  }

  /** How much there is in it that makes a camera's work harder: long runs, big blots, false corners, too dark or too light. */
  get awkwardness() {
    const { black, size } = this
    let sum = 0
    for (let line = 0; line < size; line++) for (const across of [true, false]) {
      const at = (i) => i >= 0 && i < size && (across ? black[line][i] : black[i][line])
      let run = 1
      for (let i = 1; i <= size; i++) {
        if (i < size && at(i) === at(i - 1)) run++
        else {
          if (run >= 5) sum += run - 2
          run = 1
        }
      }
      for (let i = -4; i <= size - 7; i++) {
        const corner = at(i) && !at(i + 1) && at(i + 2) && at(i + 3) && at(i + 4) && !at(i + 5) && at(i + 6)
        if (corner && (![-4, -3, -2, -1].some((it) => at(i + it)) || ![7, 8, 9, 10].some((it) => at(i + it)))) sum += 40
      }
    }
    for (let y = 0; y < size - 1; y++) for (let x = 0; x < size - 1; x++) {
      if (black[y][x] === black[y][x + 1] && black[y][x] === black[y + 1][x] && black[y][x] === black[y + 1][x + 1]) sum += 3
    }
    const percent = Math.floor((black.flat().filter(Boolean).length * 100) / (size * size))
    return sum + Math.floor(Math.abs(percent - 50) / 5) * 10
  }
}

/** The squares of a QR code, as rows of true for black, without any margin. */
export function qr(text) {
  const said = written(text)
  const bits = said.parts.reduce((sum, [, length]) => sum + length, 0)
  const version = CHECKS.findIndex((_, i) => 4 + said.lengthBits(i + 1) + bits <= dataSize(i + 1) * 8) + 1
  if (!version) throw new RangeError('Too long for a QR code')
  const code = new Code(version)
  const all = withChecks(version, message(version, said))
  let best = 0
  let least = Infinity
  for (let mask = 0; mask < 8; mask++) {
    code.fill(all, mask)
    const { awkwardness } = code
    if (awkwardness < least) [best, least] = [mask, awkwardness]
  }
  code.fill(all, best)
  return code.black
}

/** For an SVG path: the black squares, a run at a time, with [margin] squares of white around. A code is only certain to be read with 4. */
export const qrPath = (rows, margin = 4) => rows.map((row, y) => {
  let path = ''
  for (let x = 0; x < row.length; x++) {
    const from = x
    while (row[x]) x++
    if (x > from) path += `M${from + margin} ${y + margin}h${x - from}v1h${from - x}z`
  }
  return path
}).join('')
