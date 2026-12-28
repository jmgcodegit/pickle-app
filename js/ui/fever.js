/** A temperature written in a note that needs help at once: the first thing in the slot on the first screen, and the page behind it. What counts is in js/meaning.js. */
import { h } from './dom.js';
import { icon } from './pictures.js';
import { pill } from './bits.js';
import { app, alter, openSheet, refresh } from './shell.js';
import { openGuide } from './guide.js';
import { openEditor } from './editor.js';
import { sourcesRow } from './sources.js';
import { memory, midwife, remember, ring } from './call.js';
import { isFeverAway, page as words, puttingFeverAway } from '../call.js';
import { ASK_IF_HERS, feverIn, withKind } from '../meaning.js';
import { MINUTE, callAmbulanceIf, capital, dayAndTime, guideSources } from '../domain.js';

let known = { about: [], fever: null };
function current(now) {
  const { entries, baby } = app.log;
  const about = [entries, baby.born, baby.name, Math.floor(now / MINUTE)];
  if (!about.every((it, i) => it === known.about[i])) known = { about, fever: feverIn(entries, now, baby.born, baby.name) };
  return known.fever;
}
function putAway(fever) {
  const now = Date.now();
  remember(puttingFeverAway(memory(), fever, now));
  refresh();
}

/** What to say, or null. Also when "Worth a call" is off: that is about what isn't in the log, and this they wrote down themselves. */
export function feverToSay(now) {
  const fever = current(now);
  return fever && !isFeverAway(memory(), fever, now) ? fever : null;
}

/** Without the word that an answer or a choice put in front. */
const quoted = (fever) => fever.entry.note.replace(/^\s*temperature:\s*/i, '').trim();

export const feverCard = (fever) => h('section', { class: fever.sure ? 'aside call' : 'aside call asks', key: 'call', 'aria-label': fever.sure ? words.title : ASK_IF_HERS },
  h('button', { class: 'words', onclick: () => openFever(fever) }, icon(...(fever.sure ? ['circle-alert', 'overdue'] : ['notebook-pen', 'accent'])),
    h('span', null, fever.sure ? h('b', null, `${capital(fever.shown)} in a note`) : ASK_IF_HERS, h('span', { class: fever.sure ? 'more' : 'more quote' }, fever.sure ? 'If that’s right: 999 or A&E.' : `“${quoted(fever)}”`))),
  h('button', { class: 'round', 'aria-label': 'Put this away for now', onclick: () => putAway(fever) }, icon('x', 'muted', 'small')));

function openFever(first) {
  let last = first;
  const sources = sourcesRow([[guideSources.URGENT.title, guideSources.URGENT.url]]);
  const mark = (kind) => alter(last.entry.id, (row) => ({ ...row, note: withKind(row.note, kind) }));
  const edit = () => { sheet.close(); openEditor(app.log.entries.find((it) => it.id === last.entry.id) ?? last.entry); };
  const sheet = openSheet(words.title, () => {
    const found = current(Date.now());
    if (found) last = found;
    const { entry, shown, high, sure } = last;
    const number = midwife();
    const note = h('div', { class: 'card tight' }, h('p', { class: 'muted small' }, `From a note, ${dayAndTime(entry.start)}`), h('p', { class: 'whole-words' }, quoted(last)));
    const emergency = h('div', { class: 'card tight' }, h('h2', { class: 'title' }, words.emergencyTitle), h('p', null, callAmbulanceIf.find((it) => it.includes(high ? 'very high temperature' : 'very low temperature'))));
    const help = pill('When to get help', () => openGuide(true));
    if (found && !sure) return [
      h('div', { class: 'body calling', key: 'asks' }, h('h1', { class: 'large-title' }, ASK_IF_HERS), note,
        h('div', { class: 'row' }, pill('Yes', () => mark('TEMPERATURE'), { icon: 'check' }), pill('No', () => { sheet.close(); mark('PLAIN'); }, { icon: 'x' })),
        emergency, ring('Call 999', '999'), help, sources()),
      h('div', { class: 'foot' }, pill('Close', () => sheet.close())),
    ];
    return [
      h('div', { class: 'body calling', key: 'fever' },
        h('div', null, h('p', { class: 'muted' }, words.title), h('h1', { class: 'large-title' }, capital(shown))),
        !found && h('p', { class: 'strong', role: 'status' }, 'The note has been changed since, or is some hours old.'),
        ring('Call 999', '999'), emergency, note,
        pill('Not right? Change the note', edit, { icon: 'pencil' }),
        h('div', { class: 'stack' }, number && ring('Call your midwife', number), ring('Call NHS 111', '111'), help),
        h('p', { class: 'muted small' }, words.never), h('p', { class: 'muted small' }, words.notDoctor), sources()),
      h('div', { class: 'foot' }, h('div', { class: 'row' }, pill('Close', () => sheet.close(), { icon: 'x' }), pill(words.spoken, () => { sheet.close(); putAway(last); }, { icon: 'check', wide: true }))),
    ];
  }, { whole: true });
  // It has numbers to call: they have to be legible in Ember too.
  sheet.dialog.classList.add('legible');
}
