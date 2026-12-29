/** Adding or changing a task: only the title has to be there. The rest is folded away, each part with what it says now. As in the Android app (ui/tasks/TaskEditor.kt). */
import { h } from './dom.js';
import { choices, foldRow, pill } from './bits.js';
import { clockFields } from './clock.js';
import { badges, marks } from './marks.js';
import { app } from './shell.js';
import { onThis } from './device.js';
import { board } from './taskwork.js';
import { capital, dayName } from '../domain.js';
import { listed } from '../people.js';
import { timeOfDay } from '../pump.js';
import { WEEKDAYS, againWords, dateFor, dayFrom, dayOf, momentOn, weekday } from '../tasks.js';

const ON_OFF = [[false, 'Off'], [true, 'On']];
const EVERY_DAY = [1, 2, 3, 4, 5, 6, 7];
const COUNTS = { hours: [4, 6, 8, 12, 24, 48], days: [2, 3, 4, 5, 7, 10], weeks: [1, 2, 3, 4] };
const FIRST = { hours: 24, days: 2, weeks: 1 };
const BEFORES = [[0, 'When it’s due'], [30, '30 min before'], [60, '1 hour before'], [24 * 60, '1 day before']];
const NAGS = [[null, 'Just once'], [30, 'After 30 min'], [60, 'After 1 hour'], [180, 'After 3 hours']];
const numbers = (list) => [...new Set(list)].sort((a, b) => a - b);

const before = (minutes) => BEFORES.find(([it]) => it === minutes)?.[1] ?? (minutes % (24 * 60) ? `${minutes} min before` : `${minutes / (24 * 60)} days before`);
const reminderWords = ({ remind, nag }) => (remind.length ? `${capital(listed(numbers(remind).map((it) => before(it).toLowerCase())))}${nag === null ? '' : ', and again if it isn’t done'}` : 'None');

/** A line that hasn't changed stays the same step, so that its tick stays. */
function stepsOf(text, { steps }) {
  const left = [...steps];
  return text.split('\n').map((it) => it.trim()).filter(Boolean).map((line) => {
    const at = left.findIndex((it) => it.text === line);
    return at < 0 ? { id: crypto.randomUUID().slice(0, 8), text: line } : left.splice(at, 1)[0];
  });
}

/** Any number of them: [[key, words, whether it is chosen, what a tap does], ...]. */
const several = (name, list) => h('div', { class: 'wrap', role: 'group', 'aria-label': name }, list.map(([key, words, on, onclick]) => h('button', { class: 'choice', key, 'aria-pressed': String(Boolean(on)), onclick }, words)));
const quiet = (words) => h('p', { class: 'muted small' }, onThis(words));

