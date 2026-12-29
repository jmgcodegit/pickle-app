/** Everything about tasks in one window: the list, one of them, or that one being changed; and the quiet line on the first screen. As in the Android app (ui/tasks/TasksPage.kt). */
import { h } from './dom.js';
import { icon } from './pictures.js';
import { foldRow, pill } from './bits.js';
import { app, openSheet, trying } from './shell.js';
import { taskReminder } from './remind.js';
import { showsTasks } from './prefs.js';
import { taskEditor } from './taskeditor.js';
import { taskPage } from './taskpage.js';
import { board, book, finish, newTask, saveTask, takeBack, under, whenShort } from './taskwork.js';
import { capital, clock } from '../domain.js';
import { asTask, readyTasks } from '../readytasks.js';
import { dayFrom, dayOf, inOrder, placeOf, taskLine } from '../tasks.js';
import { typedTask } from '../words.js';

export const TASKS = 'To do';

/** At the top of each page of the window: [onBack] is a page further out than this one, and [onClose] all of it. */
const topRow = (title, { onBack = null, onClose = null }) => h('div', { class: 'top-row', key: 'top' }, onBack && h('button', { class: 'round', 'aria-label': 'Back', onclick: onBack }, icon('chevron-left', 'muted')),
  h('h1', { class: 'large-title' }, title), onClose && h('button', { class: 'round', 'aria-label': 'Close', onclick: onClose }, icon('x', 'muted')));

const round = (done) => icon(done ? 'circle-check' : 'circle', done ? 'accent' : 'muted');

/** The circle finishes it, and the words open it. */
const row = (title, below, { done = false, may, onTick, onOpen, key }) => h('div', { class: done ? 'task was-done' : 'task', key },
  h('button', { class: 'round', role: 'checkbox', 'aria-checked': String(done), 'aria-label': `Done: ${title}`, disabled: !may, onclick: onTick }, round(done)),
  h('button', { class: 'words', onclick: onOpen }, h('b', null, title), below && h('span', { class: 'muted small line' }, below)));

const plainRow = (title, picture, onclick, key = title) => h('button', { class: 'setting-row', onclick, key }, icon(picture, 'muted'), h('span', null, title), icon('chevron-right', 'muted', 'small'));

const heading = (words) => h('h2', { class: 'accent' }, words);

/** What this phone's person is reminded of if nobody has said. */
export const usualReminders = () => (board().rights.everything ? 'anyone' : 'mine');

