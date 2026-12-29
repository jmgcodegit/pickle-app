/** What the screens can do with tasks, and what they say about it. As in the Android app (ui/tasks/TaskActions.kt). The rules are in js/tasks.js, and every change goes through js/taskbook.js. */
import { app, done, refresh, tell, trying } from './shell.js';
import { capital, clock, dateOf, shortDay } from '../domain.js';
import { listed } from '../people.js';
import { TaskBook } from '../taskbook.js';
import { ALL_DONE, celebrate, drop, fill, here } from './celebrate.js';
import { Lingering } from './linger.js';
import { isAnyDue } from './medicines.js';
import { againWords, dayOf, momentOn, placeOf, taskNow, turnWords } from '../tasks.js';

let made = null;
export function book() {
  if (made?.log !== app.log) made = { log: app.log, book: new TaskBook(app.log) };
  return made.book;
}
export const board = () => book().board;

const NOT_YOURS = 'Only whoever added it, or a parent, can change this';

/** Does [work] with its message and Undo, or says what is in the way. True if it was done. */
export const doTask = (message, work, otherwise = () => NOT_YOURS) => trying(async () => {
  const change = await work();
  if (!change) tell(otherwise());
  else if (message) done(message, () => book().undo(change));
  refresh();
  return Boolean(change);
});

/** Somebody may have been quicker, perhaps a moment ago on another phone. */
const quicker = (id) => () => { const who = book().doneBy(id); return who ? `${capital(who)} already did it` : 'That was done already'; };

const SHAKY = 400;
let finishedAt = 0;
/** Those just finished here, as they were. */
export const lingering = new Lingering();

/** Alone, everything is for whoever holds the phone. */
const isMine = (all, now) => (it) => { const place = placeOf(it, all.me, now); return place === 'mine' || (place === 'anyone' && !all.isShared); };
/** How many are for this phone's person, now: the number on the bar. */
export const countMine = (all, now) => all.list(now).filter(isMine(all, now)).length;
/** Put off until later today, it is still to be done today. */
const isPutOff = (all, now) => (it) => [...it.later].some(([who, until]) => all.me.has(who) && dayOf(until) === dayOf(now));

/** Two taps by a shaky thumb are one: the second would finish what has moved up in the list. */
export function finish(it, who = null, at = null) {
  if (!it.turn || Date.now() - finishedAt < SHAKY || lingering.hasJustMoved) return;
  finishedAt = Date.now();
  const { id } = it.task;
  const spot = here();
  const hadMine = who === null && countMine(board(), Date.now()) > 0;
  lingering.keep(id, it);
  if (!spot) fill(id);
  const work = doTask(`Done: ${it.task.title}`, () => book().done(id, it.turn.key, who, at), quicker(id));
  work.then((isDone) => {
    if (!isDone) { drop(id); return lingering.drop(id); }
    lingering.begin();
    const [all, now] = [board(), Date.now()];
    celebrate(spot, hadMine && !countMine(all, now) && !all.list(now).some(isPutOff(all, now)) && !isAnyDue(now) ? ALL_DONE : null);
  });
  return work;
}
export const goOn = (it) => doTask(null, () => book().onIt(it.task.id, it.turn.key), quicker(it.task.id));
export const letGo = (it) => trying(async () => { await book().notOnIt(it.task.id); refresh(); });
export const notNow = (it, until) => doTask(`Not now: ${it.task.title}`, () => book().later(it.task.id, it.turn.key, until), quicker(it.task.id));
export const handBack = (it, words) => doTask('It’s for anyone now', () => book().back(it.task.id, it.turn.key, words), quicker(it.task.id));
export const tick = (it, step, on) => trying(async () => { if (on) fill(step); await book().tick(it.task.id, step, on); refresh(); });
export const comment = (it, words) => doTask(null, () => book().say(it.task.id, words));
export const removeTask = (task) => doTask(`Deleted: ${task.title}`, () => book().delete(task.id));
/** [isShaky]: the very circle that was tapped to finish it. */
export const takeBack = (deed, isShaky = false) => (isShaky && Date.now() - finishedAt < SHAKY) || lingering.hasJustMoved || trying(async () => { await book().remove(deed); refresh(); });
/** [before] null: it is new. */
export const saveTask = (before, after) => (before ? doTask(`Changed: ${after.title}`, () => book().change(before, after)) : doTask(null, () => book().add(after)));

const bare = (title) => ({ id: crypto.randomUUID(), title, steps: [], how: '', people: null, onlyThem: false, plan: null, remind: [0], nag: null, guide: false, by: '', at: 0 });
export const newTask = (title, plan = null) => ({ ...bare(title), plan });

/** What was said (js/words.js), as a task. */
export function saidTask({ title, whom, plan }) {
  const { names, id, idsOf } = { ...board(), idsOf: (it) => board().idsOf(it) };
  const known = whom && [...names].find(([, name]) => name.toLowerCase() === whom.toLowerCase());
  // Alone nobody has to be told whose it is.
  const people = whom === null ? null : whom === 'me' ? (names.size > 1 && id ? [id] : null) : known ? [...idsOf(known[0])] : null;
  return { ...bare(title), people, plan };
}
/** "Buy nappies. Tomorrow, 10 am, for Nana". */
export function described(task, now = Date.now()) {
  const all = board();
  const at = (task.plan && againWords(task.plan)) ?? turnWords(taskNow(task, [], now).turn, now) ?? 'Whenever';
  return `${task.title}. ${[at, all.isShared && task.people && `for ${whom(all, task.people)}`].filter(Boolean).join(', ')}`;
}
/** Says what became of it, as nobody filled in a form. */
export const addSaid = (task) => doTask(`On the list: ${described(task)}`, () => book().add(task));

/** For "Tomorrow": as late as people begin to think about it. */
export const tomorrowMorning = (now) => momentOn(dayOf(now) + 1, 9 * 60);

/** "Nana and Dad", "you", "anyone" or "nobody yet". @param {import('../taskbook.js').Board} all */
export const whom = (all, people) => (people === null ? 'anyone' : !people.length ? 'nobody yet' : listed([...new Set(people.map((it) => all.name(it) ?? 'someone'))].sort((a, b) => (b === 'you') - (a === 'you'))));

export const onItWords = (all, { onIt }) => { const name = onIt && all.name(onIt.who); return onIt && (name === 'you' ? 'you’re on it' : `${name ?? 'someone'} is on it`); };

/** "Was for 8 pm · Nana is on it · 2 of 6 steps". [withWhom]: where the heading above doesn't say so. */
export function under(all, it, now, withWhom) {
  const { length } = it.task.steps;
  return capital([
    it.turn && turnWords(it.turn, now), onItWords(all, it), withWhom && !it.onIt && `for ${whom(all, it.people)}`,
    length > 0 && (it.ticked.size ? `${it.ticked.size} of ${length} steps` : `${length} ${length === 1 ? 'step' : 'steps'}`),
  ].filter(Boolean).join(' · '));
}

/** "2:10 pm", or with the day if that isn't today. */
export const whenShort = (at, now) => (dayOf(at) === dayOf(now) ? clock(at) : `${shortDay(dateOf(at), now)}, ${clock(at)}`);
/** The same within a sentence. */
export const whenWithin = (at, now) => whenShort(at, now).replace('Yesterday', 'yesterday');
