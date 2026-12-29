/** Made-up tasks for the made-up log (?pretend&tasks), for trying out the screens. */
import { DAY, HOUR, MINUTE } from '../domain.js';
import { asTask, readyTasks } from '../readytasks.js';
import { DEED, TASK, dayOf, deedPaper, onItPlace, taskPaper, tickPlace } from '../tasks.js';

export function madeUpTasks(log, space) {
  for (const [id, name] of [['mum', 'Mum'], ['dad', 'Dad'], ['gran', 'Grandma']]) log.people.set(id, { id, name });
  const now = Date.now();
  const today = dayOf(now);
  let step = 0;
  const task = (id, title, more = {}) => ({ id, title, steps: [], how: '', people: null, onlyThem: false, plan: null, remind: [0], nag: null, guide: false, ...more });
  const ready = (id, title, more = {}) => ({ ...asTask(readyTasks.find((it) => it.title === title), () => `step${step++}`, today, null), id, ...more });
  const mine = space.me;
  const by = (who, write) => { space.me = () => who; write(); space.me = mine; };
  const add = (it, who, ago) => by(who, () => space.save(TASK, taskPaper(it), now - ago, it.id));
  const deed = (id, about, did, who, ago, more = {}) => by(who, () => space.save(DEED, deedPaper({ task: about, did, who, turn: '', text: '', until: 0, step: '', people: null, ...more }), now - ago, id));
  const water = ready('water', 'Change the steriliser water', { people: ['mum'] });
  add(water, 'dad', 3 * DAY);
  deed('changed', 'water', 'done', 'dad', 24 * HOUR + 20 * MINUTE);
  for (const { id } of water.steps.slice(0, 2)) deed(tickPlace('water', id), 'water', 'ticked', 'mum', 5 * MINUTE, { turn: 'changed', step: id });
  deed('tablets', 'water', 'said', 'gran', 26 * HOUR, { text: 'The tablets are nearly gone.' });
  add(task('visitor', 'Ring the health visitor', { people: ['mum'] }), 'mum', 2 * DAY);
  add(task('nappies', 'Buy nappies'), 'mum', DAY);
  add(ready('bag', 'Refill the changing bag'), 'dad', DAY);
  add(task('wipes', 'Order more wipes', { people: [] }), 'mum', 20 * HOUR);
  add(task('washing', 'Hang up the washing', { people: ['gran'] }), 'dad', 3 * HOUR);
  deed(onItPlace('washing', 'gran'), 'washing', 'on_it', 'gran', 12 * MINUTE);
  add(task('grows', 'Wash the babygrows', { people: ['dad'], plan: { day: today + 1, time: null, again: { every: 3, unit: 'days', fromLast: true } } }), 'mum', 2 * DAY);
  add(task('bin', 'Empty the nappy bin', { plan: { day: today - 3, time: null, again: { days: [1, 2, 3, 4, 5, 6, 7] } } }), 'dad', 3 * DAY);
  deed('emptied', 'bin', 'done', 'gran', 2 * HOUR, { turn: new Date(today * DAY).toISOString().slice(0, 10) });
  add(ready('bottle', 'How to make up a bottle'), 'dad', 3 * DAY);
}
