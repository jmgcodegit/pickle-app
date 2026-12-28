/** The two buttons that need a word more: how much was in the bottle, and what the note says. */
import { h } from './dom.js';
import { icon } from './pictures.js';
import { choices, pictureOfMilk, pill } from './bits.js';
import { app, carryOut, openSheet, perform } from './shell.js';
import { askChange } from './questions.js';
import { MILKS, amountStep, label, ml, usualBottle } from '../domain.js';

export const plain = (amount) => (amount === null ? '' : ml(amount).replace(' ml', ''));

/** "Amount": − 30 ml +, and the usual ones. Shared with the editor. */
export function amountFields(amount, set) {
  const typed = (event) => {
    const field = event.target;
    const clean = field.value.replace(',', '.').replace(/[^\d.]/g, '').replace(/(\..*)\./g, '$1').slice(0, 5);
    if (field.value !== clean) field.value = clean;
    set(parseFloat(clean) > 0 ? parseFloat(clean) : null);
  };
  const step = (up) => { document.activeElement?.blur(); set(Math.max((amount ?? 0) + (up ? 1 : -1) * amountStep(amount ?? 0, up), 0.5)); };
  return h('div', { class: 'section' }, h('div', { class: 'name' }, 'Amount in ml'),
    h('div', { class: 'time-row' },
      h('button', { class: 'step', 'aria-label': 'Less', disabled: (amount ?? 0) <= 0.5, onclick: () => step(false) }, '−'),
      h('input', { class: 'field amount', inputmode: 'decimal', autocomplete: 'off', 'aria-label': 'Amount in millilitres', value: plain(amount), placeholder: '–', oninput: typed }),
      h('button', { class: 'step', 'aria-label': 'More', onclick: () => step(true) }, '+')),
    choices('Usual amounts', [5, 15, 30, 60, 90].map((it) => [it, plain(it), ml(it)]), amount, (it) => { document.activeElement?.blur(); set(it); }));
}

export const milkChoice = (milk, set) => h('div', { class: 'section' }, h('div', { class: 'name' }, 'Milk'), choices('Milk', MILKS.map((it) => [it, h('span', { class: 'with-icon' }, icon(...pictureOfMilk(it)), label(it)), label(it)]), milk, set, { wrap: true }));

export function openBottle() {
  let { milk, amountMl } = usualBottle(app.log.entries);
  const sheet = openSheet('Bottle', () => [
    h('div', { class: 'body' }, h('div', { class: 'head' }, icon('milk', 'bottle'), h('h2', { class: 'title' }, 'Bottle')),
      amountFields(amountMl, (it) => { amountMl = it; sheet.draw(); }), milkChoice(milk, (it) => { milk = it; sheet.draw(); })),
    h('div', { class: 'foot' }, pill(amountMl === null ? 'Save without an amount' : `Save ${ml(amountMl)}`, () => { sheet.close(); perform({ type: 'logBottle', amountMl, milk }); }, { main: true })),
  ], { saves: true });
}

export function openNote() {
  let text = '';
  let leaving = false;
  let isQuestion = false;
  const save = () => { sheet.close(); if (isQuestion) carryOut(askChange(text)); else perform({ type: 'logNote', text }); };
  const sheet = openSheet('Note', () => [
    h('div', { class: 'body' }, h('div', { class: 'head' }, icon('notebook-pen', 'note'), h('h2', { class: 'title' }, 'Note')),
      h('textarea', { class: 'field', rows: 4, autocapitalize: 'sentences', 'aria-label': 'Note', placeholder: isQuestion ? 'What do you want to ask?' : 'Temperature, weight, anything at all', value: text, oninput: (e) => { text = e.target.value; leaving = false; sheet.draw(); } }),
      h('button', { class: 'choice note-kind', 'aria-pressed': String(isQuestion), 'aria-label': 'Question to ask at the next visit', onclick: () => { isQuestion = !isQuestion; sheet.draw(); sheet.dialog.querySelector('textarea').focus(); } }, icon('circle-question-mark', null, 'small'), 'Question')),
    h('div', { class: 'foot' }, leaving && h('p', { class: 'strong', role: 'alert' }, 'Save this before closing?'),
      h('div', { class: 'row' }, leaving && pill('Discard', () => sheet.close()), pill(text.trim() ? 'Save' : 'Write something first', save, { main: Boolean(text.trim()), disabled: !text.trim(), wide: true }))),
  ], { saves: true, onAway: () => { if (!text.trim() || leaving) return true; leaving = true; return false; } });
  sheet.dialog.querySelector('textarea').focus();
}
