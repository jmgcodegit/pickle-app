/** A day at a time: by the hour, or as a list with the newest first. */
import { h } from './dom.js';
import { elephant, icon } from './pictures.js';
import { badge, pill } from './bits.js';
import { app, isShown, pane, refresh } from './shell.js';
import { markBadge, marks } from './marks.js';
import { nameOfNote, noteText, spokenEntry } from './marked.js';
import { restOf } from './meaning.js';
import { ribbon } from './ribbon.js';
import { aim, grid, laneNames } from './grid.js';
import { seen } from './prefs.js';
import { withHeld } from './drag.js';
import { mayChange } from './may.js';
import { openAdd, openEditor } from './editor.js';
import { addDays, age, clock, dateOf, dayAside, dayName, dayWindow, detail, isSpan, shortDay, timeOf, feedsAround, momentOf, title, touching } from '../domain.js';
import { SITTINGS_LOOK_BACK, spokenWhole, timesOf, totalOf } from '../sittings.js';
import { noteWords } from '../counting.js';
import { isPumping } from '../pumping.js';

/** The day being looked at, or null for today, also after midnight. */
let day = null;

const KEY = 'pickle-list';
let asList = (() => { try { return Boolean(localStorage.getItem(KEY)); } catch { return false; } })();

/** With the list beside it, there's nothing to choose. */
const hours = () => !asList || isShown('list');
const toTop = () => { for (const it of ['timeline', 'list']) pane(it).scrollTop = 0; };

/** Once it is on the screen. */
const look = () => requestAnimationFrame(() => {
  const window = dayWindow(day ?? dateOf(Date.now()));
  if (isShown('timeline') && hours()) aim(touching(seen(app.log.entries), window), window, Date.now());
});

export const timeline = { class: 'days', name: 'By the hour', view, entered: () => { day = null; look(); }, settle: look };
/** The same day beside it, where there is room. */
export const list = { class: 'days listed', name: 'As a list', view: listView };

function change() {
  asList = !asList;
  try { if (asList) localStorage.setItem(KEY, '1'); else localStorage.removeItem(KEY); } catch { /* Until the app is closed, then. */ }
  toTop();
  refresh();
  look();
}

/** What there is on the day being looked at. */
function dayShown() {
  const { log } = app;
  const now = Date.now();
  const today = dateOf(now);
  const shown = day ?? today;
  const window = dayWindow(shown);
  const entries = withHeld(log.entries);
  return { log, now, today, shown, window, isToday: shown === today, rows: touching(seen(entries), window).reverse(), who: marks(log), feeds: feedsAround(entries, window, now) };
}

export const dayWindowShown = () => dayWindow(day ?? dateOf(Date.now()));
/** At this time of day, on the day being looked at. */
export const openAddHere = () => openAdd(day === null ? Date.now() : momentOf(day, timeOf(Date.now())));

function goTo(next) { day = next; toTop(); refresh(); look(); }
export const goToToday = () => goTo(null);
/** To the day before or after. Never past today. */
export function turn(by) {
  const last = dateOf(Date.now());
  const next = addDays(day ?? last, by);
  if (next <= last) goTo(next === last ? null : next);
}

const listOf = ({ rows, feeds, now, window, who, shown, isToday }) => (rows.length
  ? h('ul', { class: 'list', key: shown }, inGroups(rows, feeds).map(({ whole, parts }) => h('li', { key: (whole?.first ?? parts[0]).id, class: whole && 'whole-feed' }, whole && heading(whole, now, window.from), parts.map((it) => row(it, now, window.from, who)))))
  : h('div', { class: 'empty', key: `${shown} empty` }, elephant('asleep', 'tiny'), h('p', null, isToday ? 'Nothing logged yet today.' : 'Nothing logged on this day.')));

function listView() {
  return h('div', null, h('div', { class: 'day' }, h('h2', { class: 'title' }, 'As a list')), listOf(dayShown()));
}

