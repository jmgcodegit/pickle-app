/** The keyboard of an iPad or a computer: one letter for what is logged most, Enter to save, arrows for the day. Nothing here counts on a phone, or while someone is typing. */
import { h } from './dom.js';
import { choices, pill } from './bits.js';
import { room } from './size.js';
import { app, go, isShown, openSheet, perform, refresh, undoLast } from './shell.js';
import { openBottle, openNote } from './quick.js';
import { goToToday, openAddHere, turn } from './timeline.js';
import { sideTapped } from './now.js';
import { tracksPumping, tracksSleep } from './prefs.js';
import { openPump } from './pump.js';
import { medicines } from './medicines.js';
import { isPaused } from '../domain.js';

const KEY = 'pickle-keys';
/** Whoever speaks to their computer, or rests a hand on the keys, can turn the letters off. */
let isOn = (() => { try { return localStorage.getItem(KEY) !== 'off'; } catch { return true; } })();
function setOn(on) {
  isOn = on;
  try { if (on) localStorage.removeItem(KEY); else localStorage.setItem(KEY, 'off'); } catch { /* Until the app is closed, then. */ }
}

const feed = () => app.log.running.feed;
const nappy = (wet, dirty) => () => perform({ type: 'logNappy', wet, dirty });

/** Each: [key, what it says it does, what it does, whether it counts now] */
const LOG = [
  ['L', 'Feed left, or switch to it', () => sideTapped('LEFT')],
  ['R', 'Feed right, or switch to it', () => sideTapped('RIGHT')],
  ['P', 'Pause the feed, or go on', () => perform({ type: isPaused(feed()) ? 'resumeFeed' : 'pauseFeed' }), feed],
  ['E', 'End the feed', () => perform({ type: 'stopFeed' }), feed],
  ['B', 'Bottle', openBottle],
  ['W', 'Wet nappy', nappy(true, false)],
  ['D', 'Dirty nappy', nappy(false, true)],
  ['M', 'Mixed nappy', nappy(true, true)],
  ['N', 'Note', openNote],
  ['X', 'Pump (express milk)', openPump, tracksPumping],
  ['Z', 'Asleep, or awake again', () => perform({ type: app.log.running.sleep ? 'stopSleep' : 'startSleep' }), () => tracksSleep() || app.log.running.sleep],
  ['O', 'Open the to-do list', () => go('tasks')],
  ['S', 'Say or type what happened', () => app.say()],
  ['U', 'Undo the last thing', undoLast],
];
const onTimeline = () => isShown('timeline');
const LOOK = [
  ['1', 'Now', () => go('now')], ['2', 'Timeline', () => go('timeline')], ['3', 'Tasks', () => go('tasks')], ['4', 'Medicines', () => go('medicines'), () => !medicines.isAway()], ['5', 'Summary', () => go('summary')], ['6', 'Settings', () => go('settings')],
  ['←', 'The day before', () => turn(-1), onTimeline], ['→', 'The day after', () => turn(1), onTimeline],
  ['T', 'Back to today', goToToday, onTimeline], ['A', 'Add something on that day', openAddHere, onTimeline],
];
const NAMES = { ArrowLeft: '←', ArrowRight: '→' };

/** Whether there is a keyboard, as far as anyone can tell: a mouse hints at one, and a key pressed proves it. */
let hasKeys = matchMedia('(any-hover: hover) and (any-pointer: fine)').matches;
export const keysButton = () => hasKeys && h('button', { class: 'place keys', onclick: openKeys, key: 'keys' }, h('kbd', { 'aria-hidden': 'true' }, '?'), h('span', null, 'Keys'));

export function openKeys() {
  const rows = (name, all) => h('section', { class: 'section' }, h('h3', null, name), h('dl', { class: 'keys' }, all.map(([key, what]) => h('div', null, h('dt', null, h('kbd', null, key)), h('dd', null, what)))));
  const sheet = openSheet('Keyboard', () => [
    h('div', { class: 'body' }, h('h2', { class: 'title' }, 'Keyboard'),
      h('div', { class: 'two' }, rows('To log', LOG.filter(([key]) => (key !== 'Z' || tracksSleep()) && (key !== 'X' || tracksPumping()))),
        h('div', { class: 'stack loose' }, rows('To look', LOOK.filter(([key]) => key !== '4' || !medicines.isAway())), rows('Anywhere', [['Enter', 'Save'], ['Esc', 'Close, or back to Now'], ['?', 'This list']]))),
      h('div', { class: 'section' }, h('p', null, 'Single keys'), choices('Single keys', [[true, 'On'], [false, 'Off']], isOn, (on) => { setOn(on); sheet.draw(); }),
        h('p', { class: 'muted small' }, 'Turn them off if you use voice control, or often hit a key by mistake. Enter and Esc still work.'))),
    h('div', { class: 'foot' }, pill('Close', () => sheet.close())),
  ], { wide: true });
}

const isField = (node) => node.matches?.('input, textarea, select, [contenteditable]');

/** Arrows go from one choice to the next, as in any list of which only one can be chosen. */
function choose(event) {
  const step = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[event.key];
  const group = step && event.target.matches?.('[role=radio]') && event.target.closest('[role=radiogroup]');
  if (!group) return false;
  const all = [...group.querySelectorAll('[role=radio]:not(:disabled)')];
  const at = (all.indexOf(event.target) + step + all.length) % all.length;
  all[at].focus();
  all[at].click();
  return true;
}

/** Enter saves where there is something to save (openSheet's [saves]). In a note it begins a new line, and saves with Ctrl or Cmd. On a button it is that button. */
function save(event, dialog) {
  if (event.key !== 'Enter' || dialog.dataset.saves === undefined || event.target.closest('button, a')) return false;
  if (event.target.matches('textarea') && !event.ctrlKey && !event.metaKey) return false;
  if (isField(event.target)) event.target.blur(); // What was typed only counts once the field is left.
  dialog.querySelector('.foot .pill.main:not(:disabled)')?.click();
  return true;
}

function pressed(event) {
  if (!room() || event.defaultPrevented || event.isComposing) return;
  if (!hasKeys && !isField(event.target)) { hasKeys = true; refresh(); }
  const dialog = [...document.querySelectorAll('dialog[open]')].at(-1);
  if (choose(event)) return event.preventDefault();
  if (dialog) return void (!event.repeat && save(event, dialog) && event.preventDefault());
  if (event.ctrlKey || event.metaKey || event.altKey || isField(event.target) || !document.querySelector('nav')) return;
  if (event.key === 'Escape' && !isShown('now')) { event.preventDefault(); return void go('now'); }
  const key = NAMES[event.key] ?? (event.key.length === 1 ? event.key.toUpperCase() : null);
  if (!key || !isOn || (event.repeat && !NAMES[event.key])) return;
  const found = key === '?' ? ['?', '', openKeys] : [...LOG, ...LOOK].find(([it]) => it === key);
  if (!found || (found[3] && !found[3]())) return;
  event.preventDefault(); // Or the letter would be typed into the field that has just opened.
  found[2]();
}

/** After dom.js has listened: what a chart or a field does with a key comes first. */
export const listenToKeys = () => document.addEventListener('keydown', pressed);
