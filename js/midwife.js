/**
 * "For the midwife": one page about the days since the last visit, to hold up, print or share as text. Pure, like domain.js.
 * Every number is one of js/stats.js or of summarise(): this only chooses and arranges them.
 *
 * @typedef {'SINCE'|'LAST_DAY'|'DAYS_3'|'DAYS_7'|'DAYS_14'} Period
 * @typedef {{ heading: string, born: string|null, period: string, latest: import('./latest.js').Latest[], big: { id: string, value: string, label: string, basis: string|null }[], isEmpty: boolean,
 *   parts: { title: string, lines: [string, string][] }[], days: Day[], notes: { id: string, heading: string, text: string }[], questions: { id: string, text: string, answer: string|null }[] }} Page
 * @typedef {{ date: string, name: string, age: string|null, feeds: string, ml: string, wet: string, dirty: string, colours: string, sleep: string, isEmpty: boolean, summary: import('./domain.js').Summary }} Day
 */
import { addDays, babyAndAge, clock, dateOf, dayAndTime, dayName, dayWindow, daysBetween, duration, earlyDay, label, longDayName, ml, noteHeading, summarise } from './domain.js'
import { SPANS, countsInWords, finerPoints, firstAverages, isLong as spanIsLong, moreAverages, records, spanText } from './stats.js'
import { asked, latest } from './latest.js'
import { noteWords } from './counting.js'
import { NOTE_KINDS, measuredInNotes } from './meaning.js'
import { KIND_NOT_SAID, drunk, milksInWords } from './targets.js'
import { againstBirth, allOf, weighingInWords, weights } from './weights.js'
import { markedOf, questionOf, questions, visitStart, wordsOf } from './marked.js'

/**
 * The numbers of a period, the same ones on the Summary and on this page: `daily` go with the totals, the rest are [label, value] in reading order,
 * without what didn't happen or what `first`, the averages, say already.
 * "A day" means something only once there has been more than one.
 * @param {ReturnType<typeof records>} log @param {import('./stats.js').Span|number} span @param {import('./domain.js').Summary} s @param {boolean} sleep
 */
export function numbersOf(log, span, s, sleep) {
  const a = log.averages(span)
  const isLong = a.days > 1 && (typeof span === 'number' || spanIsLong(span))
  const more = new Map(moreAverages(a, isLong ? 'DAYS_3' : 'LAST_DAY', sleep))
  const fine = new Map(finerPoints(s, sleep, a))
  const also = new Map(asked(log.longest(span), s))
  const take = (from, name, as = name) => (from.has(name) ? [as, from.get(name)] : null)
  const only = (lines) => /** @type {[string, string][]} */ (lines.filter(Boolean))
  return {
    averages: a, isLong, first: firstAverages(a),
    daily: { feed: more.get('Feeds a day'), wet: more.get('Wet nappies a day'), dirty: more.get('Dirty nappies a day') },
    feeds: only([
      take(also, 'Longest gap between feeds'), a.feedGaps.average !== null && ['Shortest gap between feeds', duration(a.feedGaps.shortest)], take(more, 'Left out between feeds', 'Left out of the average'),
      take(fine, 'Feeds', 'Breast and bottle'), (isLong && take(more, 'Left and right')) || take(fine, 'Breastfeeding'),
      take(more, 'By bottle a day'), take(more, 'Of each milk in a feed'), take(more, 'Feeds with an amount missing'), take(fine, 'Bottle', 'By bottle in all')]),
    nappies: only([
      take(also, 'Longest gap between poos'), take(also, 'Longest gap between wet nappies'), take(also, 'Colours seen'), a.wetGaps.average !== null && take(more, 'Between wet nappies'), take(more, 'Left out between wet nappies')]),
    sleep: only(sleep ? [take(more, 'Sleep a day'), take(more, 'One sleep'), take(fine, 'Longest sleep')] : []),
  }
}

