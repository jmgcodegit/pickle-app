/** What the midwife asks about, to read out, share or copy; and how it goes on average, over a day or a month. */
import { h } from './dom.js';
import { elephant, icon } from './pictures.js';
import { badge, bigDuration, pill } from './bits.js';
import { app, go, refresh, tell } from './shell.js';
import { ribbon } from './ribbon.js';
import { guideRows, openGuide } from './guide.js';
import { typicalRow } from './typical.js';
import { openEditor } from './editor.js';
import { openAsk } from './ask.js';
import { barChart, sign } from './charts.js';
import { seen, tracksSleep } from './prefs.js';
import {
  MINUTE, aheadOf, babyAndAge, dateOf, dayWindow, dayAndTime, dayName, dayOfLife, duration, guideFor, guideWords, lastDayWindow, lastWeek, ml, narrowDuration, noteHeading, summarise, title, briefDayName,
} from '../domain.js';
import { SPANS, barName, countsInWords, finerPoints, firstAverages, isLong, longBarName, moreAverages, number as perDay, records, shareText, spanText } from '../stats.js';

let span = 'LAST_DAY';
/** The day whose numbers stand beside the bars, by its date, so that it stays the same one when the period changes. Null is the last. */
let picked = null;

export const summary = { class: 'padded', view, entered: () => { picked = null; } };

let kept = null;

/** Everything that has to be counted. A running timer redraws the screen every second, but none of this changes within a minute. */
function counted(entries, now) {
  const about = [entries, span, tracksSleep(), app.log.baby.born, Math.floor(now / MINUTE)];
  if (kept && kept.about.every((it, i) => it === about[i])) return kept;
  const sleep = tracksSleep();
  const log = records(entries, now);
  const { moments } = log.stretch(span);
  const averages = log.averages(span);
  const sums = summarise(entries, moments, now);
  return (kept = {
    about, now, sleep, averages, sums, moments,
    isEmpty: sums.feeds + sums.nappies + sums.notes.length + (sleep ? sums.sleeps : 0) === 0,
    bars: log.bars(span),
    lastDay: summarise(entries, lastDayWindow(now), now),
    week: lastWeek(entries, now, app.log.baby),
  });
}

function view() {
  const { entries, baby } = app.log;
  const all = counted(entries, Date.now());
  const { now, sums, averages, moments, sleep } = all;
  const today = dateOf(now);
  const ahead = aheadOf(entries, now);
  return [
    h('div', null, h('h1', { class: 'large-title' }, babyAndAge(baby, today)), h('p', { class: 'muted small' }, spanText(span, now, baby, averages.since))),
    periods(),
    ahead.length > 0 && h('div', { class: 'card', key: 'ahead' }, h('p', null, 'Not counted yet, because the time is still to come. A phone’s clock may have been wrong.'),
      ahead.map((it) => h('button', { class: 'entry', onclick: () => openEditor(it) }, badge(it), h('span', { class: 'what' }, h('b', null, title(it)), dayAndTime(it.start))))),
    all.isEmpty ? h('div', { class: 'empty', key: 'empty' }, elephant('asleep', 'tiny'), h('p', null, 'Nothing logged in this time.')) : [
      h('div', { class: 'card', key: 'sums' },
        h('div', { class: 'numbers three' }, number(sums.feeds, 'baby', 'feed', sums.feeds === 1 ? 'Feed' : 'Feeds'), number(sums.wet, 'droplet', 'wet', 'Wet'), number(sums.dirty, 'dirty', 'dirty', 'Dirty'),
          sleep && h('div', { class: 'whole' }, number(bigDuration(duration(sums.sleepMillis)), 'moon', 'sleep', 'Sleep'))),
        !isLong(span) && ribbon(seen(entries), moments.from, span === 'TODAY' ? dayWindow(today).to : moments.to, now, () => go('timeline'))),
      averageCard(averages, sleep),
      charts(all),
      h('div', { class: 'row', key: 'send' }, navigator.share && pill('Share as text', share, { icon: 'share-2', main: true, wide: true }), pill('Copy', copy, { icon: 'copy' })),
      pill('Ask an AI', openAsk, { icon: 'sparkles' }),
    ],
    usual(now, today, all),
    !all.isEmpty && finer(sums, sleep, averages),
    week(all),
  ].flat();
}

/** Two rows of four, so that every one is in sight and big enough for a thumb. */
function periods() {
  const choice = ({ id, label }) => h('button', { class: 'choice', role: 'radio', 'aria-checked': String(id === span), onclick: () => { span = id; refresh(); } }, label);
  return h('div', { class: 'periods', role: 'radiogroup', 'aria-label': 'Period', key: 'periods' }, h('div', { class: 'row' }, SPANS.slice(0, 4).map(choice)), h('div', { class: 'row' }, SPANS.slice(4).map(choice)));
}

const PICTURES = { gap: ['clock', 'feed'], breast: ['baby', 'feed'], bottle: ['milk', 'bottle'], feeds: ['baby', 'feed'], wet: ['droplet', 'wet'], dirty: ['dirty', 'dirty'], sleep: ['moon', 'sleep'] };

function averageCard(averages, sleep) {
  const more = moreAverages(averages, span, sleep);
  return h('div', { class: 'card averages', key: 'averages' }, h('h2', { class: 'title' }, 'Averages'),
    h('div', { class: 'first' }, firstAverages(averages).map((it) => h('div', { class: `average${it.value === '–' ? ' short' : ''}`, key: it.id },
      h('b', null, bigDuration(it.value)), h('span', { class: 'label' }, sign(...PICTURES[it.id]), it.label), h('span', { class: 'muted small' }, it.basis)))),
    more.length > 0 && h('dl', { class: 'more' }, more.map(([name, value]) => h('div', { key: name }, h('dt', null, name), h('dd', null, value)))));
}