function view() {
  const all = dayShown();
  const { log, now, today, shown, window, isToday, rows, who, feeds } = all;
  const about = [isToday || shown === addDays(today, -1) ? dayName(shown) : null, age(log.baby, shown)].filter(Boolean).join(' · ');
  return h('div', null,
    h('div', { class: 'day' }, h('div', { class: 'turn' },
      h('button', { class: 'round', 'aria-label': 'The day before', onclick: () => turn(-1) }, icon('chevron-left')),
      h('div', { 'aria-live': 'polite' }, h('h1', { class: 'title' }, shortDay(shown, now)), h('p', { class: 'muted tiny' }, about)),
      h('button', { class: 'round', 'aria-label': 'The day after', disabled: isToday, onclick: () => turn(1) }, icon('chevron-right')),
      !isShown('list') && h('button', { class: 'round', 'aria-label': asList ? 'Show by the hour' : 'Show as a list', onclick: change }, icon(asList ? 'chart-no-axes-gantt' : 'list'))),
      ribbon(seen(log.entries).filter((it) => it.start >= window.from - SITTINGS_LOOK_BACK && it.start < window.to), window.from, window.to, now), hours() && laneNames()),
    hours() ? grid(rows, feeds, window, now, who) : listOf(all),
    h('div', { class: 'adding' }, !isToday && h('button', { class: 'pill today', onclick: goToToday }, 'Today'), pill('Add', openAddHere, { icon: 'plus', main: true })));
}

/** The parts of one feed stay together, where the last of them would be. [rows] have the newest first. */
function inGroups(rows, feeds) {
  const groups = new Map();
  for (const it of rows) {
    const whole = feeds.find((feed) => feed.isInParts && feed.parts.includes(it)) ?? null;
    const id = (whole?.first ?? it).id;
    if (groups.has(id)) groups.get(id).parts.push(it); else groups.set(id, { whole, parts: [it] });
  }
  return [...groups.values()];
}

/** "Feed · 65 ml", and its parts under it. */
function heading(whole, now, viewed) {
  const began = dayAside(whole.start, viewed, now);
  return h('div', { class: 'whole-of-it', role: 'heading', 'aria-level': '2', 'aria-label': spokenWhole(whole, now), key: 'whole' }, h('b', { 'aria-hidden': 'true' }, `Feed · ${totalOf(whole, now)}`),
    h('span', { class: 'muted small line', 'aria-hidden': 'true' }, `${began ? `began ${began}, ` : ''}${timesOf(whole)}`));
}

function row(entry, now, viewed, who) {
  const mark = who.of(entry);
  const pumped = isPumping(entry);
  const note = entry.kind === 'NOTE' && !pumped ? restOf(entry) : noteText(entry);
  const name = nameOfNote(entry);
  const began = dayAside(entry.start, viewed, now);
  const until = entry.end && dayAside(entry.end, viewed, now);
  const under = [detail(entry, now), began ? `began ${began}` : until && `into ${until}`].filter(Boolean).join(', ');
  return h('button', { class: 'entry', key: entry.id, 'aria-label': `${spokenEntry(entry, now, mark?.name)}. ${mayChange(entry) ? 'Edit' : 'Open'}`, onclick: () => openEditor(app.log.entries.find((it) => it.id === entry.id) ?? entry) },
    h('span', { class: 'when' }, h('b', null, clock(entry.start)), isSpan(entry) && h('span', { class: 'muted small' }, entry.end ? clock(entry.end) : 'now')),
    badge(entry),
    h('span', { class: 'what' }, entry.kind === 'NOTE' ? [name !== 'Note' && h('b', null, name), (note || !pumped) && h('span', { class: 'written' }, note || 'Note')] : [h('b', null, title(entry)), under && h('span', { class: 'muted small line' }, under), note && h('span', { class: 'small line' }, note)],
      entry.transcript?.trim() && entry.transcript !== noteWords(entry) && h('span', { class: 'muted tiny line' }, `Heard “${entry.transcript}”`)),
    markBadge(mark, false));
}