/** [id]: that task, or blank for the list. */
export function openTasks(id = '') {
  let one = id;
  /** Whether the ready-made ones are shown, and what is being changed: a new one or [one]. */
  let choosing = false;
  let editor = null;
  let page = null;
  /** What was just typed, which can be asked about at once. */
  let added = null;
  let typed = '';
  const folds = new Set();

  const draw = () => sheet.draw();
  const turnTo = (change) => { document.activeElement?.blur(); change(); draw(); sheet.dialog.querySelector('.body')?.scrollTo(0, 0); };
  const toList = () => turnTo(() => { one = ''; page = null; });
  const open = (it) => turnTo(() => { one = it; });
  const edit = (task, isNew) => { editor = taskEditor(task, isNew, draw, (after) => { saveTask(isNew ? null : task, after); if (isNew) choosing = false; turnTo(() => { editor = null; }); }); };

  /** One page further out, or null if this is the list. */
  const back = () => (editor ? () => turnTo(() => { editor = null; }) : choosing ? () => turnTo(() => { choosing = false; }) : one ? toList : null);

  function add() {
    const now = Date.now();
    if (!typed.trim()) return;
    // "Buy nappies tomorrow at 10" says when as well.
    const { title, plan } = typedTask(typed, now);
    const task = newTask(title, plan);
    saveTask(null, task).then((saved) => { if (saved) { added = task.id; draw(); } });
    typed = '';
    const field = sheet.dialog.querySelector('.new-task input');
    if (field) field.value = '';
    draw();
  }

  const fold = (name, count, inside) => h('section', { class: 'tasks-fold', key: name }, foldRow(folds.has(name), () => { if (!folds.delete(name)) folds.add(name); draw(); }, h('span', { class: 'muted strong' }, count ? `${name} (${count})` : name)),
    folds.has(name) && h('div', null, inside()));

  function list(all, everything, now) {
    const by = Map.groupBy(everything.toSorted(inOrder), (it) => placeOf(it, all.me, now));
    const at = (place) => by.get(place) ?? [];
    const today = dayOf(now);
    const doneToday = everything.filter((it) => it.last && dayOf(it.last.at) === today && ['done', 'coming'].includes(placeOf(it, all.me, now)));
    const before = at('done').filter((it) => !doneToday.includes(it));
    const open_ = (place) => at(place).map((it) => row(it.task.title, under(all, it, now, place === 'others' || (place === 'coming' && all.isShared)), {
      key: it.task.id, may: all.rights.mayDo(it), onTick: () => finish(it), onOpen: () => open(it.task.id) }));
    const finished = (them, when) => them.map((it) => row(it.task.title, [all.name(it.last.who) && capital(all.name(it.last.who)), when(it.last.at)].filter(Boolean).join(', '), {
      key: `done ${it.task.id}`, done: true, may: all.rights.mayTakeBack(it.last), onTick: () => takeBack(it.last), onOpen: () => open(it.task.id) }));
    const part = (words, place) => at(place).length > 0 && h('section', { key: place }, words && heading(words), open_(place));
    const fresh = everything.find((it) => it.task.id === added);
    return [
      topRow(TASKS, { onClose: () => sheet.close() }),
      h('div', { class: 'body tasks', key: 'list' },
        !everything.length ? h('p', { class: 'muted' }, 'Write down what needs doing. Anyone who shares the log can see it and tick it off.')
          : !['mine', 'anyone', 'nobody'].some((it) => by.has(it)) && h('p', { class: 'muted' }, 'Nothing to do for you now.'),
        part('For you', 'mine'), part((all.isShared || by.has('mine')) && 'For anyone', 'anyone'), part('For nobody yet', 'nobody'), part('For others', 'others'),
        by.has('coming') && fold('Coming', at('coming').length, () => open_('coming')),
        doneToday.length > 0 && fold('Done today', doneToday.length, () => finished(doneToday, clock)),
        before.length > 0 && fold('Done before', 0, () => finished(before, (it) => whenShort(it, now))),
        by.has('guide') && h('section', { key: 'guide' }, heading('How things work here'), at('guide').map((it) => plainRow(it.task.title, 'info', () => open(it.task.id), it.task.id))),
        pill('Choose a ready-made one', () => turnTo(() => { choosing = true; }), { icon: 'list' }),
        fold('Reminders on this phone', 0, () => taskReminder(usualReminders()))),
      h('div', { class: 'foot', key: 'list-foot' },
        fresh && all.rights.mayChange(fresh.task) && pill(`“${fresh.task.title}”: ${all.isShared ? 'for whom and when' : 'when'}?`, () => turnTo(() => { added = null; edit(fresh.task, false); })),
        h('div', { class: 'new-task' }, h('input', { class: 'field', 'aria-label': 'New task', placeholder: 'What needs doing?', autocapitalize: 'sentences', autocomplete: 'off', enterkeyhint: 'done', maxlength: 200, value: typed,
          oninput: (e) => { typed = e.target.value; draw(); }, onkeydown: (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); add(); } } }),
        h('button', { class: 'round add', 'aria-label': 'Add', disabled: !typed.trim(), onclick: add }, icon('plus')))),
    ];
  }

  function ready(now) {
    const pick = (it) => () => turnTo(() => edit(asTask(it, () => crypto.randomUUID(), dayOf(now), app.log.baby.born ? dayFrom(app.log.baby.born) : null), true));
    return [topRow('Ready-made', { onBack: back() }), h('div', { class: 'body tasks', key: 'ready' }, h('p', { class: 'muted' }, 'Choose one, and change what you like before it is added.'),
      h('section', null, readyTasks.filter((it) => !it.guide).map((it) => plainRow(it.title, 'circle', pick(it)))),
      h('section', null, heading('How things work here'), readyTasks.filter((it) => it.guide).map((it) => plainRow(it.title, 'info', pick(it)))))];
  }

  const sheet = openSheet(TASKS, () => {
    const now = Date.now();
    const all = board();
    const everything = all.list(now);
    const it = everything.find((other) => other.task.id === one);
    if (editor) return [topRow(editor.title, { onBack: back() }), editor.view(all)];
    if (choosing) return ready(now);
    if (!it) return list(all, everything, now);
    if (page?.id !== one) page = taskPage(one, { draw, onEdit: (task) => turnTo(() => edit(task, false)), onBack: toList });
    return [topRow(it.task.title, { onBack: back() }), page.view(all, it, now)];
  }, { whole: true, tells: true, onAway: () => {
    // What was typed isn't lost to a tap beside the window. Otherwise it goes one page further out.
    if (!editor?.isChanged()) { const out = back(); if (!out) return true; out(); }
    return false;
  } });
  trying(() => book().tidy());
}

/** On the first screen: one quiet line. Nothing where there are no tasks, unless this phone wants the line. */
export function tasksLine(now) {
  const wanted = showsTasks();
  if (wanted === false) return null;
  const all = board();
  const list = all.list(now);
  if (!list.length && wanted === null) return null;
  const line = taskLine(list, all.me, now);
  return h('button', { class: 'next-pump tasks-line', key: 'tasks-line', onclick: () => openTasks() }, icon('circle-check', line ? 'accent' : 'muted'), h('span', { class: line ? null : 'muted' }, line ?? 'Nothing to do now'), icon('chevron-right', 'muted', 'small'));
}

/** From the reminder: the app is opened at #task, or told by its service worker if it is open already. [canOpen]: nobody is in the middle of anything. */
export function listenForTasks(canOpen) {
  const open = () => { if (canOpen()) openTasks(); };
  const look = () => {
    if (location.hash !== '#task') return;
    history.replaceState(null, '', location.pathname + location.search);
    open();
  };
  addEventListener('hashchange', look);
  navigator.serviceWorker?.addEventListener('message', ({ data }) => { if (data === 'open: task') open(); });
  look();
}
