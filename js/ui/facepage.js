/** Which little animal somebody has, and the colour behind it: chosen by themselves, or for them by whoever decides about people. As in the Android app (ui/share/FacePage.kt). */
import { h } from './dom.js';
import { icon } from './pictures.js';
import { pill } from './bits.js';
import { app, done, openSheet, refresh, tell, trying } from './shell.js';
import { face } from './face.js';
import { marks } from './marks.js';
import { mayDecide } from './may.js';
import { animals } from '../animals.js';
import { ANIMALS, COLOURS, FACE, FACES, facePaper, newestOf } from '../faces.js';
import { listed } from '../people.js';
import { capital } from '../domain.js';

const ELEPHANTS = ANIMALS.filter((it) => it.endsWith('-elephant'));
const OTHERS = ANIMALS.filter((it) => !ELEPHANTS.includes(it));

/** Anyone chooses for themselves, and whoever decides about people also for somebody who hasn't. */
const mayChoose = (mark) => mark.isMe || (mayDecide() && !mark.face.isChosen);

/** In what there is about somebody else. */
export const pictureRow = (mark) => mark && mayChoose(mark) && h('button', { class: 'setting-row', key: 'picture', onclick: () => openFace(mark) }, face(mark.face, { large: true, class: 'mark' }),
  h('span', null, h('span', { class: 'line' }, 'Choose an animal for them'), h('span', { class: 'muted small line' }, 'Until they choose one themselves')), icon('chevron-right', 'muted'));

/** [person] is what js/ui/marks.js gives. */
export function openFace(person) {
  /** Whoever changes their name or phone meanwhile is still the same. */
  const now = () => { const { byId } = marks(app.log); return byId.get(person.isMe ? app.log.me.id : [...byId].findLast(([, it]) => it.name === person.name)?.[0]); };
  const heading = person.isMe ? 'Your animal' : `An animal for ${person.name}`;
  let picked = { animal: person.face.animal, colour: person.face.colour };

  /** "Dad has it" or "Dad and Nana have it", or false. */
  const whoHas = (animal) => { const names = [...new Set(marks(app.log).byId.values())].filter((it) => it.name !== person.name && !(person.isMe && it.isMe) && it.face.animal === animal).map((it) => it.name); return names.length > 0 && `${listed(names, 2)} ${names.length > 1 ? 'have' : 'has'} it`; };

  async function save() {
    const mark = now();
    if (!mark || !mayChoose(mark)) return void sheet.close();
    const ids = [...marks(app.log).byId].filter(([, it]) => it.name === mark.name).map(([id]) => id);
    const space = app.log.space(FACES);
    // Of somebody with several phones, what counts already is changed: another clock may be ahead of this one.
    const before = newestOf(ids, space.all(FACE));
    const id = before?.id ?? (mark.isMe ? app.log.me.id : ids.at(-1));
    const saved = await trying(() => space.save(FACE, facePaper(picked, before?.json), Date.now(), id));
    if (!saved) return;
    sheet.close();
    refresh();
    const words = `${person.isMe ? 'You are' : `${person.name} is`} the ${animals[picked.animal].name.toLowerCase()} now`;
    if (saved.undo) done(words, () => space.undo(saved.undo)); else tell(words);
  }

  const one = (animal) => {
    const who = whoHas(animal);
    const { name, colour } = animals[animal];
    return h('button', { class: 'animal', key: animal, role: 'radio', 'aria-checked': String(animal === picked.animal), 'aria-label': who ? `${name}. ${who}` : name,
      // A colour that was picked stays with the next animal.
      onclick: () => { picked = { animal, colour: picked.colour === animals[picked.animal].colour ? colour : picked.colour }; sheet.draw(); } },
    face({ animal, colour: animal === picked.animal ? picked.colour : colour }, { large: true }), h('span', null, name), who && h('span', { class: 'muted tiny' }, who));
  };
  const kind = (words, all) => h('section', { class: 'animals-of', key: words }, h('h2', { class: 'accent' }, words), h('div', { class: 'choose-animal', role: 'radiogroup', 'aria-label': words }, all.map(one)));

  const sheet = openSheet(heading, () => {
    const mark = now();
    if (!mark || !mayChoose(mark)) return [h('div', { class: 'body' }, h('p', null, `${person.name} has chosen an animal now.`)), h('div', { class: 'foot' }, pill('Close', () => sheet.close()))];
    const isSame = mark.face.isChosen && mark.face.animal === picked.animal && mark.face.colour === picked.colour;
    return [
      h('div', { class: 'body choose-face' },
        h('div', { class: 'chosen-face' }, face(picked, { large: true }), h('div', null, h('h1', { class: 'large-title' }, heading), h('p', { class: 'muted' }, `It stands beside what ${person.isMe ? 'you add' : `${person.name} adds`}, on every phone.`))),
        kind('The elephants', ELEPHANTS), kind('Everybody else', OTHERS),
        h('section', { class: 'animals-of', key: 'colour' }, h('h2', { class: 'accent' }, 'The colour behind: ', capital(picked.colour)), h('div', { class: 'choose-colour', role: 'radiogroup', 'aria-label': 'The colour behind' }, COLOURS.map((colour) =>
          h('button', { class: 'round', key: colour, role: 'radio', 'aria-checked': String(colour === picked.colour), 'aria-label': capital(colour), onclick: () => { picked = { ...picked, colour }; sheet.draw(); } }, face({ colour }), colour === picked.colour && icon('check')))))),
      h('div', { class: 'foot' }, h('div', { class: 'row' }, pill('Back', () => sheet.close()), pill('Save', save, { main: !isSame, disabled: isSame, wide: true }))),
    ];
  }, { whole: true, saves: true });
}