/** What there is to choose from, the one to begin with first. @returns {{ id: Period, label: string }[]} */
export function periodsFor(start) {
  const spans = ['LAST_DAY', 'DAYS_3', 'DAYS_7', 'DAYS_14'].map((id) => ({ id, label: SPANS.find((it) => it.id === id).label }))
  return start ? [{ id: 'SINCE', label: start.visit ? 'Since the last visit' : 'Since birth' }, ...spans] : spans
}
export const firstPeriod = (start) => (start ? 'SINCE' : 'DAYS_14')

export const CAUTION = 'From our own log. Some things may not have been logged.'
export const WHOLE_DAYS = 'Midnight to midnight.'

/** @param {import('./format.js').Entry[]} entries @param {{ now: number, baby: import('./format.js').Baby, sleep: boolean, period?: Period|null, start?: ReturnType<typeof visitStart> }} about @returns {Page} */
export function midwifePage(entries, { now, baby, sleep, period = null, start = visitStart(entries, baby, now) }) {
  const chosen = period === null || (period === 'SINCE' && !start) ? firstPeriod(start) : period
  const span = chosen === 'SINCE' ? start.at : chosen
  const log = records(entries, now)
  const { from, moments } = log.stretch(span)
  const s = summarise(entries, moments, now)
  const numbers = numbersOf(log, span, s, sleep)
  const { averages: a, isLong, daily } = numbers
  const today = dateOf(now)
  const known = weights(entries, baby.born, now)
  const big = (id, total, name) => (isLong ? { id, value: daily[id], label: `${name} a day`, basis: `${total} in all` } : { id, value: String(total), label: name, basis: null })

  return {
    heading: babyAndAge(baby, today), born: baby.born && baby.born <= today ? `Born ${longDayName(baby.born)}` : null,
    period: chosen === 'SINCE' ? sinceText(start, a.since, now) : spanText(chosen, now, baby, a.since),
    isEmpty: s.feeds + s.breastParts + s.bottleParts + s.nappies + (sleep ? s.sleeps : 0) === 0,
    big: [big('feed', s.feeds, isLong || s.feeds !== 1 ? 'Feeds' : 'Feed'), big('wet', s.wet, 'Wet'), big('dirty', s.dirty, isLong || s.dirty !== 1 ? 'Poos' : 'Poo')],
    latest: latest(entries, now),
    parts: [
      { title: 'Feeds', lines: [...numbers.first.map((it) => /** @type {[string, string]} */ ([{ gap: 'Between feeds', breast: 'Breastfeeding in a feed', bottle: 'Bottle in a feed' }[it.id], it.value === '–' ? it.basis : `${it.value}, ${it.basis}`])), ...numbers.feeds] },
      // Whatever time the page is about: this is what the usual range is for.
      { title: 'Milk in the last 24 hours', lines: milkLines(drunk(entries, { born: baby.born, span: 'LAST_DAY', now, weights: known, log })) },
      { title: 'Nappies', lines: numbers.nappies },
      { title: 'Sleep', lines: numbers.sleep },
      { title: 'Weights', lines: weightLines(known) },
      { title: 'Written in notes', lines: measuredInNotes(entries, { from: moments.from, to: now + 1 }).filter(({ entry, meaning }) => meaning.kind !== 'WEIGHT' || !allOf(known).some((it) => it.entry.id === entry.id)).map(({ entry, meaning }) => [`${NOTE_KINDS[meaning.kind]}, ${noteHeading(entry)}`, meaning.heading]) },
    ].filter((it) => it.lines.length),
    days: daysOf(entries, dateOf(Math.max(from, log.first ?? now)), today, now, baby, sleep),
    // Questions have a place of their own.
    notes: s.notes.filter((e) => !questionOf(e)).map((e) => { const it = markedOf(e); return { id: e.id, heading: noteHeading(e), text: it ? `Visit: ${wordsOf(it)}` : noteWords(e).trim() } }),
    questions: questions(entries).filter((e) => !questionOf(e).answered).map((e) => ({ id: e.id, text: questionOf(e).text, answer: questionOf(e).answer })),
  }
}

