/** The small parts every screen is made of. */
import { h } from './dom.js';
import { icon } from './pictures.js';
import { pictureOfMarked } from './marked.js';
import { STOOLS, isRareStool, label } from '../domain.js';

export const pill = (words, onclick, { icon: picture = null, main = false, quiet = false, tint = null, disabled = false, wide = false, label = null } = {}) =>
  h('button', { class: ['pill', main && 'main', quiet && 'quiet', wide && 'wide'].filter(Boolean).join(' '), onclick, disabled, 'aria-label': label }, picture && icon(picture, tint), words);

/** A button that is only words, inside a message. */
export const action = (words, onclick) => h('button', { class: 'action', onclick }, words);

/** The row that opens and closes what is under it, inside a `.fold` or `.sources`. */
export const foldRow = (open, onclick, ...words) => h('button', { class: 'fold-row', 'aria-expanded': String(open), onclick }, words, icon('chevron-right', 'muted', open ? 'turned' : ''));

/** One of a few: [[value, words], ...]. */
export const choices = (name, options, chosen, onChoose, { wrap = false } = {}) =>
  h('div', { class: wrap ? 'wrap' : 'row', role: 'radiogroup', 'aria-label': name }, options.map(([value, words, said]) =>
    h('button', { class: 'choice', role: 'radio', 'aria-checked': String(value === chosen), 'aria-label': said, onclick: () => onChoose(value) }, words)));

/** One thing that is on or off, with a line about it. */
export const switchRow = (words, about, on, onChange, disabled = false, picture = null) => h('button', { class: 'switch-row', key: words, role: 'switch', 'aria-checked': String(on), disabled, onclick: () => onChange(!on) },
  picture, h('span', { class: 'says' }, h('span', { class: 'line' }, words), about && h('span', { class: 'muted small line' }, about)), h('span', { class: 'switch', 'aria-hidden': 'true' }));

/** The colours of a poo. The rare one is behind "Other", which [others] says was tapped and [more] is for. */
export function stoolChoices(chosen, others, set, more) {
  const all = others || isRareStool(chosen);
  return h('div', { class: 'wrap', role: 'group', 'aria-label': 'Colour' },
    STOOLS.filter((it) => all || !isRareStool(it)).map((it) => h('button', { class: 'choice', key: it, 'aria-pressed': String(it === chosen), onclick: () => set(it === chosen ? null : it) }, label(it))),
    !all && h('button', { class: 'choice', key: 'other', onclick: more }, 'Other'));
}

const PICTURES = { BREAST: ['baby', 'feed'], BOTTLE: ['milk', 'bottle'], SLEEP: ['moon', 'sleep'], NAPPY: ['droplet', 'wet'], NOTE: ['notebook-pen', 'note'] };
/** Told apart by shape. Colostrum, and what nobody said, stay a plain bottle. */
const MILKS = { EXPRESSED: ['bottle-heart', 'bottle'], FORMULA: ['scoop', 'bottle'] };
export const pictureOfMilk = (milk) => MILKS[milk] ?? PICTURES.BOTTLE;
export const pictureOf = (entry) => (entry.dirty ? ['dirty', 'dirty'] : entry.kind === 'BOTTLE' ? pictureOfMilk(entry.milk) : pictureOfMarked(entry) ?? PICTURES[entry.kind]);

export function badge(entry) {
  const [picture, tint] = pictureOf(entry);
  if (entry.wet && entry.dirty) return h('span', { class: 'badge both is-dirty', key: 'both' }, icon('droplet', 'wet'), icon('dirty'));
  return h('span', { class: `badge is-${tint}`, key: picture }, icon(picture));
}

/** Large digits with smaller units: the number is what you squint at. */
export const bigDuration = (words) => words.split(/([a-z]+)/).filter(Boolean).map((it) => (/[a-z]/.test(it) ? h('small', null, it) : it));
