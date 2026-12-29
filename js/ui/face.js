/** The little animals: each is drawn once, out of sight, and then only pointed at, so that a long list stays quick. */
import { h } from './dom.js';
import { animals, colours } from '../animals.js';

/** In Ember they are seen as if through red glass: white is no brighter than the text there, and the ground is darker, so that it doesn't shine beside what it is about. */
const glass = (...through) => (hex) => `#${through.map((it, i) => Math.round(parseInt(hex.slice(1 + 2 * i, 3 + 2 * i), 16) * it).toString(16).padStart(2, '0')).join('')}`;
const [ANIMAL, GROUND] = [glass(.72, .46, .38), glass(.42, .25, .22)];

let sheet = null;
let theme = null;
function drawAll() {
  const now = document.documentElement.dataset.colours === 'ember';
  if (sheet && theme === now) return;
  theme = now;
  const [tone, ground] = now ? [ANIMAL, GROUND] : [(it) => it, (it) => it];
  const symbol = (id, inside) => h('symbol', { id, viewBox: '0 0 100 100' }, inside);
  const shape = ([colour, d, line, opacity]) => h('path', { d, opacity: opacity < 1 && opacity, ...(line ? { fill: 'none', stroke: tone(colour), 'stroke-width': line, 'stroke-linecap': 'round' } : { fill: tone(colour) }) });
  const all = h('svg', { class: 'animals', 'aria-hidden': 'true' },
    Object.entries(colours).map(([name, colour]) => symbol(`ground-${name}`, h('rect', { width: 100, height: 100, fill: ground(colour) }))),
    Object.entries(animals).flatMap(([name, { large, tiny }]) => [symbol(`large-${name}`, large.map(shape)), symbol(`tiny-${name}`, tiny.map(shape))]));
  if (sheet) sheet.replaceWith(all); else document.body.append(all);
  sheet = all;
}

/** One animal on its round ground; without one, only the ground. [large]: over 24 points, with its finest lines too. */
export function face({ animal, colour }, { large = false, ...attributes } = {}) {
  drawAll();
  return h('svg', { viewBox: '0 0 100 100', 'aria-hidden': !attributes.role && 'true', ...attributes, class: `face${large ? ' large' : ''}${attributes.class ? ` ${attributes.class}` : ''}` },
    h('use', { href: `#ground-${colour}` }), animal && h('use', { href: `#${large ? 'large' : 'tiny'}-${animal}` }));
}
