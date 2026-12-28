/**
 * Where the rule of sittings.js guessed wrong: a marker word at the very end of a feed's own note, so that it syncs and is backed up. Older versions show it as text.
 * Exactly as in the Android app (domain/Sittings.kt). By itself, because js/format.js needs it too.
 *
 * @typedef {import('./format.js').Entry} Entry
 * @typedef {'separate'|'joined'} Counting
 */
const MARKERS = /** @type {Record<Counting, string>} */ ({ separate: '[separate]', joined: '[joined]' })
const isFed = (e) => e.kind === 'BREAST' || e.kind === 'BOTTLE'

/** The words and the marker. If there is more than one, the last counts, and none of them is a word. */
function markedNote(note) {
  let words = note
  let how = null
  for (;;) {
    const said = words.replace(/[ \t\r\n\u00A0]+$/, '')
    const found = Object.keys(MARKERS).find((it) => said.slice(-MARKERS[it].length).toLowerCase() === MARKERS[it])
    if (!found) break
    const before = said.slice(0, -MARKERS[found].length)
    if (before && !/[ \t\r\n\u00A0]$/.test(before)) break
    how ??= found
    words = before.replace(/ $/, '')
  }
  return [how && !words.trim() ? null : words, how]
}

/** @param {Entry} e @returns {Counting|null} */
export const countingOf = (e) => (isFed(e) && e.note != null ? markedNote(e.note)[1] : null)
/** The note as it was written, without the marker. For showing and editing; `note` itself is what is stored. @param {Entry} e @returns {string|null} */
export const noteWords = (e) => (isFed(e) && e.note != null ? markedNote(e.note)[0] : e.note)

const withMarker = (words, how) => (how === null ? words : words?.trim() ? `${words} ${MARKERS[how]}` : MARKERS[how])
/** The same words with another marker, or with none. @param {Entry} e @param {Counting|null} how @returns {Entry} */
export const counted = (e, how) => ({ ...e, note: withMarker(noteWords(e), how) })
/** These words in place of the ones there are. The marker stays. @param {Entry} e @param {string|null} words @returns {Entry} */
export const withWords = (e, words) => ({ ...e, note: isFed(e) ? withMarker(words, countingOf(e)) : words })
