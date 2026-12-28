/** What notes mean, on the screens: a small picture, a short heading, the row to choose by hand, and what is offered once a note is saved. See js/meaning.js. */
import { h } from './dom.js';
import { icon } from './pictures.js';
import { pictureOf } from './bits.js';
import { app, carryOut, tell } from './shell.js';
import { isHelper } from './may.js';
import { neverAskedAboutPumping, setTracksPumping } from './prefs.js';
import { MINUTE, capital, changeEntry, deleteEntry, facts, headline, joinUndo, perform, whenText } from '../domain.js';
import { NOTE_CHOICES, NOTE_KINDS, chosenKind, noteMeaning, offerFor, withKind } from '../meaning.js';
import { noteWords } from '../counting.js';
import { parsed } from '../words.js';
import { asNote, readMarked, wordsOf } from '../marked.js';
import { minutesOf } from '../pump.js';
import { pumpedIn } from '../pumping.js';

const PICTURES = {
  TEMPERATURE: ['thermometer', 'feed'], WEIGHT: ['weight', 'wet'], MEDICINE: ['pill', 'dirty'], VISIT: ['stethoscope', 'sleep'], QUESTION: ['circle-question-mark', 'accent'],
  MILESTONE: ['star', 'bottle'], SICK: ['frown', 'feed'], PLAIN: ['notebook-pen', 'note'], PUMP: ['pump', 'pump'],
};
const of = (entry) => (entry.kind === 'NOTE' ? noteMeaning(entry.note) : null);

export const pictureOfMeaning = (entry) => { const it = of(entry); return it && it.kind !== 'PLAIN' ? PICTURES[it.kind] : null; };
export const nameOfMeaning = (entry) => of(entry)?.heading ?? 'Note';
/** All that was written, but for the word that says what was chosen. */
export const wholeNote = (entry) => { const text = noteWords(entry)?.trim() ?? ''; const kind = entry.kind === 'NOTE' ? chosenKind(text) : null; return kind ? text.slice(text.indexOf(':') + 1).trim() : text; };
/** What there is to say beside the heading. */
export const restOf = (entry) => of(entry)?.rest ?? wholeNote(entry);
/** For the little room of the timeline: a number comes before the words around it. */
export function briefNote(entry) {
  const it = of(entry);
  if (!it || !['TEMPERATURE', 'WEIGHT', 'MEDICINE'].includes(it.kind) || it.rest === wholeNote(entry)) return wholeNote(entry);
  return it.rest === NOTE_KINDS[it.kind] ? it.heading : `${it.heading} · ${it.rest}`;
}

/** In the editor: "Automatic" with what was recognised, or one chosen by hand. The choice is a word at the start of the note, where it can be seen. */
export function kindChoice(text, onChange) {
  const chosen = chosenKind(text);
  const found = noteMeaning(withKind(text, null)).kind;
  const button = (kind, words, picture) => h('button', { class: 'choice symbol', role: 'radio', 'aria-checked': String(kind === chosen), 'aria-label': kind === null ? `Automatic: ${NOTE_KINDS[found]}` : words,
    onclick: () => { document.activeElement?.blur(); onChange(withKind(text, kind)); } }, icon(...picture), h('span', null, words));
  return h('div', { class: 'section', key: 'kinds' }, h('div', { class: 'name' }, 'Symbol'),
    h('div', { class: 'symbols', role: 'radiogroup', 'aria-label': 'Symbol' }, button(null, 'Automatic', PICTURES[found]), NOTE_CHOICES.map((kind) => button(kind, NOTE_KINDS[kind], PICTURES[kind]))));
}

// ---- After saving ----

const LOGGED = ['logFeed', 'logBottle', 'logNappy'];
const find = (id) => app.log.entries.find((it) => it.id === id);

/** What the voice parser makes of a note that is really a feed or a nappy, as the change it would be. Null if it isn't, or that is in the log already. */
function reallyLogged(note) {
  const { entries, baby, me } = app.log;
  const said = parsed(note.note.trim(), note.start, { babyName: baby.name });
  const actions = said.kind === 'act' ? said.actions.filter((it) => it.type !== 'logNote').map((it) => (it.type === 'logFeed' ? it : { ...it, at: it.at ?? note.start })) : [];
  if (!actions.length || !actions.every((it) => LOGGED.includes(it.type))) return null;
  const change = perform(entries, actions, Date.now(), { me: me?.id ?? null });
  return change.created.length === actions.length && !change.created.some((made) => entries.some((it) => it.kind === made.kind && Math.abs(it.start - made.start) < 15 * MINUTE)) ? change : null;
}

