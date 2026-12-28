/** One row of the settings, and under it what it holds while it is open. Only one is open at a time. */
import { h } from '../dom.js';
import { icon } from '../pictures.js';
import { refresh } from '../shell.js';
import { room } from '../size.js';
import { onThis } from '../device.js';

let open = null;
/** With room beside the list, one is always open: the first, until another is chosen. */
const isBeside = () => ['two', 'three'].includes(room());
const isOpen = (name) => (open ?? (isBeside() ? 'baby' : null)) === name;

/** Called on the way to the settings: [name] is the row to open, for a link that means one setting. */
export function openAt(name) {
  open = name;
  if (name) queueMicrotask(show);
}

/** All of it, or if it is taller than the screen, from its top. */
function show() {
  const row = document.querySelector('.category.open');
  const isTall = row?.offsetHeight > document.getElementById('page').clientHeight;
  row?.scrollIntoView({ block: isTall ? 'start' : 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}

function turn(name) {
  open = open === name && !isBeside() ? null : name;
  refresh();
  show();
}

/** What a closed row says is set now. If something is [wrong] or missing, that and nothing else. */
export const line = (text, wrong = false) => ({ text, wrong });

/** [inside] is only asked while the row is open. */
export const category = (name, title, picture, { text, wrong }, inside) => h('section', { class: `category${isOpen(name) ? ' open' : ''}`, key: name },
  h('h2', null, h('button', { 'aria-expanded': String(isOpen(name)), onclick: () => turn(name) }, icon(picture),
    h('span', null, h('b', { class: 'line' }, title), h('span', { class: `now-set${wrong ? ' wrong' : ''}` }, wrong && icon('circle-alert', null, 'small'), h('span', null, text))), icon('chevron-right'))),
  isOpen(name) && h('div', null, inside()));

export const quiet = (...words) => h('p', { class: 'muted small' }, words.map(onThis));

export const field = (words, props) => h('label', { class: 'labelled', key: words }, h('span', null, words),
  h('input', { class: 'field', enterkeyhint: 'done', onkeydown: (e) => e.key === 'Enter' && e.target.blur(), ...props }));
