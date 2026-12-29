/** What the midwife asks about, to read out, share or copy; and how it goes on average, over a day or a month. */
import { h } from './dom.js';
import { elephant, icon } from './pictures.js';
import { badge, bigDuration, foldRow, pictureOf, pill } from './bits.js';
import { app, go, isShown, refresh, tell } from './shell.js';
import { room } from './size.js';
import { ribbon } from './ribbon.js';
import { guideRows, openGuide } from './guide.js';
import { typicalRow } from './typical.js';
import { openEditor } from './editor.js';
import { openAsk } from './ask.js';
import { TASKS, openTasks } from './tasks.js';
import { openHandover } from './handover.js';
import { openMidwife } from './midwife.js';
import { askedRow, openQuestions } from './questions.js';
import { nameOfNote, noteText, pictureOfMarked } from './marked.js';
import { latest } from '../latest.js';
import { numbersOf } from '../midwife.js';
import { barChart, guideKey, sign } from './charts.js';
import { milkCard } from './milk.js';
import { pumpingCard, pumpingOf } from './pumpcard.js';
import { weightCard } from './weight.js';
import { drunk } from '../targets.js';
import { TOO_FEW_DAYS, trends } from '../trends.js';
import { weightWords, weights } from '../weights.js';
import { expectOpen, seen, setExpectOpen, tracksPumping, tracksSleep } from './prefs.js';
import {
  HOUR, MINUTE, aheadOf, babyAndAge, dateOf, dayWindow, dayAndTime, dayName, dayOfLife, duration, guideFor, guideWords, lastDayWindow, lastWeek, ml, narrowDuration, noteHeading, summarise, title, briefDayName,
} from '../domain.js';
import { SPANS, barName, countsInWords, isLong, longBarName, number as perDay, records, shareText, spanText } from '../stats.js';

let span = 'LAST_DAY';
/** The day whose numbers stand beside the bars, by its date, so that it stays the same one when the period changes. Null is the last. */
let picked = null;

export const summary = { class: 'padded', name: 'Summary', view, entered: () => { picked = null; } };

let kept = null;

/** Everything that has to be counted. A running timer redraws the screen every second, but none of this changes within a minute. */
function counted(entries, now) {
  const about = [entries, span, tracksSleep(), tracksPumping(), app.log.baby.born, Math.floor(now / MINUTE)];
  if (kept && kept.about.every((it, i) => it === about[i])) return kept;
  const sleep = tracksSleep();
  const log = records(entries, now);
  const { moments } = log.stretch(span);
  const averages = log.averages(span);
  const sums = summarise(entries, moments, now);
  const { born } = app.log.baby;
  const known = weights(entries, born, now);
  const bars = log.bars(span);
  return (kept = {
    about, now, sleep, averages, sums, moments,
    isEmpty: sums.feeds + sums.breastParts + sums.bottleParts + sums.nappies + sums.notes.length + (sleep ? sums.sleeps : 0) === 0,
    numbers: numbersOf(log, span, sums, sleep),
    latest: latest(entries, now),
    asking: openQuestions().length,
    bars, weights: known, weightWords: weightWords(known, born, dateOf(now)),
    drunk: drunk(entries, { born, span, now, weights: known, log }), trends: trends(entries, log, bars, { born, weights: known, span, now }),
    lastDay: summarise(entries, lastDayWindow(now), now),
    week: lastWeek(entries, now, app.log.baby),
    pumping: tracksPumping() ? pumpingOf(entries, now) : null,
  });
}

