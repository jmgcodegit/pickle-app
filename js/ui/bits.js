/** The small parts every screen is made of. */
import { h } from './dom.js';
import { icon } from './pictures.js';

export const pill = (words, onclick, { icon: picture = null, main = false, quiet = false, tint = null, disabled = false, wide = false, label = null } = {}) =>
  h('button', { class: ['pill', main && 'main', quiet && 'quiet', wide && 'wide'].filter(Boolean).join(' '), onclick, disabled, 'aria-label': label }, picture && icon(picture, tint), words);

/** A button that is only words, inside a message. */
export const action = (words, onclick) => h('button', { class: 'action', onclick }, words);

/** One of a few: [[value, words], ...]. */
export const choices = (name, options, chosen, onChoose, { wrap = false } = {}) =>
  h('div', { class: wrap ? 'wrap' : 'row', role: 'radiogroup', 'aria-label': name }, options.map(([value, words, said]) =>
    h('button', { class: 'choice', role: 'radio', 'aria-checked': String(value === chosen), 'aria-label': said, onclick: () => onChoose(value) }, words)));

const PICTURES = { BREAST: ['baby', 'feed'], BOTTLE: ['milk', 'bottle'], SLEEP: ['moon', 'sleep'], NAPPY: ['droplet', 'wet'], NOTE: ['notebook-pen', 'note'] };
export const pictureOf = (entry) => (entry.dirty ? ['dirty', 'dirty'] : PICTURES[entry.kind]);

export function badge(entry) {
  const [picture, tint] = pictureOf(entry);
  if (entry.wet && entry.dirty) return h('span', { class: 'badge both is-dirty', key: 'both' }, icon('droplet', 'wet'), icon('dirty'));
  return h('span', { class: `badge is-${tint}`, key: picture }, icon(picture));
}

/** Large digits with smaller units: the number is what you squint at. */
export const bigDuration = (words) => words.split(/([a-z]+)/).filter(Boolean).map((it) => (/[a-z]/.test(it) ? h('small', null, it) : it));
