/** The tasks: the list, which is a place in the bar, and on top of it one of them, that one being changed, or the ready-made ones to choose from. As in the Android app (ui/tasks/TasksPage.kt). */
import { h } from './dom.js';
import { icon } from './pictures.js';
import { foldRow, pill } from './bits.js';
import { tickCircle } from './celebrate.js';
import { app, go, openSheet, refresh, trying } from './shell.js';
import { badges, marks } from './marks.js';
import { taskReminder } from './remind.js';
import { taskEditor } from './taskeditor.js';
import { taskPage } from './taskpage.js';
import { board, book, countMine, finish, lingering, newTask, saveTask, takeBack, under, whenShort } from './taskwork.js';
import { capital, clock } from '../domain.js';
import { asTask, readyTasks } from '../readytasks.js';
import { dayFrom, dayOf, inOrder, placeOf } from '../tasks.js';
import { typedTask } from '../words.js';

export const TASKS = 'To do';

/** At the top of each page that lies on the list. */
const topRow = (title, onBack) => h('div', { class: 'top-row', key: 'top' }, h('button', { class: 'round', 'aria-label': 'Back', onclick: onBack }, icon('chevron-left', 'muted')), h('h1', { class: 'large-title' }, title));

/** The circle finishes it, and the words open it. */
const row = (title, below, { done = false, may, onTick, onOpen, key, lingers = false, by = null }) => h('div', { class: done ? 'task was-done' : 'task', key, 'data-lingers': lingers },
  h('button', { class: 'round', role: 'checkbox', 'aria-checked': String(done), 'aria-label': `Done: ${title}`, disabled: !may, onclick: onTick }, tickCircle(done, key)),
  h('button', { class: 'words', onclick: onOpen }, h('b', null, title), below && h('span', { class: 'muted small line' }, below)), by);

const plainRow = (title, picture, onclick, key = title) => h('button', { class: 'setting-row', onclick, key }, icon(picture, 'muted'), h('span', null, title), icon('chevron-right', 'muted', 'small'));

const heading = (words) => h('h2', { class: 'accent' }, words);

/** What this phone's person is reminded of if nobody has said. */
export const usualReminders = () => (board().rights.everything ? 'anyone' : 'mine');

// The list

/** What was just typed, which can be asked about at once. */
let added = null;
let typed = '';
const opened = new Set();

export const tasks = {
  class: 'padded standing', name: 'Tasks', view: () => list(board(), Date.now()),
  entered: (again) => { if (!again) { opened.clear(); added = null; } trying(() => book().tidy()); },
  sign: () => { const count = countMine(board(), Date.now()); return count ? { count, says: `${count} for you` } : null; },
};

function add() {
  const now = Date.now();
  if (!typed.trim()) return;
  // "Buy nappies tomorrow at 10" says when as well.
  const { title, plan } = typedTask(typed, now);
  const task = newTask(title, plan);
  saveTask(null, task).then((saved) => { if (saved) { added = task.id; refresh(); } });
  typed = '';
  const field = document.querySelector('.page-foot .new-task input');
  if (field) field.value = '';
  refresh();
}

const fold = (name, count, inside) => h('section', { class: 'tasks-fold', key: name }, foldRow(opened.has(name), () => { if (!opened.delete(name)) opened.add(name); refresh(); }, h('span', { class: 'muted strong' }, count ? `${name} (${count})` : name)),
  opened.has(name) && h('div', null, inside()));

