/** Questions to ask: a list to add to in one line, tick, and write answers in. Each is an ordinary note (js/marked.js), so both parents have the same list. */
import { h } from './dom.js';
import { icon } from './pictures.js';
import { foldRow, pill } from './bits.js';
import { app, openSheet } from './shell.js';
import { notices } from './notice.js';
import { mayChange } from './may.js';
import { changeEntry, deleteEntry, perform } from '../domain.js';
import { answeredWith, newQuestion, questionOf, questions, readMarked, ticked } from '../marked.js';

export const openQuestions = () => questions(app.log.entries).filter((it) => !questionOf(it).answered);

/** What saving a new one comes to. The marker isn't put before one that was typed by hand. */
export const askChange = (text) => ({
  ...perform(app.log.entries, [{ type: 'logNote', text: readMarked(text)?.type === 'question' ? text : newQuestion(text) }], Date.now(), { me: app.log.me?.id ?? null }), message: 'Question saved' });

/**
 * The rows, for this sheet and the midwife's page. Whatever was open when the sheet was, or has been since, keeps its place when it is ticked, so that
 * nothing jumps away under a thumb and an answer can be written.
 */
export function questionRows(notice, redraw) {
  const here = new Set();
  const drafts = new Map();
  let unfolded = null;

  /** Merged into the question as it is now, whatever the other phone has done to it meanwhile. */
  const change = (id, how) => notice.commit(changeEntry(app.log.entries, id, how, Date.now()));
  async function keep(id) {
    if (!drafts.has(id)) return;
    const text = drafts.get(id);
    const entry = app.log.entries.find((it) => it.id === id);
    if (entry && (questionOf(entry)?.answer ?? '') === text.trim()) return void drafts.delete(id);
    if ((await change(id, answeredWith(text))) && drafts.get(id) === text) { drafts.delete(id); redraw(); }
  }
  const keepAll = () => { for (const id of [...drafts.keys()]) keep(id); };

  function row(entry) {
    const { id } = entry;
    const { text, answered, answer } = questionOf(entry);
    // Someone else's can only be read by a helper.
    const mine = mayChange(entry);
    const isUnfolded = mine && unfolded === id;
    const fold = (next) => { keepAll(); unfolded = next; redraw(); };
    return h('li', { class: answered ? 'question is-asked' : 'question', key: id },
      h('div', { class: 'asking' },
        h('button', { class: 'tick', role: 'checkbox', 'aria-checked': String(answered), 'aria-label': `Asked: ${text}`, disabled: !mine, onclick: async () => { if (await change(id, ticked(!answered))) fold(answered ? null : id); } }, h('span', null, answered && icon('check'))),
        h(mine ? 'button' : 'div', { class: 'words', ...(mine && { 'aria-expanded': String(isUnfolded), onclick: () => fold(isUnfolded ? null : id) }) }, h('span', { class: 'line' }, text), !isUnfolded && answer && h('span', { class: 'answer line' }, answer))),
      isUnfolded && h('div', { class: 'unfolded' },
        h('textarea', { class: 'field', rows: 2, autocapitalize: 'sentences', 'aria-label': `Answer to: ${text}`, placeholder: 'Write the answer', value: drafts.get(id) ?? answer ?? '', oninput: (e) => { drafts.set(id, e.target.value); }, onchange: () => keep(id) }),
        h('div', { class: 'row' },
          pill('Delete', () => { drafts.delete(id); unfolded = null; notice.commit(deleteEntry(app.log.entries, id), 'Question deleted'); }, { icon: 'trash-2', tint: 'danger' }),
          pill('Edit', () => { keepAll(); app.edit(app.log.entries.find((it) => it.id === id) ?? entry); }, { icon: 'pencil' }))));
  }

  return {
    keepAll,
    /** { now: those to ask, or asked while this was open, earlier: the ones answered before } */
    split() {
      const all = questions(app.log.entries);
      for (const it of all) if (!questionOf(it).answered) here.add(it.id);
      return { now: all.filter((it) => here.has(it.id)).sort((a, b) => a.start - b.start || (a.id < b.id ? -1 : 1)), earlier: all.filter((it) => !here.has(it.id)) };
    },
    list: (rows) => h('ul', { class: 'questions' }, rows.map(row)),
  };
}

/** [typing] has the keyboard up at once, for whoever comes with something in mind. */
export function openQuestionList({ typing = true } = {}) {
  let text = '';
  let showEarlier = false;
  let adding = false;
  const notice = notices(() => sheet.draw());
  const rows = questionRows(notice, () => sheet.draw());
  const field = () => sheet.dialog.querySelector('.new-question');

  async function add() {
    const asked = text;
    if (!asked.trim() || adding) return false;
    adding = true;
    // The field keeps the keyboard, ready for the next one.
    text = '';
    field().value = '';
    field().focus();
    const saved = await notice.commit(askChange(asked));
    adding = false;
    // Never lose words to a full phone.
    if (!saved && !text) { text = asked; field().value = asked; }
    sheet.draw();
    if (saved) sheet.dialog.querySelector('.questions:first-of-type li:last-child')?.scrollIntoView({ block: 'nearest' });
    return saved;
  }

  const sheet = openSheet('Questions to ask', () => {
    const { now, earlier } = rows.split();
    return [
      h('div', { class: 'body asking-body' },
        h('h1', { class: 'large-title' }, 'Questions to ask'),
        now.length ? rows.list(now) : h('p', { class: 'muted' }, 'Write a question down when it comes to you, and it’s here when the midwife is.'),
        earlier.length > 0 && h('section', { class: 'fold', key: 'earlier' }, foldRow(showEarlier, () => { showEarlier = !showEarlier; sheet.draw(); }, h('span', null, `Asked before (${earlier.length})`)), showEarlier && h('div', null, rows.list(earlier)))),
      h('div', { class: 'foot' }, notice.view(),
        h('div', { class: 'adding-one' },
          h('input', { class: 'field new-question', type: 'text', autocapitalize: 'sentences', autocomplete: 'off', enterkeyhint: 'done', 'aria-label': 'New question', placeholder: 'Add a question', value: text,
            oninput: (e) => { text = e.target.value; sheet.draw(); }, onkeydown: (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); add(); } } }),
          h('button', { class: 'round main', 'aria-label': 'Add the question', disabled: !text.trim(), onclick: add }, icon('plus'))),
        pill('Close', () => sheet.away(), { icon: 'x' })),
    ];
  }, { whole: true, onAway: () => { rows.keepAll(); if (!text.trim()) return true; add().then((saved) => saved && sheet.close()); return false; }, onClosed: rows.keepAll });
  if (typing) field().focus();
}

/** The way in, with how many are waiting. */
export const askedRow = (waiting) => pill(waiting ? `Questions to ask (${waiting})` : 'Questions to ask', () => openQuestionList(), { icon: 'circle-question-mark' });
