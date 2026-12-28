/** A few kind words on the first screen, and the page behind them. They only take room that is left over: no button ever moves for them. */
import { h } from './dom.js';
import { elephant, icon } from './pictures.js';
import { pill } from './bits.js';
import { app, openSheet, refresh } from './shell.js';
import { away, openGuide } from './guide.js';
import { sourcesRow } from './sources.js';
import { effortsOf, isAway, kindWord, messages, noMemory, pageFor, pageTitle, puttingAway, remembering, said } from '../comfort.js';
import { MINUTE, dateOf, dayOfLife } from '../domain.js';

const OFF = 'pickle-kind-off';
const SEEN = 'pickle-kind-seen';
let on = null;
let memory = null;

export function hasKindWords() {
  if (on === null) try { on = localStorage.getItem(OFF) !== '1'; } catch { on = true; }
  return on;
}
export function setKindWords(wanted) {
  on = wanted;
  try { if (wanted) localStorage.removeItem(OFF); else localStorage.setItem(OFF, '1'); } catch { /* Until the app is closed, then. */ }
}

/** Which messages this phone has shown, by name and turn. Nothing from the log is in it. */
function remembered() {
  if (!memory) {
    try { memory = JSON.parse(localStorage.getItem(SEEN)); } catch { /* None, then. */ }
    if (!Array.isArray(memory?.shown) || !memory.shown.every((it) => Array.isArray(it) && Number.isInteger(it[1]))) memory = noMemory;
  }
  return memory;
}
function remember(next) {
  if (JSON.stringify(next) === JSON.stringify(memory)) return;
  memory = next;
  try { localStorage.setItem(SEEN, JSON.stringify(next)); } catch { /* They may come round again sooner, then. */ }
}

const drawn = (d) => () => h('svg', { class: 'icon', viewBox: '0 0 24 24', 'aria-hidden': 'true' }, h('path', { d }));
const heart = drawn('M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5');
const phone = drawn('M13.832 16.568a1 1 0 0 0 1.213-.303l.355-.465A2 2 0 0 1 17 15h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2A18 18 0 0 1 2 4a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2v3a2 2 0 0 1-.8 1.6l-.468.351a1 1 0 0 0-.292 1.233 14 14 0 0 0 6.392 6.384');

/** Whether there was room the last time it was tried, and for how long a message. Tried afresh every minute, and whenever the screen changes. */
let roomy = false;
let longest = Infinity;
let tried = '';

export function kindCard(log, now) {
  const efforts = hasKindWords() ? effortsOf(log.entries, log.baby.born, now) : null;
  if (!efforts || isAway(remembered(), efforts)) return null;
  const { feed, sleep } = log.running;
  const page = document.getElementById('page');
  const trying = [Math.floor(now / MINUTE), feed?.id, sleep?.id, page.clientWidth, page.clientHeight, document.documentElement.style.fontSize].join(' ');
  if (trying !== tried) [tried, longest] = [trying, Infinity];
  const word = kindWord(efforts, remembered(), messages.filter((it) => it.text.length <= longest));
  if (!word) return null;
  // Once it stands on the page, and before anyone sees it.
  queueMicrotask(() => {
    if (!document.querySelector('.kind')) return;
    if (fit()) return remember(remembering(remembered(), word, efforts));
    longest = Math.min(longest, word.text.length) - 10;
    refresh();
  });
  return h('section', { class: 'kind', key: 'kind', 'aria-label': 'Kind words', hidden: !roomy },
    h('button', { class: 'words', onclick: openComfort }, heart(), h('span', null, said(word.text, efforts.feeds, log.baby.name))),
    h('button', { class: 'round', 'aria-label': 'Put this message away', onclick: () => { remember(puttingAway(remembered(), efforts)); refresh(); } }, icon('x', 'muted', 'small')));
}

/** It goes as soon as the page would have to scroll. */
function fit() {
  const card = document.querySelector('.kind');
  const page = document.getElementById('page');
  card.hidden = false;
  roomy = page.scrollHeight <= page.clientHeight;
  card.hidden = !roomy;
  return roomy;
}

const isCall = (url) => !url.startsWith('https:');

export function openComfort() {
  const parts = () => pageFor(dayOfLife(app.log.baby, dateOf(Date.now())));
  const sources = sourcesRow(() => parts().flatMap((it) => it.sources.map(({ title, url }) => [title, url])));
  const sheet = openSheet(pageTitle, () => [
    h('div', { class: 'body comfort' },
      h('div', { class: 'top' }, h('h1', { class: 'large-title' }, pageTitle), elephant('feeding')),
      parts().map((part) => h('section', { class: 'card', key: part.id }, h('h2', { class: 'title' }, part.title),
        part.text.map((it) => h('p', null, it)),
        part.links.some((it) => isCall(it.url)) && h('div', { class: 'stack' }, part.links.filter((it) => isCall(it.url)).map((it) => h('a', { class: 'pill', href: it.url }, phone(), it.text))),
        part.links.some((it) => !isCall(it.url)) && h('div', null, part.links.filter((it) => !isCall(it.url)).map((it) => away(it.text, it.url))),
        part.id === 'crying-get-help' && pill('When to get help', () => openGuide(true)))),
      sources()),
    h('div', { class: 'foot' }, h('div', { class: 'row' }, pill('Close', () => sheet.close(), { icon: 'x' }), pill('When to get help', () => openGuide(true)))),
  ], { whole: true });
  // It has numbers to call: they have to be legible in Ember too.
  sheet.dialog.classList.add('legible');
}
