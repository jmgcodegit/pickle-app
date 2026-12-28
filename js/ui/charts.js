/** Small charts with a bar for each day. A finger anywhere on one picks the nearest day; VoiceOver reads each bar, and the arrow keys go from one to the next. */
import { h } from './dom.js';
import { icon } from './pictures.js';
import { widthInside } from './shell.js';
import { room } from './size.js';

/** A clock, for the time between feeds; the rest are in pictures.js. */
export const sign = (name, tint, size) => (name !== 'clock' ? icon(name, tint, size)
  : h('svg', { class: ['icon', tint && `is-${tint}`, size].filter(Boolean).join(' '), viewBox: '0 0 24 24', 'aria-hidden': 'true' }, h('path', { d: 'M2 12a10 10 0 1 0 20 0a10 10 0 1 0 -20 0' }), h('path', { d: 'M12 6v6l4 2' })));

/** The number above a bar, as short as it goes: "9", "2:50" for 2h 50m, "55" for 55 ml. What it counts stands in the heading. */
export function brief(words) {
  const time = /^(?:(\d+)h)?\s*(?:(\d+)m)?$/.exec(words);
  if (time && words) return `${time[1] ?? 0}:${(time[2] ?? '0').padStart(2, '0')}`;
  return words.replace(/\s*ml$/, '');
}

const pen = document.createElement('canvas').getContext('2d');
/**
 * The bars whose number is shown: the chosen one, the highest and the last if they don't touch, and between them as many as fit, evenly.
 * [edge] says which grow inwards from their bar's own edge.
 */
function numbered(numbers, picked, highest, edge) {
  const root = parseFloat(getComputedStyle(document.documentElement).fontSize);
  pen.font = `600 ${root * .706}px Atkinson, system-ui, sans-serif`;
  const slot = (room() ? widthInside('.plot', 340) : Math.min(document.getElementById('page')?.clientWidth ?? 428, 40 * root) - 80) / numbers.length;
  const boxes = numbers.map((it, i) => {
    const width = pen.measureText((it ?? '').replace(/\d/g, '0')).width + 2;
    const left = edge(i).includes('first') ? i * slot : edge(i).includes('last') ? (i + 1) * slot - width : (i + .5) * slot - width / 2;
    return [left, left + width];
  });
  const step = Math.max(1, Math.ceil((Math.max(...boxes.map(([left, right]) => right - left)) + 2) / slot));
  const last = numbers.length - 1;
  const shown = [];
  for (const i of [picked, highest, last, ...numbers.map((_, i) => last - i).filter((i) => (last - i) % step === 0), ...numbers.keys()]) {
    if (numbers[i] != null && !shown.includes(i) && shown.every((it) => boxes[i][1] + 2 <= boxes[it][0] || boxes[it][1] + 2 <= boxes[i][0])) shown.push(i);
  }
  return new Set(shown);
}

/** What the dashed line or the band in a chart is. */
export const guideKey = (words, isBand = false) => h('p', { class: 'guide-key muted small' }, h('i', { class: isBand ? 'band' : null }), h('span', null, words));

/**
 * What the guidance says for the day of a bar, as { low, high } or null: a band behind the bars with its edges over them, or a single dashed line. On a bar a line would be lost, so
 * there it is cut out of it.
 */
function level(it, bar, share) {
  if (!it) return [];
  const put = (name, style) => { const node = h('i', { class: name }); Object.assign(node.style, style); return node; };
  const isBand = it.high !== null;
  return [
    isBand && put('band', { bottom: share(it.low), height: `calc(${share(it.high)} - ${share(it.low)})` }),
    ...[it.low, ...(isBand ? [it.high] : [])].flatMap((value) => [put(`level${isBand ? '' : ' alone'}${bar.isOpen ? ' over' : ''}`, { bottom: share(value) }), !bar.isOpen && bar.value > value && put(`level cut${isBand ? '' : ' alone'}`, { bottom: share(value) })]),
  ].filter(Boolean);
}

/**
 * [bars] are [{ key, value: number|null, words, tick, said, isOpen }]: a null has nothing to show, an open one is not over yet. Each says its number if there is room.
 * `level` of a bar is what the guidance says for its day. [below] are more lines under the chart.
 * [reading] stands beside the title: [which, how much] of the [picked] one. [onPick] is given an index.
 */
export function barChart({ id, title, picture, tint, bars, reading, picked, onPick, about, below = null }) {
  const top = Math.max(...bars.map((it) => it.value ?? 0));
  // What the guide says has to fit in as well.
  const most = Math.max(top, ...bars.map((it) => it.level?.high ?? it.level?.low ?? 0));
  const share = (value) => `${most ? (value / most) * 100 : 0}%`;
  const highest = top > 0 ? bars.findIndex((it) => it.value === top) : -1;
  const numbers = bars.map((it) => (it.value === null || it.value === undefined ? null : brief(it.words)));
  /** Near an edge a word grows inwards. */
  const edge = (i) => (bars.length < 10 ? '' : i < bars.length * 0.12 ? ' first' : i >= bars.length * 0.88 ? ' last' : '');
  const shown = numbered(numbers, picked, highest, edge);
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
      bar.style.height = it.value === null ? '0' : it.value ? `max(4px, ${share(it.value)})` : '2px';
      return h('span', { class: `slot${picked === i ? ' picked' : ''}`, role: 'img', 'aria-label': it.said, key: it.key },
        h('span', { class: `word number${edge(i)}`, 'aria-hidden': 'true' }, shown.has(i) && h('span', null, numbers[i])),
        h('span', { class: 'space' }, level(it.level, it, share), bar), h('span', { class: `word${edge(i)}`, 'aria-hidden': 'true' }, it.tick && h('span', null, it.tick)));
    })), below);
}