const facts = (lines) => h('dl', { class: 'facts' }, lines.map(([name, value]) => h('div', { key: name }, h('dt', null, name), h('dd', null, value))));

function charts({ bars: days, sleep }) {
  if (days.length < 2) return null;
  const weekly = days.at(-1).from !== days.at(-1).to;
  const kinds = [
    ['feeds', 'Feeds', (it) => it.feeds, perDay], ['gap', 'Time between feeds', (it) => it.feedGap, duration], days.some((it) => it.ml > 0) && ['bottle', 'By bottle', (it) => it.ml, ml],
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
      ? 'Each bar is 7 days, and says how it was for one of them on average. The last isn’t over yet. Tap a bar to read it.' : 'Midnight to midnight. Today isn’t over yet. Tap a bar to read it.')),
    kinds.map(([id, name, of, inWords]) => {
      const values = days.map((it) => (it.logged || (sleep && it.sleepMillis > 0) ? of(it) : null));
      const words = values.map((value, i) => (value !== null ? inWords(value) : days[i].logged ? 'not enough yet' : 'nothing logged'));
      const [picture, tint] = PICTURES[id];
      return barChart({
        id, title: name, picture, tint, picked: at, about: `${name}, ${weekly ? 'week by week' : 'day by day'}`,
        bars: days.map((it, i) => ({ key: it.to, value: values[i], words: words[i], tick: tick(it, i), isOpen: i === last, said: `${i === last && !weekly ? 'Today so far' : longBarName(it)}: ${words[i]}` })),
        reading: [at === last && !weekly ? 'Today so far' : barName(days[at]), words[at]],
        onPick: (i) => { picked = i === last ? null : days[i].to; refresh(); },
      });
    }));
}

const number = (value, picture, tint, words) => h('p', null, h('b', null, value), h('span', null, icon(picture, tint), words));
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
function usual(now, today, { lastDay, sleep }) {
  const { baby } = app.log;
  const guide = guideFor(baby, today);
  return h('div', { class: 'card', key: 'usual' },
    h('div', null, h('h2', { class: 'title' }, 'What to expect'), h('p', { class: 'muted small' }, guide ? `${guide.age}. ${guideWords.everyBaby}`
      : !baby.born ? 'Add the birth date to see what’s usual at that age.' : baby.born > today ? 'The birth date is still to come. If it’s right, this fills in on the day.' : 'This guide covers the first year.')),
    guide && guideRows(guide, dayOfLife(baby, today), false),
    guide && h('p', { class: 'muted small' }, `${lastDay.isEmpty || !(sleep || lastDay.feeds + lastDay.nappies) ? 'Nothing logged in the last 24 hours.' : `Logged in the last 24 hours: ${countsInWords(lastDay, sleep)}.`} The app only knows what was logged, so that may not be everything.`),
    h('div', { class: 'stack' }, (!baby.born || baby.born > today) && pill(baby.born ? 'Change birth date' : 'Add birth date', () => go('settings')),
      pill('When to get help', () => openGuide(true)), pill(guide ? 'More detail and other ages' : 'See every age', () => openGuide()), typicalRow()));
}

function finer(sums, sleep, averages) {
  const lines = finerPoints(sums, sleep, averages);
  return [
    lines.length > 0 && h('div', { class: 'card', key: 'finer' }, h('h2', { class: 'title' }, 'In detail'), facts(lines)),
    sums.notes.length > 0 && h('div', { class: 'card', key: 'notes' }, h('h2', { class: 'title' }, 'Notes'), h('dl', { class: 'facts' }, sums.notes.map((it) => h('div', { key: it.id }, h('dt', null, noteHeading(it)), h('dd', null, it.note.trim()))))),
  ];
}

function week({ week: days, sleep }) {
  if (days.length < 2) return null;
  const bottles = days.some((it) => it.summary.bottleMl > 0);
  const columns = [['Feeds', 'baby', 'feed', (it) => it.feeds], bottles && ['Bottle, ml', 'milk', 'bottle', (it) => (it.bottles > 0 && it.bottleMl === 0 ? '–' : ml(it.bottleMl).replace(' ml', ''))],
    ['Wet', 'droplet', 'wet', (it) => it.wet], ['Dirty', 'dirty', 'dirty', (it) => it.dirty], sleep && ['Sleep', 'moon', 'sleep', (it) => narrowDuration(it.sleepMillis)]].filter(Boolean);
  const isEmpty = (it) => (sleep ? it.isEmpty : it.feeds + it.nappies + it.notes.length === 0);
  return h('div', { class: 'card', key: 'week' }, h('h2', { class: 'title' }, 'Last 7 days'),
    h('div', { class: 'table counts', role: 'table', 'aria-label': 'Last 7 days' },
      h('div', { role: 'row' }, h('span', { role: 'columnheader' }, h('span', { class: 'said' }, 'Day')), columns.map(([words, picture, tint]) => h('span', { role: 'columnheader', key: words }, icon(picture, tint, 'small'), h('span', { class: 'said' }, words)))),
      days.map(({ date, day, summary: it }, i) => h('div', { role: 'row' }, h('span', { role: 'rowheader' }, i ? briefDayName(date) : 'Today', day && h('span', { class: 'muted tiny line' }, day)),
        columns.map(([words, , , value]) => h('span', { role: 'cell', key: words }, isEmpty(it) ? '–' : value(it)))))));
}
