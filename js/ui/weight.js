/** Weights: the sheet to type one in, and the card on the Summary once there are two. As in the Android app (ui/weight/WeightSheet.kt, ui/summary/WeightCard.kt); see js/weights.js. */
import { h } from './dom.js';
import { icon } from './pictures.js';
import { choices, pill } from './bits.js';
import { openGuide } from './guide.js';
import { guideKey } from './charts.js';
import { app, carryOut, openSheet, refresh, tell } from './shell.js';
import { sourcesRow } from './sources.js';
import { measure } from './milk.js';
import { changeEntry, dayName, daysBetween, longDayName, perform } from '../domain.js';
import { allOf, birthNoteAt, isOwnNote, kilograms, kilosTyped, poundsTyped, weighingInWords, weightNote, weights } from '../weights.js';
import { weightSources } from '../targetwords.js';

/** Writes down a weight as typed, or corrects the one [atBirth] that was typed before. An ordinary note, so it is on every phone and in every backup. */
export function weigh(shown, atBirth) {
  // Whoever may only change what they add (js/rights.js) can add a weight, but not another one at birth.
  if (atBirth && app.log.rights?.mayManage === false) return tell('Only a parent can change the birth weight');
  const now = Date.now();
  const { entries, baby, me } = app.log;
  const note = weightNote(shown, atBirth);
  const { birth } = weights(entries, baby.born, now);
  const change = atBirth && birth && isOwnNote(birth) ? changeEntry(entries, birth.entry.id, (row) => ({ ...row, note }), now)
    : perform(entries, [{ type: 'logNote', text: note, at: atBirth ? birthNoteAt(entries, baby.born, now) : now }], now, { me: me?.id ?? null });
  return carryOut(change && { ...change, message: `${atBirth ? 'Birth weight' : 'Weight'} saved: ${shown}` });
}

/** For a weight as it stands in the red book, in kilograms or in pounds and ounces. [before] is what was typed last. */
export function openWeight(title, before, onSave) {
  const [, wasLb, wasOz] = /^(\d+) lb(?: (\d+) oz)?$/.exec(before ?? '') ?? [];
  let pounds = wasLb !== undefined;
  let kg = /^([\d.]+) kg$/.exec(before ?? '')?.[1] ?? '';
  let [lb, oz] = [wasLb ?? '', wasOz ?? ''];
  const typed = () => (pounds ? poundsTyped(lb, oz) : kilosTyped(kg));
  const save = () => { const { shown } = typed(); if (shown) { sheet.close(); onSave(shown); } };
  const number = (unit, value, set, mode) => h('label', { class: 'labelled', key: unit }, h('span', null, unit), h('input', { class: 'field amount', inputmode: mode, autocomplete: 'off', maxlength: 6, enterkeyhint: 'done', value,
    oninput: (e) => { set(e.target.value); sheet.draw(); }, onkeydown: (e) => e.key === 'Enter' && save() }));
  const focus = () => sheet.dialog.querySelector('input').focus();
  const sheet = openSheet(title, () => {
    const { shown, problem } = typed();
    return [
      h('div', { class: 'body' }, h('div', { class: 'head' }, icon('weight', 'wet'), h('h2', { class: 'title' }, title)),
        choices('Unit', [[false, 'kg'], [true, 'lb and oz']], pounds, (it) => { pounds = it; sheet.draw(); focus(); }),
        h('div', { class: 'row', key: pounds ? 'pounds' : 'kilos' }, pounds ? [number('lb', lb, (it) => { lb = it; }, 'numeric'), number('oz', oz, (it) => { oz = it; }, 'numeric')] : number('kg', kg, (it) => { kg = it; }, 'decimal')),
        // Always there, so that nothing jumps under a thumb.
        h('p', { class: `small typed${problem ? ' accent' : ' muted'}`, role: 'status' }, problem ?? (pounds ? '' : 'Such as 3.42'))),
      h('div', { class: 'foot' }, h('div', { class: 'row' }, pill('Cancel', () => sheet.close()), pill(shown ? `Save ${shown}` : 'Save', save, { main: Boolean(shown), disabled: !shown, wide: true }))),
    ];
  }, { saves: true });
  focus();
}

// ---- The card ----

const sources = sourcesRow(weightSources.map(({ title, url }) => [title, url]));
/** The weight whose number stands above the line, by its day. Null is the last. */
let picked = null;

