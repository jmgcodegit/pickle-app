/**
 * Something was ticked off. In a round tick box: the circle fills, the tick draws itself, and nothing of it is outside of that circle. With a big button: the tick comes up where the finger was, and a few hearts
 * and stars fly out. With the last of it the elephant comes up and says so.
 * What flies lies on top of the page in a layer of its own, which nothing redraws, takes no tap from anything, and is gone within a second or two. Nothing waits for it, and nothing of
 * it is kept, counted or sent. css/celebrate.css moves it. Calmer at night and in Ember, and nothing moves at all for whoever wants less motion: then the tick is simply there.
 */
import { h } from './dom.js';
import { elephant, icon } from './pictures.js';

const HOUR = 3_600_000;
/** What there is to say with the last of it. */
export const ALL_DONE = 'All done for today. Lovely work.';
export const ALL_TAKEN = 'All taken for now.';

const isStill = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
function isCalm() {
  const hour = new Date().getHours();
  return hour >= 22 || hour < 7 || document.documentElement.dataset.colours === 'ember';
}

let tapped = null;
document.addEventListener('click', ({ target, detail, clientX, clientY }) => {
  const button = target.closest?.('button') ?? null;
  // With a key, or from a screen reader, there is no finger: then it is the middle of the button.
  tapped = button && { button, finger: detail > 0 && (clientX || clientY) ? { x: clientX, y: clientY } : middleOf(button) };
}, true);

function middleOf(node) {
  const { left, top, width, height } = node.getBoundingClientRect();
  return { x: left + width / 2, y: top + height / 2 };
}
/** Call it while a tap is being answered, and give it to [celebrate] once what was asked for is done. Null where a circle was ticked: that is seen in the circle (see [fill]) and nowhere else. */
export const here = () => (tapped?.button.isConnected && tapped.button.getAttribute('role') !== 'checkbox' ? tapped.finger : null);

/** [spot]: from [here]. [all]: what to say if that was the last of it. */
export function celebrate(spot, all = null) {
  if (isStill() || document.hidden) return;
  // The page has to be drawn with it first.
  requestAnimationFrame(() => {
    const calm = isCalm();
    if (spot) burst(spot, calm);
    if (all && !calm) beProud(all);
  });
}

// In the circle

/** As long as css/celebrate.css takes, and a little for the page to be drawn. */
const FILLS = 1200;
const filling = new Map();

/** The circle of [key] is about to be ticked, here and now. Call it before that is done, or it would be ticked for a moment without this. */
export function fill(key) {
  const now = Date.now();
  for (const [other, { at }] of filling) if (Math.abs(now - at) > FILLS) filling.delete(other);
  if (!isStill()) filling.set(key, { at: now, calm: isCalm() });
}
/** It couldn't be done. */
export const drop = (key) => filling.delete(key);

/**
 * The circle that is ticked. Just after [fill] of its [key] it fills from the middle, the tick draws itself and springs a little, small sparks run to the edge, and it is the usual one again. All of that is
 * part of the picture and cut off at its ring, so it moves with the page and is only seen where the circle is seen.
 */
export function tickCircle(done, key, { tint = 'muted', size = null } = {}) {
  const now = done && filling.get(key);
  if (!now || Math.abs(Date.now() - now.at) > FILLS) return icon(done ? 'circle-check' : 'circle', done ? 'accent' : tint, size);
  const node = icon('circle-check', 'accent', `${size ?? ''} fills${now.calm ? ' calmly' : ''}`.trim());
  const [, tick] = node.childNodes;
  tick.setAttribute('pathLength', 1);
  // The tick last, over all of it.
  tick.before(h('circle', { class: 'filling', cx: 12, cy: 12, r: 11 }), h('circle', { class: 'runs', cx: 12, cy: 12, r: 10 }), ...Array.from({ length: now.calm ? 4 : 8 }, (_, n) => h('circle', { class: `spark at-${n}`, cx: 12, cy: 12, r: n % 2 ? 0.7 : 1 })));
  return node;
}

// What flies

const some = (from, to) => from + Math.random() * (to - from);
const px = (points) => `${Math.round(points * 10) / 10}px`;
/** The page's own rules forbid style="…", but not this. */
function put(node, values) {
  for (const [name, value] of Object.entries(values)) node.style.setProperty(name, value);
  return node;
}

/** One heart, star or ember. It goes out by itself, falls by itself and turns by itself, so that no two of them ever do the same. */
const piece = (n, calm, more) => {
  const shape = calm || n % 5 === 4 ? h('span', { class: 'dot' }) : icon(n % 2 ? 'star' : 'heart');
  return put(h('span', { class: `piece of-${n % 5}` }, h('span', null, shape)), more);
};