function view() {
  const { entries, baby } = app.log;
  const all = counted(entries, Date.now());
  const { now, sums, averages, moments, sleep, numbers } = all;
  const { daily } = numbers;
  const today = dateOf(now);
  const ahead = aheadOf(entries, now);
  const heading = h('h1', { class: 'large-title' }, babyAndAge(baby, today));
  const latest = latestCard(all.latest, now);
  const period = h('div', { class: 'stack', key: 'period' }, periods(), h('p', { class: 'muted small' }, spanText(span, now, baby, averages.since)));
  const counts = [
    ahead.length > 0 && h('div', { class: 'card', key: 'ahead' }, h('p', null, 'Not counted yet, because the time is still to come. A phone’s clock may have been wrong.'),
      ahead.map((it) => h('button', { class: 'entry', onclick: () => openEditor(it) }, badge(it), h('span', { class: 'what' }, h('b', null, title(it)), dayAndTime(it.start))))),
    all.isEmpty ? h('div', { class: 'empty', key: 'empty' }, elephant('asleep', 'tiny'), h('p', null, 'Nothing logged in this time.')) : [
      h('div', { class: 'card', key: 'sums' },
        h('div', { class: 'numbers three' }, number(sums.feeds, 'baby', 'feed', sums.feeds === 1 ? 'Feed' : 'Feeds', daily.feed), number(sums.wet, 'droplet', 'wet', 'Wet', daily.wet), number(sums.dirty, 'dirty', 'dirty', 'Dirty', daily.dirty),
          sleep && h('div', { class: 'whole' }, number(bigDuration(duration(sums.sleepMillis)), 'moon', 'sleep', 'Sleep'))),
        !isLong(span) && !isShown('timeline') && ribbon(seen(entries), moments.from, span === 'TODAY' ? dayWindow(today).to : moments.to, now, () => go('timeline'))),
      all.drunk && milkCard(all.drunk, dayOfLife(baby, today)),
      averageCard(numbers),
    ],
  ];
  const bars = !all.isEmpty && charts(all);
  const rest = [
    !all.isEmpty && notes(sums),
    all.pumping && pumpingCard(all.pumping, now),
    all.weightWords && weightCard(all.weights, all.weightWords),
    h('div', { class: 'stack', key: 'visit' }, pill('For the midwife', openMidwife, { icon: 'stethoscope', main: true }), askedRow(all.asking)),
    !all.isEmpty && h('div', { class: 'row sending', key: 'send' }, navigator.share && pill('Share as text', share), pill('Copy', copy), pill('Ask an AI', openAsk)),
    usual(now, today, all),
    week(all),
  ];
  // Beside the timeline it is as narrow as on a phone.
  const columns = isShown('timeline') ? null : { two: ['counts', 'rest', 'bars'], three: ['counts', 'bars', 'rest'] }[room()];
  if (!columns) return [heading, latest, period, counts, bars, rest].flat(2);
  const inside = { counts: [latest, counts], bars, rest };
  return [heading, period, h('div', { class: 'deck', key: 'deck' }, columns.map((it) => inside[it] && h('div', { class: `pile of-${it}`, key: it }, inside[it])))];
}

const LATEST = { feed: ['baby', 'feed'], wet: ['droplet', 'wet'], dirty: ['dirty', 'dirty'] };

/** When was the last one? Whatever period is chosen below. */
const latestCard = (rows, now) => h('section', { class: 'card latest', key: 'latest', 'aria-label': 'Latest' },
  h('dl', null, rows.map(({ id, label, entry, time, detail }) => {
    const [ago, when] = time.split(' · ');
    return h('div', { key: id }, h('dt', null, icon(...(id === 'feed' && entry ? pictureOf(entry) : LATEST[id])), label), h('dd', null, h('b', { class: when ? null : 'muted' }, ago), when && h('span', { class: 'muted small line' }, [when, detail].filter(Boolean).join(' · '))));
  })),
  rows.some(({ entry, isRunning }) => entry && !isRunning && now - entry.start > 12 * HOUR) && h('p', { class: 'muted small' }, 'Something since then may not have been logged.'),
  h('div', { class: 'row either' }, pill('Hand over', () => openHandover(), { icon: 'clipboard-list', quiet: true }), pill(TASKS, () => openTasks(), { icon: 'circle-check', quiet: true })));

/** Two rows of four, so that every one is in sight and big enough for a thumb. */
function periods() {
  const choice = ({ id, label }) => h('button', { class: 'choice', role: 'radio', 'aria-checked': String(id === span), onclick: () => { span = id; refresh(); } }, label);
  return h('div', { class: 'periods', role: 'radiogroup', 'aria-label': 'Period', key: 'periods' }, h('div', { class: 'row' }, SPANS.slice(0, 4).map(choice)), h('div', { class: 'row' }, SPANS.slice(4).map(choice)));
}

const PICTURES = { gap: ['clock', 'feed'], breast: ['baby', 'feed'], bottle: ['milk', 'bottle'], size: ['milk', 'bottle'], feeds: ['baby', 'feed'], wet: ['droplet', 'wet'], dirty: ['dirty', 'dirty'], sleep: ['moon', 'sleep'] };

