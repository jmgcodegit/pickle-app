import { h } from '../dom.js';
import { foldRow, pill } from '../bits.js';
import { refresh } from '../shell.js';
import { changelog } from '../../changelog.js';
import { version } from '../../version.js';
import { category, line, quiet } from './category.js';
import { openCredits } from './credits.js';

/** Everything technical is a page further on, in credits.js. */
export const aboutSettings = () => category('about', 'About', 'info', line(`Version ${version}`), () => [
  quiet('Private by design: your log stays on this phone unless you share it or save it elsewhere.'),
  whatsNew(),
  pill('Licences and credits', openCredits),
]);

const open = new Set();
const fold = (key) => () => { if (!open.delete(key)) open.add(key); refresh(); };
const lines = (it) => h('ul', null, it.lines.map((line) => h('li', null, line)));
const named = (it) => `${it.version}, ${it.date}`;

/** What each version brought: this one at a tap, those before it two taps further away. */
const whatsNew = () => h('div', { class: 'new' },
  foldRow(open.has('new'), fold('new'), h('span', null, "What's new")),
  open.has('new') && [
    h('p', { class: 'muted small' }, named(changelog[0])),
    lines(changelog[0]),
    h('div', { class: 'earlier muted small' },
      foldRow(open.has('earlier'), fold('earlier'), h('span', null, 'Earlier versions')),
      open.has('earlier') && changelog.slice(1).map((it) => [foldRow(open.has(it.version), fold(it.version), h('span', null, named(it))), open.has(it.version) && lines(it)])),
  ]);