function list(all, now) {
  const everything = all.list(now);
  const who = marks(app.log);
  const by = Map.groupBy(everything.toSorted(inOrder), (it) => placeOf(it, all.me, now));
  const at = (place) => by.get(place) ?? [];
  // Just ticked off here, and still in their place for a moment. Taken back meanwhile, they are what they were.
  const staying = lingering.all.filter((was) => { const it = everything.find((one) => one.task.id === was.task.id); return it && it.turn?.key !== was.turn.key; });
  const today = dayOf(now);
  const doneToday = everything.filter((it) => it.last && dayOf(it.last.at) === today && ['done', 'coming'].includes(placeOf(it, all.me, now)));
  const before = at('done').filter((it) => !doneToday.includes(it));
  const latest = (id) => everything.find((it) => it.task.id === id)?.last;
  const stillThere = (place, about) => staying.filter((it) => placeOf(it, all.me, now) === place).map((it) => [it, () => row(it.task.title, about(it), {
    key: it.task.id, done: true, lingers: true, may: true, onTick: () => { const last = latest(it.task.id); if (last && all.rights.mayTakeBack(last)) takeBack(last, true); }, onOpen: () => openTask(it.task.id) })]);
  /** Whoever is on it, or whom it is for. In the first part all are for whoever looks. */
  const whose = (it, place) => badges(who, it.onIt ? [it.onIt.who] : place === 'mine' && it.people?.length === 1 ? null : it.people);
  const open = (place) => {
    const about = (it) => under(all, it, now, place === 'others' || (place === 'coming' && all.isShared));
    return [...at(place).map((it) => [it, () => row(it.task.title, about(it), { key: it.task.id, by: whose(it, place), may: all.rights.mayDo(it), onTick: () => finish(it), onOpen: () => openTask(it.task.id) })]), ...stillThere(place, about)]
      .sort(([a], [b]) => inOrder(a, b)).map(([, draw]) => draw());
  };
  const finished = (them, when) => them.map((it) => row(it.task.title, [all.name(it.last.who) && capital(all.name(it.last.who)), when(it.last.at)].filter(Boolean).join(', '), {
    key: `done ${it.task.id}`, done: true, by: badges(who, [it.last.who]), may: all.rights.mayTakeBack(it.last), onTick: () => takeBack(it.last), onOpen: () => openTask(it.task.id) }));
  const has = (place) => by.has(place) || staying.some((it) => placeOf(it, all.me, now) === place);
  const part = (words, place) => has(place) && h('section', { key: place }, words && heading(words), open(place));
  const fresh = everything.find((it) => it.task.id === added);
  return h('div', { class: 'standing-page' },
    h('h1', { class: 'large-title' }, TASKS),
    h('div', { class: 'body tasks', key: 'list' },
      !everything.length ? h('p', { class: 'muted' }, 'Write down what needs doing. Anyone who shares the log can see it and tick it off.')
        : !['mine', 'anyone', 'nobody'].some(has) && h('p', { class: 'muted' }, 'Nothing to do for you now.'),
      part('For you', 'mine'), part((all.isShared || has('mine')) && 'For anyone', 'anyone'), part('For nobody yet', 'nobody'), part('For others', 'others'),
      by.has('coming') && fold('Coming', at('coming').length, () => open('coming')),
      doneToday.length > 0 && fold('Done today', doneToday.length, () => finished(doneToday, clock)),
      before.length > 0 && fold('Done before', 0, () => finished(before, (it) => whenShort(it, now))),
      by.has('guide') && h('section', { key: 'guide' }, heading('How things work here'), at('guide').map((it) => plainRow(it.task.title, 'info', () => openTask(it.task.id), it.task.id))),
      pill('Choose a ready-made one', () => openTask('', { choosing: true }), { icon: 'list' }),
      fold('Reminders on this phone', 0, () => taskReminder(usualReminders()))),
    h('div', { class: 'foot page-foot', key: 'list-foot' },
      fresh && all.rights.mayChange(fresh.task) && pill(`“${fresh.task.title}”: ${all.isShared ? 'for whom and when' : 'when'}?`, () => { added = null; openTask(fresh.task.id, { changing: true }); }),
      h('div', { class: 'new-task' }, h('input', { class: 'field', 'aria-label': 'New task', placeholder: 'What needs doing?', autocapitalize: 'sentences', autocomplete: 'off', enterkeyhint: 'done', maxlength: 200, value: typed,
        oninput: (e) => { typed = e.target.value; refresh(); }, onkeydown: (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); add(); } } }),
      h('button', { class: 'round add', 'aria-label': 'Add', disabled: !typed.trim(), onclick: add }, icon('plus')))));
}

// On top of it

/** One task. [changing]: straight to what can be changed, and then back to the list. [choosing]: the ready-made ones, instead of a task. */
function openTask(id, { changing = false, choosing = false } = {}) {
  let editor = null;
  let page = null;

  const draw = () => sheet.draw();
  const turnTo = (change) => { document.activeElement?.blur(); change(); draw(); sheet.dialog.querySelector('.body')?.scrollTo(0, 0); };
  const toList = () => sheet.close();
  /** One page further out. */
  const back = () => (editor && !changing ? turnTo(() => { editor = null; }) : toList());
  const edit = (task, isNew) => { editor = taskEditor(task, isNew, draw, (after) => { saveTask(isNew ? null : task, after); if (isNew || changing) toList(); else turnTo(() => { editor = null; }); }); };

  function ready(now) {
    const pick = (it) => () => turnTo(() => edit(asTask(it, () => crypto.randomUUID(), dayOf(now), app.log.baby.born ? dayFrom(app.log.baby.born) : null), true));
    return [topRow('Ready-made', back), h('div', { class: 'body tasks', key: 'ready' }, h('p', { class: 'muted' }, 'Choose one, and change what you like before it is added.'),
      h('section', null, readyTasks.filter((it) => !it.guide).map((it) => plainRow(it.title, 'circle', pick(it)))),
      h('section', null, heading('How things work here'), readyTasks.filter((it) => it.guide).map((it) => plainRow(it.title, 'info', pick(it)))))];
  }

  if (changing) { const it = board().tasks.find((one) => one.id === id); if (it) edit(it, false); }
  const sheet = openSheet(choosing ? 'Ready-made tasks' : 'A task', () => {
    const now = Date.now();
    const all = board();
    if (editor) return [topRow(editor.title, back), editor.view(all)];
    if (choosing) return ready(now);
    const it = all.list(now).find((other) => other.task.id === id);
    if (!it) return [topRow(TASKS, back), h('div', { class: 'body' }, h('p', null, 'It isn’t on the list any more.'))];
    page ??= taskPage(id, { draw, onEdit: (task) => turnTo(() => edit(task, false)), onBack: toList });
    return [topRow(it.task.title, back), page.view(all, it, now)];
  }, { whole: true, tells: true, onAway: () => {
    // What was typed isn't lost to a tap beside the window. Otherwise it goes one page further out.
    if (!editor) return true;
    if (!editor.isChanged()) { if (changing) return true; back(); }
    return false;
  } });
}

/** From the reminder: the app is opened at #task, or told by its service worker if it is open already. [canOpen]: nobody is in the middle of anything. */
export function listenForTasks(canOpen) {
  const open = () => { if (canOpen()) go('tasks'); };
  const look = () => {
    if (location.hash !== '#task') return;
    history.replaceState(null, '', location.pathname + location.search);
    open();
  };
  addEventListener('hashchange', look);
  navigator.serviceWorker?.addEventListener('message', ({ data }) => { if (data === 'open: task') open(); });
  look();
}