function averageCard({ first, feeds, nappies, sleep }) {
  const more = [...nappies, ...feeds, ...sleep];
  return h('div', { class: 'card averages', key: 'averages' }, h('h2', { class: 'title' }, 'Averages and gaps'),
    h('div', { class: 'first' }, first.map((it) => h('div', { class: `average${it.value === '–' ? ' short' : ''}`, key: it.id },
      h('b', null, bigDuration(it.value)), h('span', { class: 'label' }, sign(...PICTURES[it.id]), it.label), h('span', { class: 'muted small' }, it.basis)))),
    more.length > 0 && h('dl', { class: 'more' }, more.map(([name, value]) => h('div', { key: name }, h('dt', null, name), h('dd', null, value)))),
    h('p', { class: 'muted small' }, 'This is only what was logged. Something may be missing.'));
}

/** What a chart is called in js/trends.js. */
const TRENDS = { feeds: 'FEEDS', gap: 'GAP', bottle: 'ML', size: 'SIZE', wet: 'WET', dirty: 'POOS' };

function charts({ bars: days, sleep, trends: all }) {
  if (days.length < 2) return null;
  const weekly = days.at(-1).from !== days.at(-1).to;
  const kinds = [
    ['feeds', 'Feeds', (it) => it.feeds, perDay], ['gap', 'Time between feeds', (it) => it.feedGap, duration], days.some((it) => it.ml > 0) && ['bottle', 'By bottle', (it) => it.ml, ml],
    days.some((it) => it.feedMl !== null) && ['size', 'Size of a feed by bottle', (it) => it.feedMl, ml],
    ['wet', 'Wet nappies', (it) => it.wet, perDay], ['dirty', 'Dirty nappies', (it) => it.dirty, perDay], sleep && ['sleep', 'Sleep', (it) => it.sleepMillis, duration],
  ].filter(Boolean);
  const last = days.length - 1;
  const found = days.findIndex((it) => it.to === picked);
  const at = found < 0 ? last : found;
  const every = Math.ceil(days.length / (weekly ? 3 : 5));
  const tick = (it, i) => (days.length <= 8 ? (weekly ? barName(it).split(' – ')[0] : dayName(it.to).slice(0, 3))
    : (last - i) % every === 0 && (weekly ? barName(it).split(' – ')[0] : i === last ? 'Today' : String(Number(it.to.slice(8)))));
  return h('div', { class: 'card charts', key: 'charts' },
    h('div', null, h('h2', { class: 'title' }, weekly ? 'Week by week' : 'Day by day'), h('p', { class: 'muted small' }, weekly
      ? 'Each bar is 7 days, and says how it was for one of them on average. The last isn’t over yet. Tap a bar to read it.' : 'Midnight to midnight. Today isn’t over yet, so only full days are compared. Tap a bar to read it.'),
      all?.isTooFew && h('p', { class: 'muted small' }, `${TOO_FEW_DAYS}.`)),
    kinds.map(([id, name, of, inWords]) => {
      const values = days.map((it) => (it.logged || (sleep && it.sleepMillis > 0) ? of(it) : null));
      const words = values.map((value, i) => (value !== null ? inWords(value) : days[i].logged ? 'not enough yet' : 'nothing logged'));
      const [picture, tint] = PICTURES[id];
      const guide = all?.guides[TRENDS[id]];
      const told = !all?.isTooFew && all?.words[TRENDS[id]];
      // Of the day that is picked, as it changes in the first week.
      const guided = guide && (guide.words[at] ?? guide.words.findLast(Boolean));
      return barChart({
        id, title: name, picture, tint, picked: at, about: `${name}, ${weekly ? 'week by week' : 'day by day'}`,
        bars: days.map((it, i) => ({ key: it.to, value: values[i], words: words[i], tick: tick(it, i), isOpen: i === last, level: guide?.levels[i] ?? null, said: `${i === last && !weekly ? 'Today so far' : longBarName(it)}: ${words[i]}` })),
        reading: [at === last && !weekly ? 'Today so far' : barName(days[at]), words[at]],
        below: [told && h('p', { class: 'small trend', key: 'trend' }, told), guided && guideKey(guided, guide.isBand)],
        onPick: (i) => { picked = i === last ? null : days[i].to; refresh(); },
      });
    }));
}

const number = (value, picture, tint, words, daily = null) => h('p', null, h('b', null, value), h('span', null, icon(picture, tint), words), daily && h('span', { class: 'daily small' }, `${daily} a day`));
function text() {
  const { entries, baby } = app.log;
  const { now, averages, sums, sleep } = counted(entries, Date.now());
  return shareText({ heading: babyAndAge(baby, dateOf(now)), period: spanText(span, now, baby, averages.since), span, sums, averages, sleep });
}

