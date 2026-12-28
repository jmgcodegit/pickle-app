/**
 * Where feeds go on the timeline. Each part of a whole feed has a block of its own, and a block has to be tall enough to be read, so parts a few minutes apart would
 * cover each other. They go below one another instead, a little lower than their time. Side by side is for what really went on at once.
 * Exactly as in the Android app (domain/FeedLane.kt). Pure, like domain.js.
 *
 * @typedef {import('./format.js').Entry} Entry
 * @typedef {import('./sittings.js').Sitting} Sitting
 * @typedef {{ entry: Entry, top: number, bottom: number, column: number, columns: number, clippedStart: boolean, clippedEnd: boolean, lowered: number, tied: boolean }} Placed
 *   As in layoutLane. `lowered` is how much further down than its time says, and `tied` is inside the outline of a feed in parts.
 * @typedef {{ whole: Sitting, top: number, bottom: number, header: number, column: number, columns: number }} Tie What ties the parts of a feed together, with its total in the `header` above them.
 */
import { place, touches, visibleEnd } from './domain.js'

/**
 * Only what touches the window, except for `held`, which goes where the finger is. `header` is the room for the total of a feed in parts.
 * @param {Sitting[]} feeds @param {{ from: number, to: number }} window @param {number} now @param {number} minLength @param {number} header @param {string|null} [held]
 * @returns {{ placed: Placed[], ties: Tie[] }}
 */
export function layoutFeeds(feeds, window, now, minLength, header, held = null) {
  const blocks = feeds.flatMap((whole) => {
    const seen = whole.parts.filter((e) => e.id !== held && touches(e, window))
    if (!seen.length) return []
    const parts = stacked(seen, window, now, minLength)
    const above = whole.isInParts ? header : 0
    const block = { whole, parts, top: Math.min(...parts.map((it) => it.top)) - above, header: above }
    if (block.top < 0) lower(block, -block.top)
    return [block]
  })
  const done = []
  const placed = []
  const ties = []
  let beside = []
  let columns = []
  const close = () => {
    for (const [block, column] of beside) {
      placed.push(...block.parts.map((it) => ({ ...it, column: column * it.columns + it.column, columns: columns.length * it.columns, tied: block.header > 0 })))
      if (block.header > 0) ties.push({ whole: block.whole, top: block.top, bottom: bottomOf(block), header: block.header, column, columns: columns.length })
    }
    beside = []
    columns = []
  }
  for (const block of blocks) {
    // With its total above it, it could reach up beside one that is already done.
    if (done.length && block.top < done.at(-1).top) lower(block, done.at(-1).top - block.top)
    const over = Math.max(0, ...done.map(bottomOf)) - block.top
    // A little lower is easier to read than half as wide.
    if (over >= 1 && over <= minLength) lower(block, over)
    if (columns.length && Math.max(...columns) <= block.top) close()
    const free = columns.findIndex((it) => it <= block.top)
    const column = free >= 0 ? free : columns.length
    columns[column] = bottomOf(block)
    beside.push([block, column])
    done.push(block)
  }
  close()
  return { placed, ties }
}

const bottomOf = (block) => Math.max(...block.parts.map((it) => it.bottom))
const lowered = (it, by) => ({ ...it, top: it.top + by, bottom: it.bottom + by, lowered: it.lowered + by })
function lower(block, by) {
  block.top += by
  block.parts = block.parts.map((it) => lowered(it, by))
}

/** Below one another, or in columns if one began before the other was over. */
function stacked(entries, window, now, minLength) {
  const over = []
  const bottoms = []
  const parts = entries.map((part) => {
    const natural = { ...place(part, window, now, minLength), lowered: 0, tied: false }
    const free = over.findIndex((it) => it <= part.start)
    const column = free >= 0 ? free : over.length
    const block = free >= 0 ? lowered(natural, Math.max(bottoms[free] - natural.top, 0)) : natural
    over[column] = visibleEnd(part, now)
    bottoms[column] = block.bottom
    return { ...block, column }
  })
  return parts.map((it) => ({ ...it, columns: over.length }))
}
