/** The picture of a medicine, and the page where another is chosen for it. As in the Android app (ui/medicines/LookPage.kt). js/medicinelooks.js says which one each has. */
import { h } from './dom.js';
import { pill } from './bits.js';
import { openSheet } from './shell.js';
import { book, change } from './medicinetaking.js';
import { heading, quiet, top, upper } from './medicineparts.js';
import { LOOK_ART, LOOK_COLOURS } from '../medicineart.js';
import { lookPicture } from './lookpicture.js';
import { lookWords, sameLook } from '../medicinelooks.js';

const PICTURES = Object.keys(LOOK_ART);
const GROUPS = [['What it looks like', PICTURES.filter((it) => LOOK_ART[it].looksLike)], ['Something to remember it by', PICTURES.filter((it) => !LOOK_ART[it].looksLike)]];

/** [medicine] has its look, or the one that was worked out for it, and may be one that is only being typed in. [onSave] gets the one that was chosen, and resolves to whether that is done. */
export function openLook(medicine, look, onSave, save = 'Save') {
  let chosen = look;
  const choose = (more) => { chosen = { ...chosen, ...more }; sheet.draw(); };
  const one = (next, isOn, picture) => h('button', { class: 'look-choice', role: 'radio', key: lookWords(next), 'aria-checked': String(isOn), 'aria-label': lookWords(next), onclick: () => choose(next) }, picture);
  const sheet = openSheet('Its picture', () => {
    const away = new Set(book().all().filter((it) => it.isArchived).map((it) => it.medicine.id));
    const same = sameLook({ ...medicine, look: chosen }, book().read.medicines, away);
    return [
      top('Its picture', { onBack: () => sheet.close() }),
      h('div', { class: 'body medicines' },
        h('div', { class: 'look-now', key: 'now' }, lookPicture(chosen, 'large'), h('span', null, h('b', { class: 'line title' }, medicine.name.trim() || 'A new medicine'), h('span', { class: 'line' }, upper(lookWords(chosen))),
          h('span', { class: 'line', role: 'status' }, same && `${same.name} has the same picture in the same colour.`))),
        quiet('Only to find it at a glance. What counts is the name on the box.', 'about'),
        heading('Colour'), h('div', { class: 'look-colours', role: 'radiogroup', 'aria-label': 'Colour', key: 'colours' }, Object.keys(LOOK_COLOURS).map((colour) => one({ ...chosen, colour }, colour === chosen.colour, h('span', { class: `look-colour in-${colour}` })))),
        GROUPS.map(([name, them]) => h('section', { class: 'stack', key: name }, heading(name), h('div', { class: 'look-pictures', role: 'radiogroup', 'aria-label': name }, them.map((picture) => one({ ...chosen, picture }, picture === chosen.picture, lookPicture({ ...chosen, picture }))))))),
      h('div', { class: 'foot' }, pill(save, async () => { if (await onSave(chosen)) sheet.close(); }, { main: true })),
    ];
  }, { whole: true, tells: true });
}

/** For one that is on the list already. */
export const chooseLook = (medicine) => openLook(medicine, book().looks.get(medicine.id), (look) => change(book().look(medicine.id, look), `${medicine.name}: ${lookWords(look)}`));
