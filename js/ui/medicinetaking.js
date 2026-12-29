/** Doing something about a medicine from any of its pages, and saying what became of it. Logging that one was taken: if there is anything to say first, that is a question, and nothing is
 * logged until it is answered. As in the Android app (ui/medicines/Taking.kt). */
import { h } from './dom.js';
import { pill } from './bits.js';
import { app, openSheet, refresh, tell } from './shell.js';
import { nice } from './medicineparts.js';
import { NotSaved } from '../log.js';
import { MedicineBook } from '../medicinebook.js';
import { atWhen } from '../medicinewords.js';

let made = null;
export const book = () => (made?.log === app.log ? made.book : (made = { log: app.log, book: new MedicineBook(app.log) }).book);

const NOT_YOURS = 'Only someone who can change everything can change a medicine';

/** Does [work], says [words] and offers the way back, or [otherwise] if nothing was done. Resolves to whether it was. */
export async function change(work, words, otherwise = null) {
  try {
    const undo = await work;
    if (undo) tell(words, { undo: () => book().undo(undo) });
    else tell(otherwise ?? (book().mayChange ? 'It has been changed on another phone. Look again.' : NOT_YOURS));
    return Boolean(undo);
  } catch (error) {
    tell(error instanceof NotSaved ? error.message : 'That couldn’t be saved. Please try again.', { trouble: true });
    return false;
  }
}

/** The medicine a tap is being looked into. The other phones are asked before anything is logged, and a second tap meanwhile does nothing: two by a shaky thumb are one. */
let looking = null;
export const isLooking = (id = null) => (id === null ? looking !== null : looking === id);
export const lookingLine = (id) => looking === id && h('p', { class: 'muted small', role: 'status', key: 'looking' }, 'Looking whether another phone has logged it');

/** [medicine] is taken, for [slot] of its set times, if any. Resolves once it is logged, or asked about. */
export async function take(medicine, slot, at = null) {
  if (looking !== null) return;
  looking = medicine.id;
  refresh();
  const when = at ?? Date.now();
  let before;
  try { before = await book().before(medicine.id, slot, when); } finally { looking = null; refresh(); }
  if (!before) return tell(`${medicine.name} isn’t on the list any more`);
  if (!before.words.length) return log(medicine, slot, when);
  question(medicine, slot, when, before);
}
const log = (medicine, slot, at) => change(book().log(medicine.id, slot, true, at), `${medicine.name}: taken ${atWhen(at, Date.now())}`);

function question(medicine, slot, at, { words, already }) {
  openSheet(medicine.name, (sheet) => [
    h('div', { class: 'body' }, h('h2', { class: 'title' }, medicine.name), h('div', { class: 'stack', role: 'alert' }, words.map((it) => h('p', { key: it }, nice(it)))), h('p', { class: 'muted small' }, 'If you aren’t sure, ask a pharmacist or ring 111.')),
    h('div', { class: 'foot' }, pill('Don’t log it', () => sheet.close()), pill(already ? 'Log it once more' : 'Log it as taken', () => { sheet.close(); log(medicine, slot, at); })),
  ]);
}

export const skip = (medicine, slot) => change(book().log(medicine.id, slot, false), `${medicine.name}: skipped`);
export const takeAway = (dose) => change(book().takeAway(dose), 'Taken away from the list', book().mayTakeBack(dose) ? null : 'Only whoever logged it, or a parent, can take it away');
