/**
 * The sentence box: "About 45 minutes ago she breastfed for about 10 minutes". Understood by the Android app's own parser (parser/parser.js is made
 * from its sources), so the answers are the same. Nothing is saved here: show what was understood, then save `change`.
 *
 * @typedef {import('./domain.js').Entry} Entry
 * @typedef {import('./domain.js').Change} Change
 * @typedef {{ side: import('./domain.js').Side|null, start: number, note: Entry }} UnfinishedFeed
 *
 * @typedef {{
 *   kind: 'change'|'length'|'answer'|'undo'|'problem',
 *   change: Change|null,        for 'change': save it like the change of a tap, and show it with its undo. It may have nothing to save, only a message
 *                               ("No feed was running", with a `draft`). For 'length' and an unclear 'problem': a note that keeps the words
 *   entries: Entry[],           change.save, or none
 *   message: string|null,       "Feed saved, 10m on the left", "How long was the feed at 2:14 am?", "Last feed 2:14 am, 45m ago (left)"
 *   length: UnfinishedFeed|null,  for 'length': offer likelyLengths(length.start, now), then save answerLength(...)
 *   problem: string|null,       for 'problem': what to say
 * }} Understood   With 'undo', do what the Undo button would do to the latest change.
 */
import { MINUTE, answer, clock, isPaused, lastSide, perform, running } from './domain.js'
import { parse } from './parser/parser.js'

/**
 * @param {string} text  as typed or dictated
 * @param {number} now
 * @param {{ babyName?: string, entries?: Entry[], me?: string|null }} [options]  entries: the log, to know what "stopped" and "the other side" are about
 * @returns {Understood}
 */
export function understand(text, now, { babyName = '', entries = [], me = null } = {}) {
  const { feed, sleep } = running(entries)
  const said = parse(text, now, feed != null, feed != null && isPaused(feed), feed && lastSide(feed), sleep != null, babyName)
  const about = { me, transcript: said.transcript }
  const result = (kind, change, more = {}) => ({ kind, change, entries: change?.save ?? [], message: change?.message ?? null, length: null, problem: null, ...more })
  const note = (words) => perform(entries, [{ type: 'logNote', text: words }], now, about)
  switch (said.kind) {
    case 'act': return result('change', perform(entries, said.actions, now, about))
    case 'length': {
      const kept = note(text.trim().replace(/^./u, (first) => first.toUpperCase()))
      return result('length', kept, { message: `How long was the feed at ${clock(said.start)}?`, length: { side: said.side, start: said.start, note: kept.created[0] } })
    }
    case 'ask': return result('answer', null, { message: answer(said.question, entries, now) })
    case 'undo': return result('undo', null)
    case 'note':
      return said.explicit ? result('change', note(said.text)) : result('problem', note(said.text), { problem: 'Not sure what that means. It can be kept as a note' })
    default: return result('problem', null, { problem: 'Didn’t catch that' })
  }
}

/**
 * The feed that a 'length' was about, now that its length is known. If its note was saved meanwhile, that goes.
 * @param {UnfinishedFeed} feed @param {number} minutes @param {number} now @param {{ entries?: Entry[], me?: string|null }} [options]
 * @returns {Change|null} null if the note has been changed since: then that stays instead
 */
export function answerLength(feed, minutes, now, { entries = [], me = null } = {}) {
  const action = { type: 'logFeed', side: feed.side, start: feed.start, end: feed.start + minutes * MINUTE }
  const saved = entries.some((e) => e.id === feed.note.id)
  return perform(entries, [action], now, { me, transcript: feed.note.transcript, replacing: saved ? feed.note : null })
}