/** On top of everything, also of a window that is open. Each has its own, so that a second one doesn't cut the first short. */
function layer(name, lasts, ...inside) {
  const node = h('div', { class: `cheer ${name}`, popover: 'manual' }, inside);
  document.body.append(node);
  node.showPopover?.();
  setTimeout(() => node.remove(), lasts);
  return node;
}

function burst({ x, y }, calm) {
  const count = calm ? 7 : 13;
  const reach = calm ? [20, 44] : [44, 88];
  const begin = Math.random();
  const pieces = Array.from({ length: count }, (_, n) => {
    // Evenly around, and then each a little differently, or it would look like a wheel.
    const angle = ((n + begin + some(-0.3, 0.3)) / count) * 2 * Math.PI;
    const far = some(...reach);
    const across = Math.cos(angle) * far;
    // By the edge of the screen half of them would never be seen.
    const seen = x + across < 8 || x + across > innerWidth - 8 ? -across * some(0.4, 1.15) : across;
    return piece(n, calm, {
      '--x': px(seen), '--y': px(Math.sin(angle) * far - (calm ? 12 : 8)), '--fall': px(calm ? -some(6, 16) : some(12, 30)), '--turn': `${Math.round(some(-190, 190))}deg`,
      '--size': px(calm ? some(3, 6) : some(9, 18)), '--wait': `${Math.round(some(70, 170))}ms`, '--time': `${Math.round(calm ? some(620, 860) : some(480, 700))}ms`,
    });
  });
  const tick = h('svg', { class: 'ticked', viewBox: '0 0 24 24' }, h('circle', { cx: 12, cy: 12, r: 11 }), h('path', { d: 'M7.6 12.4l3 3L16.6 9', pathLength: 1 }));
  put(layer(calm ? 'calm' : 'gay', 1200, h('div', { class: 'spot', 'aria-hidden': 'true' }, h('span', { class: 'ring' }), pieces, tick)), { '--at-x': px(x), '--at-y': px(y), '--circle': '35px' });
}

// The last of it

let proudAt = -Infinity;
let hushedUntil = 0;
let leave = () => {};

/** While a feed is being stopped there is something else to look at. */
export function hush() { hushedUntil = Date.now() + 8_000; leave(); }

/** Where a thing comes to rest, also while it is still on its way there. */
function restingTop(node) {
  const { transform } = getComputedStyle(node);
  return node.getBoundingClientRect().top - (transform && transform !== 'none' ? new DOMMatrix(transform).f : 0);
}

/** She stands on whatever is lowest: the message with Undo in it, which she never covers, the buttons at the foot, or the bar. */
function ground() {
  const front = [...document.querySelectorAll('dialog[open]')].at(-1);
  const pane = (front?.querySelector('.sheet') ?? document.getElementById('page')).getBoundingClientRect();
  const under = [...(front ?? document).querySelectorAll('.banner, .foot')].filter((it) => it.offsetHeight).sort((a, b) => restingTop(a) - restingTop(b))[0];
  const over = under?.matches('.banner') ? under.getBoundingClientRect() : pane;
  return { bottom: innerHeight - Math.min(under ? restingTop(under) : Infinity, pane.bottom), left: over.left, width: over.width };
}

function beProud(words) {
  const now = Date.now();
  // Once an hour at most, or it would wear off. If the clock was put back, that is no reason to be silent all day.
  if (now < hushedUntil || Math.abs(now - proudAt) < HOUR) return;
  proudAt = now;
  leave();
  const { bottom, left, width } = ground();
  const shower = Array.from({ length: 24 }, (_, n) => piece(n, false, {
    '--x': px(some(-0.34, 0.62) * Math.min(width, 520)), '--up': px(-some(70, 220)), '--turn': `${Math.round(some(-320, 320))}deg`, '--size': px(some(10, 22)), '--wait': `${Math.round(some(260, 760))}ms`, '--time': `${Math.round(some(1000, 1500))}ms`,
  }));
  const said = h('p', { role: 'status' });
  const node = put(layer('proud', 2700, h('div', { class: 'stage' }, h('div', { class: 'her', 'aria-hidden': 'true' }, elephant('feeding', 'large')), h('div', { class: 'shower', 'aria-hidden': 'true' }, shower), said)),
    { '--ground': px(bottom), '--left': px(left), '--width': px(width) });
  // Read aloud only if it comes into a place that is there already.
  requestAnimationFrame(() => { said.textContent = words; });
  // Whatever is touched, it is that which counts now.
  const away = new AbortController();
  leave = () => { leave = () => {}; away.abort(); node.classList.add('leaving'); setTimeout(() => node.remove(), 220); };
  const mine = leave;
  for (const type of ['pointerdown', 'keydown']) addEventListener(type, mine, { capture: true, signal: away.signal });
  setTimeout(() => leave === mine && leave(), 2300);
}
