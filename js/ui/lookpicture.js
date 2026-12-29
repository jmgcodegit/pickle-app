/** Draws a medicine's picture, on a tile of its own colour, faint, so that the colour is seen before the shape is. Its colours are in css/medicines.css. */
import { h } from './dom.js';
import { LOOK_ART } from '../medicineart.js';

/** Says nothing by itself: the medicine's name is always beside it. [size]: '', 'small' or 'large'. @param {import('../medicinelooks.js').Look} look */
export const lookPicture = ({ picture, colour }, size = '') => h('svg', { class: `look in-${colour} ${size}`.trim(), key: `look ${picture}`, viewBox: '0 0 64 64', 'aria-hidden': 'true' }, LOOK_ART[picture].shapes.map((shape) => {
  const [, ink, opacity, width, cap, d] = /^(\S+) (\S+) ([\d.]+)(r?) (.*)$/.exec(shape);
  return h('path', { d, class: `${width === '0' ? 'fill' : 'line'} ink-${ink}`, opacity: opacity === '1' ? null : opacity, 'stroke-width': width === '0' ? null : width, 'stroke-linecap': cap && 'round' });
}));
