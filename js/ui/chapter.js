/**
 * The ways into "Pickle 2026 Wrapped": it opens by itself once on each device, a card on the first screen opens it again while its time lasts, and a row in the settings always. The rules
 * (js/firstchapter.js) and the pages (js/ui/chapterpages.js) are fetched only when they are needed.
 */
import { h } from './dom.js';
import { icon } from './pictures.js';
import { app, isQuiet, isShown, refresh, tell } from './shell.js';
import { pumpTimer } from './prefs.js';
import { medicineIsDue } from './medicines.js';
import { book as medicines } from './medicinetaking.js';
import { TASKS } from '../taskbook.js';
import { DEED } from '../tasks.js';
import { callToSay } from './call.js';
import { amAdmin } from './may.js';
import { feverToSay } from './fever.js';

/** What this device has done with it: null, 'seen' once it has opened by itself, 'away' once the card was crossed out. The made-up log forgets it again. */
const KEY = 'pickle-wrapped';
const box = () => (app.pretending ? sessionStorage : localStorage);
let held = null;
const state = () => { try { return box().getItem(KEY); } catch { return held; } };
function setState(value) {
  held = value;
  try { box().setItem(KEY, value); } catch { /* Until the app is closed, then. */ }
}

let rules = null;
let coming = null;
/** Null before its first day, when there is nothing to fetch but for the admin, who can try it. */
const fetchRules = () => (Date.now() < new Date(2026, 11, 31).getTime() && !amAdmin() ? null : (coming ??= import('../firstchapter.js').then((it) => { rules = it; refresh(); }, () => { coming = null; })));
/** Null until they have been fetched, which draws the page again. */
function known() {
  if (!rules) fetchRules();
  return rules;
}

/** Whoever did something about a medicine or a task gets an award too. As far as this phone knows, and nothing says for what. */
function helpers(log) {
  const until = rules.wrappedEnd();
  const deeds = log.space(TASKS).all(DEED).filter((it) => it.at < until).map((it) => it.addedBy);
  const doses = log.privately.within === 'OUT' ? [] : medicines().read.doses.filter((it) => it.at < until).map((it) => it.by);
  return new Set([...deeds, ...doses]);
}

/** Its pages as they are now, or for nobody's name in particular. None if there isn't enough in the log. */
export function chapterNow(now, { nameless = false } = {}) {
  const { log } = app;
  return rules.firstChapter(log.entries, [...log.people.values()], now, { baby: nameless ? '' : log.baby.name, born: log.baby.born, helped: helpers(log) });
}

/** Asked at every redraw, so it is only worked out once a minute. */
let looked = { about: '', isThere: false };
function isThere(now) {
  // The admin can try it before its first day.
  if (!known() || (rules.wrappedTime(now) === 'BEFORE' && !amAdmin())) return false;
  const about = [Math.floor(now / 60_000), app.log.entries.length].join();
  if (looked.about !== about) looked = { about, isThere: chapterNow(now).length > 0 };
  return looked.isThere;
}

const fetched = async () => { await fetchRules(); const pages = await import('./chapterpages.js'); await pages.ready(); return pages; };
async function open() {
  try {
    (await fetched()).openChapter(Date.now());
    // Tried before its first day, it opens by itself all the same when that comes.
    if (state() === null && rules.wrappedTime(Date.now()) !== 'BEFORE') setState('seen');
  } catch { tell('It couldn’t be opened. Please try again.', { trouble: true }); }
}

/** On the first screen, where there is room for it. */
export const chapterCard = (now) => (state() !== 'seen' || !isThere(now) || rules.wrappedTime(now) !== 'NOW' ? null : h('section', { class: 'aside', key: 'wrapped', 'aria-label': rules.WRAPPED },
  h('button', { class: 'words', onclick: open }, icon('sparkles', 'accent'), h('span', null, h('b', null, rules.WRAPPED), h('span', { class: 'more' }, rules.WRAPPED_CARD)), icon('chevron-right', 'muted', 'small')),
  h('button', { class: 'round', 'aria-label': 'Put this away', onclick: () => { setState('away'); refresh(); } }, icon('x', 'muted', 'small'))));

/** In the settings, from its first day on and for good. */
export const chapterRow = () => isThere(Date.now()) && h('button', { class: 'setting-row', key: 'wrapped', onclick: open }, h('span', null, h('b', { class: 'line' }, rules.WRAPPED)), icon('chevron-right', 'muted', 'small'));

// By itself

/** Whoever came by a reminder has something else to do. */
let calledAt = location.hash ? Date.now() : 0;
let touchedAt = 0;
const called = () => { calledAt = Date.now(); };
/** Long enough for the page to stand, and for a finger that already knows where it is going. */
const WAIT = 1200;

function mayOpen(now) {
  const { feed, sleep } = app.log.running;
  return state() === null && rules.wrappedOpensItself(now) && !document.hidden && isQuiet() && isShown('now') && !document.querySelector('dialog[open]') && !app.log.trouble
    && !feed && !sleep && !pumpTimer() && !medicineIsDue(now) && !feverToSay(now) && !callToSay(now) && now - calledAt > 6000 && isThere(now);
}

async function offer() {
  const from = Date.now();
  if (state() !== null) return;
  await fetchRules();
  if (!rules) return;
  await new Promise((resolve) => setTimeout(resolve, WAIT));
  if (touchedAt > from || !mayOpen(Date.now())) return;
  const pages = await fetched().catch(() => null);
  if (!pages || touchedAt > from || !mayOpen(Date.now())) return;
  setState('seen');
  pages.openChapter(Date.now());
}

/** [isNew]: whoever has only just begun looks round first. In a made-up log it doesn't come by itself. */
export function listenForChapter(isNew) {
  if (app.pretending && !new URLSearchParams(location.search).has('wrapped')) return;
  for (const type of ['pointerdown', 'keydown']) addEventListener(type, () => { touchedAt = Date.now(); }, { capture: true, passive: true });
  addEventListener('hashchange', called);
  navigator.serviceWorker?.addEventListener('message', ({ data }) => { if (String(data).startsWith('open: ')) called(); });
  document.addEventListener('visibilitychange', () => document.hidden || offer());
  if (!isNew) offer();
}
