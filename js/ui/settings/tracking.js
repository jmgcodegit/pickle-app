import { h } from '../dom.js';
import { icon } from '../pictures.js';
import { choices, switchRow } from '../bits.js';
import { refresh } from '../shell.js';
import { setShowsMedicines, setShowsTasks, setTracksPumping, setTracksSleep, showsMedicines, showsTasks, tracksPumping, tracksSleep } from '../prefs.js';
import { openPumpPlan, planInBrief } from '../pumpplan.js';
import { hasMedicines, isOpen, medicinesInBrief, openMedicines } from '../medicines.js';
import { stopPumpReminder, taskReminder } from '../remind.js';
import { TASKS, openTasks, usualReminders } from '../tasks.js';
import { board } from '../taskwork.js';
import { category, line, quiet } from './category.js';

function tracked() {
  const all = ['Feeds', 'nappies', 'notes', tracksSleep() && 'sleep', tracksPumping() && 'pumping', hasMedicines() && 'medicines'].filter(Boolean);
  return line(`${all.slice(0, -1).join(', ')} and ${all.at(-1)}`);
}

export const trackingSettings = () => category('tracking', 'What you track', 'list', tracked(), () => [
  h('p', null, 'Track sleep'),
  choices('Track sleep', [[false, 'Off'], [true, 'On']], tracksSleep(), (on) => { setTracksSleep(on); refresh(); }),
  quiet('Turning it off only hides it: what is in the log stays there.'),
  h('p', null, 'Pumping'),
  choices('Pumping', [[false, 'Off'], [true, 'On']], tracksPumping(), (on) => { setTracksPumping(on); if (!on) stopPumpReminder(); refresh(); }),
  quiet('For whoever pumps: a button to log it, and when the next one is planned. It never counts as a feed.'),
  isOpen() && [h('button', { class: 'setting-row', key: 'medicines', onclick: () => openMedicines() }, h('span', null, h('span', { class: 'line' }, 'Medicines'), h('span', { class: 'muted small line' }, medicinesInBrief())), icon('chevron-right', 'muted')),
    hasMedicines() && switchRow('Medicines on the first screen', 'One line with the next one.', showsMedicines(), (on) => { setShowsMedicines(on); refresh(); })],
  tracksPumping() && h('button', { class: 'setting-row', key: 'plan', onclick: () => openPumpPlan() }, h('span', null, h('span', { class: 'line' }, 'Pumping plan and reminder'), h('span', { class: 'muted small line' }, planInBrief())), icon('chevron-right', 'muted')),
  h('p', null, 'Tasks on the first screen'),
  choices('Tasks on the first screen', [[false, 'Off'], [true, 'On']], showsTasks() ?? !board().isEmpty, (on) => { setShowsTasks(on); refresh(); }),
  quiet('One line with what is for you, once there is something to do.'),
  h('button', { class: 'setting-row', key: 'tasks', onclick: () => openTasks() }, h('span', null, h('span', { class: 'line' }, TASKS), h('span', { class: 'muted small line' }, 'The list, for everyone who shares the log')), icon('chevron-right', 'muted')),
  !board().isEmpty && taskReminder(usualReminders()),
]);
