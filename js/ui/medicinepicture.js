/** A picture of a box or its label: the words are read on this phone (js/reader.js), what is certain about the medicine goes into the fields (js/medicinelabel.js), and a person goes on from
 * there. The picture and the raw words are only ever in this sheet's memory. As in the Android app (ui/medicines/PicturePage.kt). */
import { h } from './dom.js';
import { pill } from './bits.js';
import { openSheet } from './shell.js';
import { device, onThis } from './device.js';
import { openMedicineEditor } from './medicineeditor.js';
import { book } from './medicinetaking.js';
import { folds, heading, notice, quiet, top } from './medicineparts.js';
import { isEmptyLabel, labelDraft, labelHow, labelNotes, readLabel } from '../medicinelabel.js';
import { draftFrom } from '../medicinedraft.js';
import { greyOf } from '../readpicture.js';

/** Letters are read best when they are about this size: more pixels only take longer. */
const LONGEST = 2000;
const TOO_LONG = 60_000;
const isApple = device === 'iPhone' || device === 'iPad';
const low = (name) => name.trim().toLowerCase();

/** The grey dots of a picture that somebody chose. Nothing else is kept of it. */
async function dotsOf(file) {
  const picture = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const by = Math.min(1, LONGEST / Math.max(picture.width, picture.height));
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [Math.round(picture.width * by), Math.round(picture.height * by)];
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.imageSmoothingQuality = 'high';
  context.drawImage(picture, 0, 0, canvas.width, canvas.height);
  picture.close();
  const dots = greyOf(context.getImageData(0, 0, canvas.width, canvas.height));
  canvas.width = canvas.height = 0;
  return dots;
}

export function openPicture() {
  /** What is typed or scanned into the box, on an iPhone. */
  let text = '';
  /** 'looking', or words about what went wrong. */
  let state = null;
  let added = [];
  let reader = null;
  let round = 0;
  const fold = folds(() => sheet.draw());

  const start = () => { reader ??= new Worker(new URL('../reader.js', import.meta.url), { type: 'module' }); return reader; };
  function stop() { round++; reader?.terminate(); reader = null; }
  /** @returns {Promise<import('../medicinelabel.js').SeenLine[][]>} */
  const wordsOn = (dots) => new Promise((resolve, reject) => {
    const worker = start();
    const late = setTimeout(() => reject(new Error('late')), TOO_LONG);
    worker.onmessage = ({ data }) => { if (data.isReady) return; clearTimeout(late); if (data.readings) resolve(data.readings); else reject(new Error(data.failed)); };
    worker.onerror = () => { clearTimeout(late); reject(new Error('start')); };
    worker.postMessage(dots, [dots.grey.buffer]);
  });

  async function look(file) {
    if (!file) return;
    const mine = ++round;
    state = 'looking';
    sheet.draw();
    let readings = null;
    let problem = 'No words could be read. Hold the box flat and near, in good light, with the whole label in the picture.';
    try {
      const dots = await dotsOf(file);
      // Gone back meanwhile: no reader is begun that nobody would end.
      if (mine !== round) return;
      readings = await wordsOn(dots);
    } catch (error) {
      if (mine !== round) return;
      if (error.message === 'start') problem = onThis('The words can’t be read on this phone just now. The first time it needs the internet. You can always type them in.');
      reader?.terminate();
      reader = null;
    }
    // Somebody has gone back, or taken another one.
    if (mine !== round) return;
    state = null;
    if (!readings || !goOn(readings)) state = problem;
    sheet.draw();
  }

  /** Into the fields, unless there is nothing. */
  function goOn(readings) {
    const label = readLabel(readings);
    if (isEmptyLabel(label)) return false;
    const { medicines } = book().read;
    const isThere = medicines.some((it) => low(it.name) === low(label.one.name));
    const notes = [...labelNotes(label), isThere && `There is already one called ${label.one.name}.`].filter(Boolean);
    openMedicineEditor({ draft: draftFrom(labelDraft(label), new Map()), title: 'From the picture', note: notes.join('\n') || null, how: labelHow(label), onSaved: ({ name }) => { added = [...added, name]; text = ''; state = null; sheet.draw(); } });
    return true;
  }

  /** The system's own way to a picture. It is never put on the page. */
  function choose(isNew) {
    const input = h('input', { type: 'file', accept: 'image/*', capture: isNew ? 'environment' : null });
    input.addEventListener('change', () => { look(input.files[0]); input.value = ''; });
    input.click();
  }

  const scan = () => h('section', { class: 'stack', key: 'scan' }, heading(`Let the ${device} read it`),
    h('p', null, 'Tap in the field below, tap once more, and choose Scan Text. On some it is under AutoFill. Point at the label, then tap Insert.'),
    h('label', { class: 'labelled' }, h('span', null, 'The words on the label'), h('textarea', { class: 'field', rows: 4, value: text, autocomplete: 'off', spellcheck: 'false', autocorrect: 'off', oninput: (e) => { text = e.target.value; state = null; sheet.draw(); } })),
    pill('Go on with these words', () => { if (!goOn([text.split('\n').filter((it) => it.trim()).map((it) => ({ text: it }))])) { state = 'Nothing about a medicine was found in these words. You can type it in instead.'; sheet.draw(); } }, { disabled: !text.trim() }));

  const sheet = openSheet('A picture of the box', () => {
    const isLooking = state === 'looking';
    const pictures = h('section', { class: 'stack', key: 'picture' }, isApple && heading('Or a picture'),
      device !== 'computer' && pill('Take a picture', () => choose(true), { icon: 'camera', main: !isApple, disabled: isLooking }), pill('Choose a picture', () => choose(false), { main: device === 'computer', disabled: isLooking }));
    return [
      top('A picture of the box', { onBack: () => sheet.close() }),
      h('div', { class: 'body medicines' },
        added.length > 0 && h('p', { class: 'strong', key: 'added', role: 'status' }, `On the list: ${added.join(', ')}. The next box?`),
        h('div', { role: 'status', key: 'state' }, isLooking ? h('p', { class: 'strong' }, 'Reading the words. This can take a little while.') : state && notice(state, 'problem')),
        isApple && scan(), pictures,
        h('p', { key: 'keeps' }, onThis('The words are read on this phone. The app doesn’t keep the picture and doesn’t send it anywhere.')),
        quiet('Only what is about the medicine is taken from it, and no name or address. What can’t be read surely stays empty. Nothing is saved until you have held it against the box.', 'takes'),
        fold('For a good picture', 'Flat, near and bright', () => [h('p', null, 'Lay the box down, so that the label is flat and level. Go near until the label fills the picture, and take the picture once it is sharp.'), h('p', null, 'Take one medicine at a time. A label on a round bottle is often not read.'), h('p', null, onThis('The first time, 6 MB are fetched for it from this site. After that it works without a connection.'))])),
      added.length > 0 && h('div', { class: 'foot', key: 'foot' }, pill('Done', () => sheet.close(), { main: !isLooking })),
    ];
  }, { whole: true, tells: true, onClosed: stop });
}
