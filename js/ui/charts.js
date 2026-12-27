/** Small charts with a bar for each day. A finger anywhere on one picks the nearest day; VoiceOver reads each bar, and the arrow keys go from one to the next. */
import { h } from './dom.js';
import { icon } from './pictures.js';

/** A clock, for the time between feeds; the rest are in pictures.js. */
export const sign = (name, tint, size) => (name !== 'clock' ? icon(name, tint, size)
  : h('svg', { class: ['icon', tint && `is-${tint}`, size].filter(Boolean).join(' '), viewBox: '0 0 24 24', 'aria-hidden': 'true' }, h('path', { d: 'M2 12a10 10 0 1 0 20 0a10 10 0 1 0 -20 0' }), h('path', { d: 'M12 6v6l4 2' })));

/**
 * [bars] are [{ key, value: number|null, words, tick, said, isOpen }]: a null has nothing to show, an open one is not over yet. The highest says what the scale is.
 * [reading] stands beside the title: [which, how much] of the [picked] one. [onPick] is given an index.
 */
export function barChart({ id, title, picture, tint, bars, reading, picked, onPick, about }) {
  const most = Math.max(...bars.map((it) => it.value ?? 0));
  const highest = most > 0 ? bars.findIndex((it) => it.value === most) : -1;
  /** Near an edge a word grows inwards. */
  const edge = (i) => (bars.length < 8 ? '' : i < bars.length * 0.12 ? ' first' : i >= bars.length * 0.88 ? ' last' : '');
  return h('section', { class: `chart is-${tint}`, key: id },
    h('div', { class: 'heading' }, sign(picture, tint, 'small'), h('h3', null, title), h('p', { class: 'reading' }, reading[0], ' ', h('b', null, reading[1]))),
    h('div', { class: 'plot', role: 'group', tabindex: '0', 'aria-label': about,
      // Heard once for the whole page (see listen() in dom.js), so the slots are found from what was touched.
      onclick: ({ target, clientX }) => {
        const middles = [...target.closest('.plot').querySelectorAll('.slot')].map((it) => it.getBoundingClientRect()).map((box) => Math.abs((box.left + box.right) / 2 - clientX));
        onPick(middles.indexOf(Math.min(...middles)));
      },
      onkeydown: (event) => {
        const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
        if (!step) return;
        event.preventDefault();
        onPick(Math.min(Math.max(picked + step, 0), bars.length - 1));
      } },
    bars.map((it, i) => {
      const bar = h('i', { class: `bar${it.isOpen ? ' open' : ''}` });
      bar.style.height = it.value === null ? '0' : it.value ? `max(4px, ${(it.value / most) * 100}%)` : '2px';
      return h('span', { class: `slot${picked === i ? ' picked' : ''}`, role: 'img', 'aria-label': it.said, key: it.key },
        h('span', { class: `word${edge(i)}`, 'aria-hidden': 'true' }, i === highest && h('span', null, it.words)),
        h('span', { class: 'space' }, bar), h('span', { class: `word${edge(i)}`, 'aria-hidden': 'true' }, it.tick && h('span', null, it.tick)));
    })));
}
