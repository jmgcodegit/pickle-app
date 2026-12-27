/** A day at a time: by the hour, or as a list with the newest first. */
import { h } from './dom.js';
import { elephant, icon } from './pictures.js';
import { badge, pill } from './bits.js';
import { app, refresh } from './shell.js';
import { markBadge, marks } from './marks.js';
import { ribbon } from './ribbon.js';
import { aim, grid, laneNames } from './grid.js';
import { seen } from './prefs.js';
import { openAdd, openEditor } from './editor.js';
import { addDays, age, clock, dateOf, dayAside, dayName, dayWindow, detail, isSpan, shortDay, spoken, timeOf, momentOf, title, touching } from '../domain.js';

/** The day being looked at, or null for today, also after midnight. */
let day = null;

const KEY = 'pickle-list';
let asList = (() => { try { return Boolean(localStorage.getItem(KEY)); } catch { return false; } })();

/** Once it is on the screen. */
const look = () => requestAnimationFrame(() => {
  const window = dayWindow(day ?? dateOf(Date.now()));
  if (!asList && app.place === 'timeline') aim(touching(seen(app.log.entries), window), window, Date.now());
});

export const timeline = { class: 'days', view, entered: () => { day = null; look(); } };

function change() {
  asList = !asList;
  try { if (asList) localStorage.setItem(KEY, '1'); else localStorage.removeItem(KEY); } catch { /* Until the app is closed, then. */ }
  document.getElementById('page').scrollTop = 0;
  refresh();
  look();
}

function view() {
  const { log } = app;
  const now = Date.now();
  const today = dateOf(now);
  const shown = day ?? today;
  const window = dayWindow(shown);
  const rows = touching(seen(log.entries), window).reverse();
  const who = marks(log);
  const turn = (by) => { const next = addDays(shown, by); day = next >= today ? null : next; document.getElementById('page').scrollTop = 0; refresh(); look(); };
  const isToday = shown === today;
  const about = [isToday || shown === addDays(today, -1) ? dayName(shown) : null, age(log.baby, shown)].filter(Boolean).join(' · ');
  return h('div', null,
    h('div', { class: 'day' }, h('div', { class: 'turn' },
      h('button', { class: 'round', 'aria-label': 'The day before', onclick: () => turn(-1) }, icon('chevron-left')),
      h('div', { 'aria-live': 'polite' }, h('h1', { class: 'title' }, shortDay(shown, now)), h('p', { class: 'muted tiny' }, about)),
      h('button', { class: 'round', 'aria-label': 'The day after', disabled: isToday, onclick: () => turn(1) }, icon('chevron-right')),
      h('button', { class: 'round', 'aria-label': asList ? 'Show by the hour' : 'Show as a list', onclick: change }, icon(asList ? 'chart-no-axes-gantt' : 'list'))),
      ribbon(rows, window.from, window.to, now), !asList && laneNames()),
    !asList ? grid(rows, window, now, who) : rows.length ? h('ul', { class: 'list', key: shown }, rows.map((it) => h('li', { key: it.id }, row(it, now, window.from, who))))
      : h('div', { class: 'empty', key: `${shown} empty` }, elephant('asleep', 'tiny'), h('p', null, isToday ? 'Nothing logged yet today.' : 'Nothing logged on this day.')),
    h('div', { class: 'adding' }, !isToday && h('button', { class: 'pill today', onclick: () => { day = null; document.getElementById('page').scrollTop = 0; refresh(); look(); } }, 'Today'), pill('Add', () => openAdd(isToday ? Date.now() : momentOf(shown, timeOf(Date.now()))), { icon: 'plus', main: true })));
}

function row(entry, now, viewed, who) {
  const mark = who.of(entry);
  const note = entry.note?.trim();
  const began = dayAside(entry.start, viewed, now);
  const until = entry.end && dayAside(entry.end, viewed, now);
  const under = [detail(entry, now), began ? `began ${began}` : until && `into ${until}`].filter(Boolean).join(', ');
  return h('button', { class: 'entry', 'aria-label': `${spoken(entry, now, mark?.name)}. Edit`, onclick: () => openEditor(app.log.entries.find((it) => it.id === entry.id) ?? entry) },
    h('span', { class: 'when' }, h('b', null, clock(entry.start)), isSpan(entry) && h('span', { class: 'muted small' }, entry.end ? clock(entry.end) : 'now')),
    badge(entry),
    h('span', { class: 'what' }, entry.kind === 'NOTE' ? h('span', null, note || 'Note') : [h('b', null, title(entry)), under && h('span', { class: 'muted small line' }, under), note && h('span', { class: 'small line' }, note)],
      entry.transcript?.trim() && entry.transcript !== entry.note && h('span', { class: 'muted tiny line' }, `Heard “${entry.transcript}”`)),
    markBadge(mark, false));
}
