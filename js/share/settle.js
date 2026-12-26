// Two parents can each start a timer before their phones have heard from each other. This leaves one of each kind, by the same rules as
// the Android app (Tracker.settle): everything, the stamps included, follows from the rows alone, so both phones come to the same rows by
// themselves, and anything a parent does afterwards is newer.

const MINUTE = 60_000
const FORGOTTEN_FEED = 120 * MINUTE
const ASSUMED_FEED = 30 * MINUTE
const MISTAKE = 15_000

export const isRunning = (e) => (e.kind === 'BREAST' || e.kind === 'SLEEP') && e.end === null

/** The entries and deletions that settle [running]: { saves, gone }. */
export function settle(running) {
  const saves = []
  const gone = []
  for (const kind of ['BREAST', 'SLEEP']) {
    const timers = running.filter((e) => e.kind === kind && isRunning(e))
    if (timers.length < 2) continue
    const stamp = Math.max(...timers.map((e) => e.updatedAt)) + 1
    timers.sort((a, b) => a.start - b.start || (a.id < b.id ? -1 : 1))
    let kept = timers[0]
    for (const later of timers.slice(1)) {
      const last = kept.segments.at(-1)
      if (later.start - (last ? (last.end ?? last.start) : kept.start) >= FORGOTTEN_FEED) {
        const closed = kind === 'BREAST' ? closeForgotten(kept, later.start) : withEnd(kept, later.start, later.start)
        saves.push({ ...closed, updatedAt: stamp })
        kept = later
      } else {
        kept = { ...joined(kept, later), updatedAt: stamp }
        gone.push({ id: later.id, at: stamp })
      }
    }
    if (!timers.includes(kept)) saves.push(kept)
  }
  return { saves, gone }
}

function closeForgotten(feed, before) {
  const last = feed.segments.at(-1)
  const end = last.end ?? Math.min(last.start + ASSUMED_FEED, Math.max(before, last.start + MINUTE))
  return withEnd(feed, end, Math.max(end, before))
}

function withEnd(entry, newEnd, now) {
  const end = Math.max(Math.min(newEnd, now), entry.start + MINUTE)
  if (!entry.segments.length) return { ...entry, end }
  let kept = entry.segments.filter((s) => s.start < end)
  if (!kept.length) kept = entry.segments.slice(0, 1)
  const last = kept.at(-1)
  const until = last.end === null || last.end === entry.end ? end : Math.min(last.end, end)
  return { ...entry, end, segments: [...kept.slice(0, -1), { ...last, end: until }] }
}

function joined(first, later) {
  const segments = replay(first.segments, later.segments)
  return {
    ...first,
    segments: segments.length ? segments : first.segments,
    note: bothTexts(first.note, later.note),
    transcript: bothTexts(first.transcript, later.transcript),
  }
}

/** Every start, switch and pause of both feeds in the order they happened, so no minute counts twice. */
function replay(first, later) {
  // At the same moment the later feed's taps go first, so the earlier feed has the last word.
  const taps = [...later, ...first]
    .filter((s) => s.end !== s.start)
    .flatMap((s) => [{ at: s.start, side: s.side }, ...(s.end === null ? [] : [{ at: s.end, side: null }])])
    .sort((a, b) => a.at - b.at)
  const result = []
  for (const tap of taps) {
    const last = result.at(-1)
    const open = last && last.end === null ? last : null
    if ((open?.side ?? null) === tap.side) continue
    if (open) {
      result.pop()
      if (tap.at > open.start) result.push({ ...open, end: tap.at })
    }
    if (tap.side === null) continue
    const before = result.at(-1)
    if (before && before.end === tap.at && before.side === tap.side) result[result.length - 1] = { ...before, end: null }
    else result.push({ side: tap.side, start: tap.at, end: null })
  }
  // Both tapped Start at once, but different sides: the second tap corrects the first.
  const [a, b] = result
  return a && b && a.end === b.start && b.start - a.start < MISTAKE ? [{ ...b, start: a.start }, ...result.slice(2)] : result
}

function bothTexts(a, b) {
  if (!a?.trim()) return b
  return !b?.trim() || a.includes(b) ? a : `${a}\n${b}`
}