/** Whether to ask, once, if this phone should offer pumping: she pumped, or there is milk that was. In the message, in place of what was saved, which it says too. It isn't asked
 * again, whatever the answer: Settings has the switch. */
function pumpingOffer({ created, message }) {
  const about = created.findLast((it) => (it.kind === 'BOTTLE' && it.milk === 'EXPRESSED') || pumpedIn(it));
  if (!about || !neverAskedAboutPumping() || isHelper()) return null;
  setTracksPumping(false);
  return { picture: PICTURES.PUMP, title: message, words: 'Log pumping here too? It never counts as a feed.', yes: 'Yes, add it', no: 'No, thanks', soft: true,
    onYes: () => { setTracksPumping(true); tell('There is a Pump button now. Settings, What you track, has the rest'); } };
}

/** A note such as "pumped 40 ml left" becomes one that the app can count. Null if it isn't one, or there is one from about then already. */
function pumpedOffer(note) {
  const { entries, baby } = app.log;
  const said = parsed(note.note.trim(), note.start, { babyName: baby.name });
  const [it, ...others] = said.kind === 'act' ? said.actions : [];
  if (it?.type !== 'logPump' || others.length || entries.some((e) => e.id !== note.id && pumpedIn(e) && Math.abs(e.start - note.start) < 15 * MINUTE)) return null;
  const start = it.at ?? note.start - (minutesOf(it.pumped) ?? 0) * MINUTE;
  const text = asNote(it.pumped);
  return { picture: PICTURES.PUMP, title: 'Log this as pumping?', words: capital(wordsOf(readMarked(text))), yes: 'Yes, pumping', no: 'Keep as a note',
    onYes: () => { const change = changeEntry(app.log.entries, note.id, (row) => ({ ...row, start, note: text }), Date.now()); return carryOut(change && { ...change, message: 'Pumping saved', created: [change.focus].filter(Boolean) }); } };
}

/** A question for the message about a note just saved, for shell.js to show, or null. Nothing is ever changed without a tap, and it asks only once. */
export function offerAfter({ created = [], message = '' }) {
  const pumping = pumpingOffer({ created, message });
  if (pumping) return pumping;
  const note = created.length === 1 && created[0].kind === 'NOTE' ? created[0] : null;
  if (!note) return null;
  const kind = offerFor(note.note);
  const mark = (message) => () => { const change = changeEntry(app.log.entries, note.id, (row) => ({ ...row, note: withKind(row.note, kind) }), Date.now()); return carryOut(change && { ...change, message }); };
  if (kind === 'QUESTION') return { picture: PICTURES.QUESTION, title: 'Put on the list for the midwife?', words: 'With your other questions to ask', yes: 'Add to the list', no: 'Keep as a note', onYes: mark('On the list for the midwife') };
  if (kind === 'VISIT') return { picture: PICTURES.VISIT, title: 'Was this a visit?', words: 'It sets where “since the last visit” begins', yes: 'Yes, a visit', no: 'Just a note', onYes: mark('Saved as a visit') };
  if (noteMeaning(note.note).chosen) return null;
  const change = reallyLogged(note);
  if (!change) return pumpedOffer(note);
  const now = Date.now();
  const feeds = change.created.every((it) => it.kind !== 'NAPPY');
  const one = change.created.length === 1;
  const what = one ? (feeds ? 'feed' : 'nappy') : null;
  return {
    picture: pictureOf(change.created[0]), title: what ? `Add this as a ${what}?` : 'Add these to the log?',
    words: change.created.map((it) => [capital(headline(it)), ...facts(it, now), whenText(it, now)].join(', ')).join('\n'),
    yes: what ? `Add ${what}` : 'Add them', no: 'Keep as a note', onYes: () => add(note),
  };
}

async function add(note) {
  const change = reallyLogged(find(note.id) ?? note);
  if (!change || !(await carryOut(change))) return;
  tell(change.message, { undo: change.undo, about: change.focus, question: {
    picture: pictureOf(change.created[0]), title: change.message, words: 'The note is still there too.', yes: 'Remove the note', no: 'Keep both', soft: true,
    onYes: () => { const gone = find(note.id) && deleteEntry(app.log.entries, note.id); return carryOut(gone && { ...gone, undo: joinUndo(change.undo, gone.undo) }); },
  } });
}