/** @param {import('../tasks.js').Task} begun */
export function taskEditor(begun, isNew, draw, onSave) {
  let task = begun;
  let { title } = begun;
  let steps = begun.steps.map((it) => it.text).join('\n');
  let otherDay = false;
  let saved = false;
  const open = new Set(begun.guide ? ['How to do it'] : []);
  const today = dayOf(Date.now());
  const set = (change) => { document.activeElement?.blur(); task = { ...task, ...change }; draw(); };
  const plan = (change) => set({ plan: { ...task.plan, ...change } });
  const now = () => ({ ...task, title: title.trim(), steps: stepsOf(steps, begun), how: task.how.trim(), onlyThem: task.onlyThem && Boolean(task.people?.length) });

  const looks = () => JSON.stringify([task, title, steps]);
  const atFirst = looks();

  function save() {
    // Two taps by a shaky thumb are one.
    if (saved || !title.trim()) return;
    saved = true;
    onSave(now());
  }

  const part = (name, says, inside) => h('section', { class: 'tasks-fold', key: name }, foldRow(open.has(name), () => { if (!open.delete(name)) open.add(name); draw(); }, h('span', null, h('b', { class: 'line' }, name), h('span', { class: 'muted small line' }, says))),
    open.has(name) && h('div', { class: 'stack loose' }, inside()));

  function forWhom(all) {
    // Someone with two phones is one person.
    const people = [...Map.groupBy([...all.names], ([, name]) => name.toLowerCase()).values()].map((same) => [same.map(([id]) => id), same.some(([id]) => all.me.has(id)) ? 'Me' : same[0][1]]).sort((a, b) => (b[1] === 'Me') - (a[1] === 'Me'));
    const chosen = task.people ?? [];
    return h('div', { class: 'stack', key: 'whom' }, h('h2', null, 'For'), several('For', [
      ['anyone', 'Anyone', task.people === null, () => set({ people: null })],
      ...people.map(([ids, name]) => { const on = chosen.some((it) => ids.includes(it)); return [ids[0], h('span', { class: 'with-icon' }, badges(marks(app.log), ids), name), on, () => set({ people: on ? chosen.filter((it) => !ids.includes(it)) : [...chosen, ...(name === 'Me' ? [all.id] : ids)] })]; }),
      ...(all.rights.everything ? [['nobody', 'Nobody yet', task.people?.length === 0, () => set({ people: [] })]] : []),
    ]), chosen.length > 0 && [h('p', null, 'Only they see it'), choices('Only they see it', ON_OFF, task.onlyThem, (onlyThem) => set({ onlyThem })),
      quiet('And whoever can change everything. It is only hidden on the screen: what must stay unseen doesn’t belong here.')]);
  }

  function when() {
    const at = task.plan;
    const again = at?.again;
    const isOther = otherDay || (at && at.day !== today && at.day !== today + 1);
    const on = (day) => { otherDay = false; set({ plan: { time: null, again: null, ...at, day } }); };
    return h('div', { class: 'stack', key: 'when' }, h('h2', null, again ? 'From' : 'When'),
      choices('Which day', [...(again ? [] : [['whenever', 'Whenever']]), [today, 'Today'], [today + 1, 'Tomorrow'], ['other', isOther && at ? dayName(dateFor(at.day)) : 'Another day']], isOther ? 'other' : at ? at.day : 'whenever',
        (it) => { if (it === 'whenever') { otherDay = false; set({ plan: null }); } else if (it === 'other') { otherDay = true; if (at) draw(); else set({ plan: { day: today + 2, time: null, again: null } }); } else on(it); }, { wrap: true }),
      isOther && h('input', { class: 'field', type: 'date', key: 'day', 'aria-label': 'Day', value: dateFor(at?.day ?? today), min: again ? null : dateFor(today), onchange: (e) => { const day = dayFrom(e.target.value); if (day !== null) plan({ day }); } }),
      at && [choices('What time', [[false, again ? 'Some time' : 'Some time that day'], [true, at.time === null ? 'At a time' : `At ${timeOfDay(at.time)}`]], at.time !== null, (timed) => plan({ time: timed ? at.time ?? 9 * 60 : null })),
        at.time !== null && clockFields(momentOn(today, at.time), 'At', (time) => { const [hour, minute] = time.split(':').map(Number); plan({ time: hour * 60 + minute }); })]);
  }

  function howOften() {
    const { again, day } = task.plan;
    const how = !again ? 'once' : again.days ? (again.days.length === 7 ? 'daily' : 'days') : 'every';
    const next = { once: () => null, daily: () => ({ days: EVERY_DAY }), days: () => (how === 'days' ? again : { days: [weekday(day)] }), every: () => (again?.every ? again : { every: 24, unit: 'hours', fromLast: true }) };
    return [choices('Again', [['once', 'Only once'], ['daily', 'Every day'], ['days', 'Certain days'], ['every', 'Every so often']], how, (it) => plan({ again: next[it]() }), { wrap: true }),
      how === 'days' && several('Which days', WEEKDAYS.map((name, i) => [name, name, again.days.includes(i + 1), () => {
        const days = again.days.includes(i + 1) ? again.days.filter((it) => it !== i + 1) : numbers([...again.days, i + 1]);
        if (days.length) plan({ again: { days } });
      }])),
      how === 'every' && [choices('Hours, days or weeks', [['hours', 'Hours'], ['days', 'Days'], ['weeks', 'Weeks']], again.unit, (unit) => { if (unit !== again.unit) plan({ again: { ...again, unit, every: FIRST[unit] } }); }),
        choices('How many', numbers([...COUNTS[again.unit], again.every]).map((it) => [it, String(it)]), again.every, (every) => plan({ again: { ...again, every } }), { wrap: true }),
        h('p', null, 'Counted'), choices('Counted', [[true, 'From the last time'], [false, 'By the clock']], again.fromLast, (fromLast) => plan({ again: { ...again, fromLast } }))]];
  }

  const reminders = () => [
    several('Reminders', [['none', 'None', !task.remind.length, () => set({ remind: [], nag: null })],
      ...numbers([...BEFORES.map(([it]) => it), ...task.remind]).map((it) => { const on = task.remind.includes(it); return [it, before(it), on, () => set({ remind: on ? task.remind.filter((other) => other !== it) : numbers([...task.remind, it]) })]; })]),
    task.remind.length > 0 && [h('p', null, 'And if it isn’t done, again'), choices('And if it isn’t done, again', NAGS, task.nag, (nag) => set({ nag }), { wrap: true })],
    quiet(`${task.plan.time === null ? 'Some time that day is 9 am for a reminder. ' : ''}None come between 10 pm and 7 am, unless you chose a time in the night. Each phone can switch them off.`),
    quiet('An iPhone, an iPad or a computer gets them only if an Android phone in this log sends them: see Reminders on this phone, at the end of the list.')];

  function howTo() {
    const area = (name, value, rows, hint, oninput) => h('textarea', { class: 'field', rows, autocapitalize: 'sentences', 'aria-label': name, placeholder: hint, value, oninput });
    return [h('div', { class: 'stack' }, quiet('Steps, one on each line, for someone who has never done it'),
      area('Steps', steps, Math.min(Math.max(steps.split('\n').length + 1, 4), 9), 'Unplug it\nPour the water out', (e) => { steps = e.target.value; draw(); })),
    h('div', { class: 'stack' }, quiet('Anything else'), area('Anything else', task.how, 3, 'Where things are, what to look out for', (e) => { task = { ...task, how: e.target.value }; draw(); }))];
  }
  function howSays() {
    const { length } = stepsOf(steps, begun);
    return [length > 0 && `${length} ${length === 1 ? 'step' : 'steps'}`, task.how.trim() && 'notes'].filter(Boolean).join(' and ') || 'Nothing yet';
  }

  return {
    title: isNew ? 'New task' : 'Change',
    isChanged: () => looks() !== atFirst,
    view: (all = board()) => [
      h('div', { class: 'body editor-of-task', key: `edit ${begun.id}` },
        h('input', { class: 'field', key: 'title', 'aria-label': 'What needs doing', placeholder: 'What needs doing?', autocapitalize: 'sentences', autocomplete: 'off', maxlength: 200, value: title, oninput: (e) => { title = e.target.value; draw(); } }),
        !task.guide && [all.isShared && forWhom(all), when(), task.plan && part('Again', againWords(task.plan) ?? 'Only once', howOften), task.plan && part('Reminders', reminderWords(task), reminders)],
        part('How to do it', howSays(), howTo),
        h('div', { class: 'stack', key: 'guide' }, h('p', null, 'Only instructions'), choices('Only instructions', ON_OFF, task.guide, (guide) => set({ guide })), quiet('Nothing to tick off. It stays under “How things work here”.'))),
      h('div', { class: 'foot', key: 'save' }, pill('Save', save, { main: true, disabled: !title.trim() }))],
  };
}
