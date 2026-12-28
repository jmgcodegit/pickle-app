/** "Milk in 24 hours" on the Summary: what came by bottle, on the band of what is usual at this age and weight. Never red or green, and nothing to reach. As in the Android app
 * (ui/summary/MilkCard.kt); the numbers and words are in js/targets.js. */
import { h } from './dom.js';
import { icon } from './pictures.js';
import { foldRow, pictureOfMilk, pill } from './bits.js';
import { openGuide } from './guide.js';
import { refresh, widthInside } from './shell.js';
import { room } from './size.js';
import { sourcesRow } from './sources.js';
import { openWeight, weigh } from './weight.js';
import { label, ml } from '../domain.js';
import { KIND_NOT_SAID, besideTheBand, milkWords } from '../targets.js';
import { targetSources, targetText } from '../targetwords.js';

/** Not all there was, or not to be held against it: then the band is an outline only. */
const QUIET = ['BREAST', 'WATCHED', 'SMALL'];
let about = false;
const sources = sourcesRow(targetSources.map(({ title, url }) => [title, url]));

/** Without a birth date there is only the amount: What to expect asks for that. @param {import('../targets.js').Drunk} drunk @param {number|null} dayOfLife */
export function milkCard(drunk, dayOfLife) {
  const { shownMl, shownByMilk, isAverage, target, place, noPlace, oneFeed } = drunk;
  const said = milkWords(drunk, dayOfLife);
  const beside = besideTheBand(drunk);
  const kinds = shownByMilk.length > 1;
  const small = (text) => h('p', { class: 'muted small' }, text);
  return h('section', { class: 'card milk', key: 'milk', 'aria-label': 'Milk in 24 hours' },
    h('h2', { class: 'title' }, isAverage ? 'Milk in 24 hours, on average' : 'Milk in 24 hours'),
    h('p', { class: 'all-of-it' }, h('b', null, ml(shownMl)), h('span', { class: 'muted' }, icon('milk', 'bottle'), `By bottle${kinds || !shownByMilk.length ? '' : `, ${nameOf(shownByMilk[0].milk).toLowerCase()}`}`)),
    kinds && h('ul', { class: 'kinds' }, shownByMilk.map((it) => h('li', { key: it.milk ?? 'unsaid' }, icon(...pictureOfMilk(it.milk), 'small'), `${nameOf(it.milk)} ${it.ml} ml`))),
    target && h('div', { class: 'stack', key: 'day' }, h('h3', null, isAverage ? 'A whole day, all bottles added up' : 'The last 24 hours, all bottles added up'),
      bandBar(shownMl, target.band, QUIET.includes(noPlace)), small(`Usual total for 24 hours at this age, ${target.words}`)),
    beside && h('p', { key: 'beside' }, beside),
    oneFeed && h('div', { class: 'stack', key: 'feed' }, h('h3', null, 'One feed, on average'), bandBar(oneFeed.ml, oneFeed), small(oneFeed.words)),
    said.map((text, i) => h('p', { class: i ? 'muted small' : null, key: text }, text)),
    place === 'BELOW' && pill('When to get help', () => openGuide(true)),
    (noPlace === 'NO_WEIGHT' || target?.oldBy != null) && pill('Add a weight', () => openWeight('Weight', target?.weighing.shown, (shown) => weigh(shown, false)), { icon: 'weight' }),
    target && h('div', { class: 'about', key: 'about' }, foldRow(about, () => { about = !about; refresh(); }, h('span', { class: 'muted small' }, 'About these numbers')),
      about && h('div', { class: 'stack' }, [...new Set([targetText.notAGoal, drunk.aFeed, `${targetText.nhsLine}.`, targetText.checked].filter(Boolean))].map(small), sources())));
}

const nameOf = (milk) => (milk ? label(milk) : KIND_NOT_SAID);
const put = (node, style) => { Object.assign(node.style, style); return node; };
const bare = (amount) => ml(amount).replace(/ ml$/, '');

const pen = document.createElement('canvas').getContext('2d');
/** How wide something in a card is, and how wide a word of so many rem would be there. */
export function measure(selector = '.band-bar') {
  const root = parseFloat(getComputedStyle(document.documentElement).fontSize);
  return {
    width: room() ? widthInside(selector, 340) : Math.min(document.getElementById('page')?.clientWidth ?? 428, 40 * root + 32) - 72,
    of: (text, size, weight = 400) => { pen.font = `${weight} ${root * size}px Atkinson, system-ui, sans-serif`; return pen.measureText(text.replace(/\d/g, '0')).width; },
  };
}

/**
 * The band is told from the bar by its shape and its edges, not by its colour: taller, and behind. The middle is dashed. [quiet] is an outline only.
 * What is what stands before the bar. Under it each number is below its line, and only as far beside it as they would touch.
 */
function bandBar(amount, { low, middle = null, high }, quiet = false) {
  const end = Math.max(amount, high) * 1.08;
  const at = (value) => `${(value / end) * 100}%`;
  const { width, of } = measure();
  const labels = [['Low', low], ...(middle === null ? [] : [['Middle', middle]]), ['High', high]].map(([name, value]) => {
    const wide = Math.max(of(name, .882), of(bare(value), 1.0, 600)) + 2;
    return { name, value, wide, left: (value / end) * width - wide / 2 };
  });
  // The middle one stays where it is, if it can.
  const last = labels.length - 1;
  labels[0].left = Math.max(Math.min(labels[0].left, labels[1].left - 8 - labels[0].wide), 0);
  labels[last].left = Math.min(Math.max(labels[last].left, labels[last - 1].left + labels[last - 1].wide + 8), width - labels[last].wide);
  if (last === 2) labels[1].left = Math.max(Math.min(labels[1].left, labels[2].left - 8 - labels[1].wide), labels[0].left + labels[0].wide + 8);
  const edge = (value, name) => put(h('i', { class: `edge${name}${value < amount ? ' over' : ''}` }), { left: at(value) });
  return h('div', { class: 'band-bar', role: 'img', 'aria-label': `Had ${ml(amount)}. Usual: ${ml(low)} to ${ml(high)}${middle === null ? '' : `, middle ${ml(middle)}`}` },
    h('p', { class: 'keys' }, h('span', null, h('i', { class: 'had' }), `Had ${ml(amount)}`), h('span', null, h('i'), `Usual ${bare(low)} to ${ml(high)}`)),
    h('div', { class: 'scale' }, h('i', { class: 'track' }), !quiet && put(h('i', { class: 'band' }), { left: at(low), width: at(high - low) }), amount > 0 && put(h('i', { class: 'had' }), { width: `max(3px, ${at(amount)})` }),
      edge(low, ''), middle !== null && edge(middle, ' middle'), edge(high, '')),
    h('div', { class: 'under' }, labels.map(({ name, value, wide, left }) => put(h('span', null, h('b', null, bare(value)), name), { left: `${(left / width) * 100}%`, width: `${wide}px` }))));
}
