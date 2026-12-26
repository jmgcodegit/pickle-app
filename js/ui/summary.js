/** What the midwife asks about, to read out, share or copy. */
import { h } from './dom.js';
import { elephant, icon } from './pictures.js';
import { badge, bigDuration, choices, pill } from './bits.js';
import { app, go, refresh, tell } from './shell.js';
import { ribbon } from './ribbon.js';
import { guideRows, openGuide } from './guide.js';
import { openEditor } from './editor.js';
import {
  PERIODS, aheadOf, babyAndAge, dateOf, dayAndTime, dayOfLife, details, duration, guideFor, guideWords, inWords, lastDayWindow, midwifeText, narrowDuration, lastWeek, noteHeading,
  periodText, periodWindow, summarise, title, briefDayName,
} from '../domain.js';

let period = 'LAST_DAY';

export const summary = { class: 'padded', view };

function view() {
  const { entries, baby } = app.log;
  const now = Date.now();
  const window = periodWindow(period, now);
  const sums = summarise(entries, window, now);
  const today = dateOf(now);
  const ahead = aheadOf(entries, now);
  return [
    h('div', null, h('h1', { class: 'large-title' }, babyAndAge(baby, today)), h('p', { class: 'muted small' }, periodText(period, now, baby))),
    choices('Period', PERIODS.map((it) => [it.id, it.label]), period, (it) => { period = it; refresh(); }),
    ahead.length > 0 && h('div', { class: 'card' }, h('p', null, 'Not counted yet, because the time is still to come. A phone’s clock may have been wrong.'),
      ahead.map((it) => h('button', { class: 'entry', onclick: () => openEditor(it) }, badge(it), h('span', { class: 'what' }, h('b', null, title(it)), dayAndTime(it.start))))),
    sums.isEmpty ? h('div', { class: 'empty' }, elephant('asleep', 'tiny'), h('p', null, 'Nothing logged in this time.')) : [
      h('div', { class: 'card', key: 'sums' },
        h('div', { class: 'numbers' }, number(sums.feeds, 'baby', 'feed', 'Feeds'), number(bigDuration(duration(sums.sleepMillis)), 'moon', 'sleep', 'Sleep'),
          number(sums.wet, 'droplet', 'wet', 'Wet'), number(sums.dirty, 'dirty', 'dirty', 'Dirty')),
        ribbon(entries, window.from, window.to, now, () => go('timeline'))),
      h('div', { class: 'row', key: 'send' }, navigator.share && pill('Share as text', share, { icon: 'share-2', main: true, wide: true }), pill('Copy', copy, { icon: 'copy' })),
    ],
    usual(now, today),
    !sums.isEmpty && finer(sums),
    week(now),
  ].flat();
}

const number = (value, picture, tint, words) => h('p', null, h('b', null, value), h('span', null, icon(picture, tint), words));
const text = () => midwifeText(app.log.entries, period, Date.now(), app.log.baby);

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
function usual(now, today) {
  const { baby, entries } = app.log;
  const guide = guideFor(baby, today);
  const lastDay = summarise(entries, lastDayWindow(now), now);
  return h('div', { class: 'card', key: 'usual' },
    h('div', null, h('h2', { class: 'title' }, 'What to expect'), h('p', { class: 'muted small' }, guide ? `${guide.age}. ${guideWords.everyBaby}`
      : !baby.born ? 'Add the birth date to see what’s usual at that age.' : baby.born > today ? 'The birth date is still to come. If it’s right, this fills in on the day.' : 'This guide covers the first year.')),
    guide && guideRows(guide, dayOfLife(baby, today), false),
    guide && h('p', { class: 'muted small' }, `${lastDay.isEmpty ? 'Nothing logged in the last 24 hours.' : `Logged in the last 24 hours: ${inWords(lastDay)}.`} The app only knows what was logged, so that may not be everything.`),
    h('div', { class: 'stack' }, (!baby.born || baby.born > today) && pill(baby.born ? 'Change birth date' : 'Add birth date', () => go('settings')),
      pill('When to get help', () => openGuide(true)), pill(guide ? 'More detail and other ages' : 'See every age', () => openGuide())));
}

function finer(sums) {
  const lines = details(sums);
  return [
    lines.length > 0 && h('div', { class: 'card', key: 'finer' }, h('h2', { class: 'title' }, 'In detail'), h('dl', { class: 'facts' }, lines.map(([name, value]) => h('div', null, h('dt', null, name), h('dd', null, value))))),
    sums.notes.length > 0 && h('div', { class: 'card', key: 'notes' }, h('h2', { class: 'title' }, 'Notes'), h('dl', { class: 'facts' }, sums.notes.map((it) => h('div', { key: it.id }, h('dt', null, noteHeading(it)), h('dd', null, it.note.trim()))))),
  ];
}

function week(now) {
  const days = lastWeek(app.log.entries, now, app.log.baby);
  if (days.length < 2) return null;
  const heading = (picture, tint, words) => h('span', { role: 'columnheader' }, icon(picture, tint, 'small'), h('span', { class: 'said' }, words));
  const cell = (value) => h('span', { role: 'cell' }, value);
  return h('div', { class: 'card', key: 'week' }, h('h2', { class: 'title' }, 'Day by day'),
    h('div', { class: 'table', role: 'table', 'aria-label': 'The last days' },
      h('div', { role: 'row' }, h('span', { role: 'columnheader' }, h('span', { class: 'said' }, 'Day')), heading('baby', 'feed', 'Feeds'), heading('moon', 'sleep', 'Sleep'), heading('droplet', 'wet', 'Wet'), heading('dirty', 'dirty', 'Dirty')),
      days.map(({ date, day, summary: it }) => h('div', { role: 'row' }, h('span', { role: 'rowheader' }, briefDayName(date), day && h('span', { class: 'muted tiny line' }, day)),
        it.isEmpty ? ['–', '–', '–', '–'].map(cell) : [it.feeds, narrowDuration(it.sleepMillis), it.wet, it.dirty].map(cell)))));
}
