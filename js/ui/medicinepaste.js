/** A list as text, read and then gone through one by one: each is in the fields, is held against its box, and only then is it saved. As in the Android app (ui/medicines/PastePage.kt). */
import { h } from './dom.js';
import { pill } from './bits.js';
import { openSheet, tell } from './shell.js';
import { openMedicineEditor } from './medicineeditor.js';
import { book } from './medicinetaking.js';
import { folds, quiet, top } from './medicineparts.js';
import { PASTE_EXAMPLE, readMedicineList } from '../medicinelist.js';
import { draftFrom } from '../medicinedraft.js';

const low = (name) => name.trim().toLowerCase();

export function openPaste() {
  let text = '';
  /** Those saved from this list, by the name in it: the next may start after one of them. */
  const saved = new Map();
  const fold = folds(() => sheet.draw());

  function goThrough(all, at) {
    const one = all[at];
    if (!one) return at < 0 ? undefined : sheet.close();
    const { medicines } = book().read;
    const known = new Map([...medicines.map((it) => [low(it.name), it.id]), ...saved]);
    const unknown = [one.after, ...Object.keys(one.apart)].filter((it) => it && !known.has(low(it)));
    const notes = [
      one.notRead.length > 0 && `Not understood, so look at the box: ${one.notRead.join('; ')}`, unknown.length > 0 && `Not on the list yet: ${unknown.join(', ')}. Add that one first, then change this one.`,
      medicines.some((it) => low(it.name) === low(one.name)) && `There is already one called ${one.name}.`,
    ].filter(Boolean);
    openMedicineEditor({ draft: draftFrom(one, known), title: `${at + 1} of ${all.length}`, note: notes.join('\n') || null, onSkip: () => goThrough(all, at + 1), onBack: () => goThrough(all, at - 1), onSaved: (medicine) => { saved.set(low(one.name), medicine.id); goThrough(all, at + 1); } });
  }
  async function paste() {
    try { text = (await navigator.clipboard.readText()) || text; sheet.draw(); } catch { tell('Nothing could be pasted. Hold your finger on the box below, then tap Paste.'); }
  }
  const sheet = openSheet('Paste a list', () => {
    const all = readMedicineList(text, Date.now());
    return [
      top('Paste a list', { onBack: () => sheet.close() }),
      h('div', { class: 'body medicines' }, h('p', null, 'Nothing is saved until you have held each one against its box.'), pill('Paste', paste, { icon: 'clipboard-paste' }),
        h('label', { class: 'labelled' }, h('span', null, 'The list'), h('textarea', { class: 'field', rows: 6, value: text, autocomplete: 'off', spellcheck: 'false', autocorrect: 'off', oninput: (e) => { text = e.target.value; sheet.draw(); } })),
        fold('How it is written', 'An empty line between two medicines', () => [h('p', { class: 'as-typed' }, PASTE_EXAMPLE), quiet('Only the name has to be there. What can’t be read is shown, so that nothing is lost. The medicines in this example don’t exist.')])),
      h('div', { class: 'foot' }, pill(!all.length ? 'Go through them' : all.length === 1 ? 'Look at the one medicine' : `Go through all ${all.length}, one by one`, () => goThrough(all, 0), { main: true, disabled: !all.length })),
    ];
  }, { whole: true, tells: true });
}