/** @param {import('./targets.js').Drunk|null} it @returns {[string, string][]} */
function milkLines(it) {
  if (!it) return []
  const { shownMl, byMilk, noPlace, target } = it
  const kinds = byMilk.length === 0 ? '' : byMilk.length === 1 ? `, ${(byMilk[0].milk ? label(byMilk[0].milk) : KIND_NOT_SAID).toLowerCase()}` : ` (${milksInWords(it)})`
  const isMeant = target && noPlace !== 'WATCHED' && noPlace !== 'SMALL'
  return /** @type {[string, string][]} */ ([
    ['By bottle', `${shownMl} ml${kinds}`], noPlace === 'BREAST' && ['At the breast', 'Also fed, not measured'],
    isMeant && ['Usual range by bottle alone', `${target.band.low} to ${target.band.high} ml, middle ${target.band.middle} ml, ${target.words}`],
  ].filter(Boolean))
}

/** @param {import('./weights.js').Weights} known @returns {[string, string][]} */
const weightLines = (known) => allOf(known).map((it) => {
  const against = known.birth && againstBirth(known.birth, it)
  return it.atBirth ? ['At birth', weighingInWords(it)] : [dayName(it.day), weighingInWords(it) + (against ? `, ${against.charAt(0).toLowerCase()}${against.slice(1)}` : '')]
})

function sinceText({ at, visit }, since, now) {
  const until = `to ${clock(now)} ${dayName(dateOf(now))}`
  return visit ? `Since the last visit (${visit.who}, ${dayAndTime(at)}), ${until}` : [`Since birth`, since !== null && `the log begins ${dayAndTime(since)}`, until].filter(Boolean).join(', ')
}

/** Oldest first, as a story is read. Whole days, none from before the log began. */
function daysOf(entries, oldest, today, now, baby, sleep) {
  return Array.from({ length: daysBetween(oldest, today) + 1 }, (_, i) => {
    const date = addDays(oldest, i)
    const s = summarise(entries, dayWindow(date), now)
    const isEmpty = s.feeds + s.breastParts + s.bottleParts + s.nappies + s.notes.length + (sleep ? s.sleeps : 0) === 0
    const say = (it) => (isEmpty ? '–' : String(it))
    return {
      date, name: date === today ? 'Today, so far' : dayName(date), age: earlyDay(baby, date)?.toLowerCase() ?? null, isEmpty, summary: s, feeds: say(s.feeds),
      ml: say(s.bottleParts > 0 && s.bottleMl === 0 ? '–' : ml(s.bottleMl).replace(' ml', '')), wet: say(s.wet), dirty: say(s.dirty),
      colours: s.stools.map((it) => label(it).toLowerCase()).join(', '), sleep: say(duration(s.sleepMillis)),
    }
  })
}

/** All of it as text, for a message. @param {Page} page @param {boolean} sleep */
export function midwifeText(page, sleep) {
  const lines = [page.heading, page.born, page.period, CAUTION].filter(Boolean)
  lines.push('', ...page.latest.map((it) => `${it.label}: ${[it.time, it.detail].filter(Boolean).join(' · ')}`))
  if (page.isEmpty) lines.push('', 'Nothing logged in this time.')
  else {
    lines.push('', ...page.big.map((it) => `${it.label}: ${it.value}${it.basis ? ` (${it.basis})` : ''}`))
    for (const { title, lines: all } of page.parts) lines.push('', title, ...all.map(([name, value]) => `${name}: ${value}`))
    lines.push('', 'Day by day', ...page.days.map((it) => `${it.name}${it.age ? ` (${it.age})` : ''}: ${it.isEmpty ? 'nothing logged' : countsInWords(it.summary, sleep)}${it.colours ? ` (${it.colours})` : ''}`), WHOLE_DAYS)
  }
  if (page.notes.length) lines.push('', 'Notes', ...page.notes.map((it) => `${it.heading}: ${it.text}`))
  if (page.questions.length) lines.push('', 'Questions to ask', ...page.questions.map((it) => `- ${it.text}${it.answer ? `\n  Answer: ${it.answer}` : ''}`))
  // An unbreakable space makes a text message cost more and is awkward to search for.
  return lines.join('\n').replaceAll('\u00A0', ' ')
}