async function copy() {
  try {
    await navigator.clipboard.writeText(text());
    tell('Summary copied');
  } catch {
    tell('That couldn’t be copied. Try Share instead.', { trouble: true });
  }
}

const share = () => navigator.share({ text: text() }).catch((error) => error.name === 'AbortError' || tell('Sharing didn’t open. Try Copy instead.', { trouble: true }));

/** What is usual at this age, then what was logged. Kept apart on purpose: a count next to each norm reads as a mark out of ten. */
/** One row that opens to what is usual at her age. Folded or not, "When to get help" is one tap away and in the same place. */
function usual(now, today, { lastDay, sleep }) {
  const { baby } = app.log;
  const guide = guideFor(baby, today);
  const open = expectOpen();
  const about = guide ? guide.age : !baby.born ? 'Add the birth date to see what’s usual at that age.' : baby.born > today ? 'The birth date is still to come. If it’s right, this fills in on the day.' : 'This guide covers the first year.';
  return h('section', { class: 'fold usual', key: 'usual' },
    foldRow(open, () => { setExpectOpen(!open); refresh(); }, h('span', null, h('span', { class: 'title line' }, 'What to expect'), h('span', { class: 'muted small' }, about))),
    h('div', null,
      h('div', { class: 'stack' }, (!baby.born || baby.born > today) && pill(baby.born ? 'Change birth date' : 'Add birth date', () => go('settings', 'baby')), pill('When to get help', () => openGuide(true))),
      open && guide && [h('p', { class: 'muted small' }, guideWords.everyBaby), guideRows(guide, dayOfLife(baby, today), false),
        h('p', { class: 'muted small' }, `${lastDay.isEmpty || !(sleep || lastDay.feeds + lastDay.breastParts + lastDay.bottleParts + lastDay.nappies) ? 'Nothing logged in the last 24 hours.' : `Logged in the last 24 hours: ${countsInWords(lastDay, sleep)}.`} The app only knows what was logged, so that may not be everything.`)],
      open && h('div', { class: 'stack' }, typicalRow(), pill(guide ? 'More detail and other ages' : 'See every age', () => openGuide()))));
}

const notes = (sums) => sums.notes.length > 0 && h('div', { class: 'card', key: 'notes' }, h('h2', { class: 'title' }, 'Notes'), h('dl', { class: 'facts' }, sums.notes.map((it) => h('div', { key: it.id },
  h('dt', null, pictureOfMarked(it) && [icon(...pictureOfMarked(it), 'small'), ` ${nameOfNote(it)}, `], noteHeading(it)), h('dd', { class: 'written' }, noteText(it))))));

function week({ week: days, sleep }) {
  if (days.length < 2) return null;
  const bottles = days.some((it) => it.summary.bottleMl > 0);
  const columns = [['Feeds', 'baby', 'feed', (it) => it.feeds], bottles && ['Bottle, ml', 'milk', 'bottle', (it) => (it.bottleParts > 0 && it.bottleMl === 0 ? '–' : ml(it.bottleMl).replace(' ml', ''))],
    ['Wet', 'droplet', 'wet', (it) => it.wet], ['Dirty', 'dirty', 'dirty', (it) => it.dirty], sleep && ['Sleep', 'moon', 'sleep', (it) => narrowDuration(it.sleepMillis)]].filter(Boolean);
  const isEmpty = (it) => (sleep ? it.isEmpty : it.feeds + it.breastParts + it.bottleParts + it.nappies + it.notes.length === 0);
  return h('div', { class: 'card', key: 'week' }, h('h2', { class: 'title' }, 'Last 7 days'),
    h('div', { class: 'table counts', role: 'table', 'aria-label': 'Last 7 days' },
      h('div', { role: 'row' }, h('span', { role: 'columnheader' }, h('span', { class: 'said' }, 'Day')), columns.map(([words, picture, tint]) => h('span', { role: 'columnheader', key: words }, icon(picture, tint, 'small'), h('span', { class: 'said' }, words)))),
      days.map(({ date, day, summary: it }, i) => h('div', { role: 'row' }, h('span', { role: 'rowheader' }, i ? briefDayName(date) : 'Today', day && h('span', { class: 'muted tiny line' }, day)),
        columns.map(([words, , , value]) => h('span', { role: 'cell', key: words }, isEmpty(it) ? '–' : value(it)))))));
}