/** Once there are two weights: how they went, and what is said about that at this age. */
export const weightCard = (known, words) => h('section', { class: 'card weights', key: 'weights', 'aria-label': 'Weight' },
  h('h2', { class: 'title' }, 'Weight'), chart(known), known.birth && guideKey(`Birth weight, ${weighingInWords(known.birth)}`),
  h('div', null, words.change.map((it) => h('p', { class: 'strong', key: it }, it))),
  words.about.map((it, i) => h('p', { class: i || !words.level ? 'muted small' : null, key: it }, it)),
  words.level > 0 && pill('When to get help', () => openGuide(true)), sources());

const nameOf = (it, spoken = false) => (it.atBirth ? 'Birth weight' : spoken ? longDayName(it.day) : dayName(it.day));

/** Days apart are drawn apart, and the scale is only as wide as it has to be: a loss of 100 g has to be seen. */
function chart(known) {
  const all = allOf(known);
  const last = all.length - 1;
  const found = all.findIndex((it) => it.day === picked);
  const at = found < 0 ? last : found;
  const { width, of } = measure('.weighed');
  const line = parseFloat(getComputedStyle(document.documentElement).fontSize) * .706 * 1.4;
  const height = 96 + 2 * line;
  const [edge, top, base] = [8, line + 8, height - line - 4];
  const days = Math.max(daysBetween(all[0].day, all[last].day), 1);
  const x = (i) => edge + ((width - edge * 2) * daysBetween(all[0].day, all[i].day)) / days;
  const least = Math.min(...all.map((it) => it.grams));
  // At least 200 g from top to bottom, or 20 g would look like a cliff.
  const range = Math.max(Math.max(...all.map((it) => it.grams)) - least, 200);
  const y = (grams) => base - 14 - ((grams - least) / range) * (base - top - 20);
  const born = known.birth && y(known.birth.grams);
  const taken = [];
  const numbers = [...new Set([at, last, 0, all.findIndex((it) => it.grams === least)])].flatMap((i) => {
    const text = kilograms(all[i].grams).replace(' kg', '');
    const wide = of(text, .706, i === at ? 600 : 400) + 2;
    const left = Math.min(Math.max(x(i) - wide / 2, 0), width - wide);
    if (taken.some(([from, to]) => left < to + edge && from < left + wide + edge)) return [];
    taken.push([left, left + wide]);
    const above = y(all[i].grams) - 8 - line;
    // Under its dot, if the line for the weight at birth would go through it.
    const isCrossed = born !== null && !all[i].atBirth && born >= above - 2 && born <= above + line + 2;
    return [h('text', { class: i === at ? 'chosen' : null, x: left, y: (isCrossed ? y(all[i].grams) + 7 : above) + line * .75 }, text)];
  });
  const pick = (i) => { picked = i === last ? null : all[i].day; refresh(); };
  return h('div', { class: 'chart' },
    h('div', { class: 'heading' }, icon('weight', 'wet', 'small'), h('h3', null, nameOf(all[at])), h('p', { class: 'reading' }, h('b', null, weighingInWords(all[at])))),
    h('div', { class: 'plot weighed', role: 'group', tabindex: '0', 'aria-label': 'Each weight',
      onclick: ({ target, clientX }) => { const box = target.closest('.plot').getBoundingClientRect(); const to = ((clientX - box.left) / box.width) * width; const far = all.map((_, i) => Math.abs(x(i) - to)); pick(far.indexOf(Math.min(...far))); },
      onkeydown: (event) => { const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key]; if (!step) return; event.preventDefault(); pick(Math.min(Math.max(at + step, 0), last)); } },
    all.map((it) => h('span', { class: 'said', role: 'img', 'aria-label': `${nameOf(it, true)}: ${weighingInWords(it)}`, key: it.day })),
    h('svg', { viewBox: `0 0 ${width} ${height}`, 'aria-hidden': 'true', key: 'drawn' },
      h('line', { class: 'floor', x1: 0, x2: width, y1: base, y2: base }), born !== null && h('line', { class: 'born', x1: 0, x2: width, y1: born, y2: born }),
      h('path', { class: 'way', d: all.map((it, i) => `${i ? 'L' : 'M'}${x(i)} ${y(it.grams)}`).join('') }),
      all.map((it, i) => h('circle', { class: i === at ? 'chosen' : null, cx: x(i), cy: y(it.grams), r: 6 })), numbers,
      h('text', { x: 0, y: height - line * .25 }, all[0].atBirth ? 'Birth' : dayName(all[0].day).slice(4)), h('text', { x: width, y: height - line * .25, 'text-anchor': 'end' }, dayName(all[last].day).slice(4)))));
}
