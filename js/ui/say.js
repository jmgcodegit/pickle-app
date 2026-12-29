/** "Say or type what happened": the keyboard's own microphone does the listening. What was understood is shown before anything is saved. */
import { h } from './dom.js';
import { icon } from './pictures.js';
import { badge, choices, pill } from './bits.js';
import { app, carryOut, openSheet, perform, refresh, undoLast } from './shell.js';
import { MINUTE, SIDES, agoText, answerSide, capital, clock, facts, headline, label, likelyLengths, spoken, whenText } from '../domain.js';
import * as words from '../words.js';
import { nameOfNote, noteText, spokenEntry } from './marked.js';
import { pumpTimer, setPumpTimer } from './prefs.js';
import { startPump } from './pump.js';
import { isPumping } from '../pumping.js';
import { addSaid, board, described, saidTask } from './taskwork.js';

export function openSay() {
  let text = '';
  let known = null;
  let side = null;

  /** Read again only when the words, the minute or the log have changed: what is saved is what was shown. */
  function understood() {
    const now = Date.now();
    const { entries, baby, me } = app.log;
    const minute = Math.floor(now / MINUTE);
    if (known?.text !== text || known.minute !== minute || known.entries !== entries) {
      known = { text, minute, entries, now, result: text.trim() ? words.understand(text, now, { babyName: baby.name, entries, me: me?.id ?? null, timer: pumpTimer(), names: [...board().names.values()] }) : null };
    }
    return known;
  }

  const save = async () => {
    const { result } = understood();
    if (result?.kind === 'pumping') return void begin();
    if (result?.kind === 'task') return void addTask();
    if (!ready(result)) return;
    sheet.close();
    if ((await carryOut(withSide(result.change, side))) && result.endsTimer) { setPumpTimer(null); refresh(); }
  };
  const begin = () => { const { pumping } = understood().result; sheet.close(); startPump(pumping.with, pumping.at); };
  const addTask = () => { const { task } = understood().result; sheet.close(); addSaid(saidTask(task)); };
  const keepNote = () => { const { result } = understood(); sheet.close(); if (result?.change) carryOut(result.change); else perform({ type: 'logNote', text }); };
  const addDraft = () => { const { draft } = understood().result.change; sheet.close(); app.edit(draft, true); };
  const ready = (result) => result?.kind === 'change' && (result.entries.length > 0 || result.change.remove.length > 0);

  const sheet = openSheet('Say or type what happened', () => {
    const { result, now } = understood();
    return [
      h('div', { class: 'body say-body' },
        h('h2', { class: 'title head' }, 'What happened?'),
        h('textarea', { class: 'field', rows: 2, autocapitalize: 'sentences', enterkeyhint: 'done', 'aria-label': 'What happened', placeholder: 'She fed for 10 minutes on the left, 45 minutes ago', value: text,
          oninput: (e) => { text = e.target.value; side = null; sheet.draw(); }, onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); save(); } } }),
        h('div', { class: 'understood', role: 'status', 'aria-live': 'polite' }, result ? show(result, now) : hint())),
      h('div', { class: 'foot' }, h('div', { class: 'row' },
        pill('Cancel', () => sheet.close()),
        result?.kind === 'undo' ? pill('Undo it', () => { sheet.close(); undoLast(); }, { main: true, wide: true })
          : result?.kind === 'pumping' ? pill('Start timer', begin, { icon: 'play', main: true, wide: true })
          : result?.kind === 'task' ? pill('Put it on the list', addTask, { main: true, wide: true })
          : result?.kind === 'problem' ? pill('Keep it as a note', keepNote, { wide: true })
            : result?.change?.draft && !ready(result) ? pill('Add it', addDraft, { main: true, wide: true })
              : result?.kind !== 'answer' && pill('Save', save, { main: ready(result), disabled: !ready(result), wide: true }))),
    ];
  }, { onAway: () => !text.trim() });
  sheet.dialog.querySelector('textarea').focus();

  function hint() { return h('p', { class: 'muted small' }, 'Type, or tap ', icon('mic', 'muted', 'small'), ' on the keyboard and speak. You can say several things at once, and when they happened.'); }

  function show(result, now) {
    if (result.kind === 'problem') return h('p', null, result.problem);
    if (result.kind === 'answer') return h('p', { class: 'strong' }, result.message);
    if (result.kind === 'undo') return h('p', null, result.message ?? 'Take back the last thing?');
    if (result.kind === 'pumping') {
      const { with: on, at } = result.pumping;
      const running = pumpTimer();
      return h('p', { class: 'strong' }, running ? `Pumping already, since ${clock(running[0].from)}` : `Pumping${on ? `, ${on === 'BOTH' ? 'both sides' : `on the ${on.toLowerCase()}`}` : ''}, since ${at === null || now - at < MINUTE ? 'now' : clock(at)}`);
    }
    if (result.kind === 'task') return h('div', { class: 'entry got' }, h('span', { class: 'badge is-accent' }, icon('circle-check')), h('p', { class: 'strong' }, `To do: ${described(saidTask(result.task), now)}`));
    if (result.kind === 'length') {
      const { start } = result.length;
      return h('div', { class: 'stack' }, h('p', { class: 'strong' }, result.message ?? `How long was the feed at ${clock(start)}?`),
        choices('How long', likelyLengths(start, now).map((it) => [it, `${it} min`]), null, (minutes) => {
          const answered = words.answerLength(result.length, minutes, now, { entries: app.log.entries, me: app.log.me?.id ?? null });
          sheet.close();
          carryOut(answered);
        }));
    }
    const change = withSide(result.change, side);
    const guessed = result.change.sideGuessed;
    const rows = change.created;
    return h('div', { class: 'stack' },
      rows.length ? rows.map((it) => understoodRow(it, now, guessed?.id === it.id && !side)) : h('p', { class: 'strong' }, change.message),
      rows.length > 0 && change.also.map((it) => h('p', { class: 'small' }, capital(it))),
      guessed && h('div', { class: 'section' }, h('div', { class: 'name' }, 'Which side? This is a guess'), choices('Side', SIDES.map((it) => [it, label(it)]), side ?? guessed.segments[0].side, (it) => { side = it; sheet.draw(); })));
  }
}

/** The change with the side she has just put right, in the entry and in its undo. */
function withSide(change, side) {
  if (!side || !change.sideGuessed) return change;
  const right = (row) => (row.id === change.sideGuessed.id ? answerSide(side)(row) : row);
  return { ...change, save: change.save.map(right), created: change.created.map(right), focus: change.focus && right(change.focus), undo: { ...change.undo, left: change.undo.left.map(right) }, message: change.message.replace(/on the (left|right)/, `on the ${label(side).toLowerCase()}`) };
}

const understoodRow = (entry, now, guessed) => h('div', { class: 'entry got', key: entry.id }, badge(entry),
  h('div', { class: 'what', 'aria-label': isPumping(entry) ? spokenEntry(entry, now) : spoken(entry, now) }, h('b', null, isPumping(entry) ? nameOfNote(entry) : headline(entry)), h('span', { class: 'strong line' }, whenText(entry, now)),
    h('span', { class: 'muted small line' }, [...(isPumping(entry) ? [noteText(entry)] : facts(entry, now, guessed)), agoText(entry, now)].filter(Boolean).join(' · '))));
