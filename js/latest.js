/**
 * What a midwife asks first: when was the last one, and what was the longest gap. Exactly as in the Android app (domain/Latest.kt), whose own examples are in
 * test/latest-cases.json. Pure, like domain.js.
 *
 * @typedef {import('./format.js').Entry} Entry
 * @typedef {{ id: 'feed'|'wet'|'dirty', label: string, entry: Entry|null, time: string, detail: string|null, isRunning: boolean }} Latest time: "26h 05m ago · Sat 11:40 am", detail: its colour, sides or
 *   amount. Of a feed in parts, `entry` is the first, from which the time counts.
 */
import { HOUR, capital, duration, isAhead, label } from './format.js'
import { agoAndWhen } from './ago.js'
import { lastWhole } from './domain.js'
import { fed, partsInWords } from './sittings.js'

const lower = (name) => label(name).toLowerCase()

/** The last feed, wet nappy and poo, however long ago. A mixed nappy is both of the last. @param {Entry[]} entries @param {number} now @returns {Latest[]} */
export function latest(entries, now) {
  const past = entries.filter((e) => !isAhead(e, now))
  const at = (id, name, e, detail, running = false) => {
    if (!e) return { id, label: name, entry: null, time: 'None logged yet', detail: null, isRunning: false }
    const time = agoAndWhen(e.start, now)
    return { id, label: name, entry: e, time: running ? `Now · since ${time.slice(time.indexOf(' · ') + 3)}` : time, detail, isRunning: running }
  }
  const last = (which) => past.reduce((best, it) => (which(it) && (!best || it.start > best.start || (it.start === best.start && it.id > best.id)) ? it : best), null)
  const feed = lastWhole(past, now)
  const poo = last((e) => e.dirty)
  return [
    at('feed', 'Last feed', feed?.first, feed && partsInWords(feed.parts, (e) => fed(e, now)), feed?.isRunning),
    at('wet', 'Last wet nappy', last((e) => e.wet), null),
    at('dirty', 'Last poo', poo, poo?.stool ? lower(poo.stool) : null),
  ]
}

/** The averages leave such a long one out. Here it is the very thing that is asked about, so it is said, and so is the doubt. */
const asGap = ({ length, soFar }) => duration(length) + (soFar ? ' so far' : '') + (length > 12 * HOUR ? '. One may not have been logged' : '')

/** What else a midwife asks about a period, as [label, value]. Leaves out what there is nothing to say about.
 * @param {ReturnType<ReturnType<typeof import('./stats.js').records>['longest']>} longest from records() @param {import('./domain.js').Summary} summary @returns {[string, string][]} */
export const asked = (longest, summary) => /** @type {[string, string][]} */ ([
  summary.stools.length > 0 && ['Colours seen', capital(summary.stools.map(lower).join(', '))],
  longest.feeds !== null && ['Longest gap between feeds', asGap(longest.feeds)],
  longest.wet !== null && ['Longest gap between wet nappies', asGap(longest.wet)],
  longest.poos !== null && ['Longest gap between poos', asGap(longest.poos)],
].filter(Boolean))
