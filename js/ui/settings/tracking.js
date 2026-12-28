import { h } from '../dom.js';
import { icon } from '../pictures.js';
import { choices } from '../bits.js';
import { refresh } from '../shell.js';
import { setTracksPumping, setTracksSleep, tracksPumping, tracksSleep } from '../prefs.js';
import { openPumpPlan, planInBrief } from '../pumpplan.js';
import { stopPumpReminder } from '../remind.js';
import { category, line, quiet } from './category.js';

function tracked() {
  const all = ['Feeds', 'nappies', 'notes', tracksSleep() && 'sleep', tracksPumping() && 'pumping'].filter(Boolean);
  return line(`${all.slice(0, -1).join(', ')} and ${all.at(-1)}`);
}

export const trackingSettings = () => category('tracking', 'What you track', 'list', tracked(), () => [
  h('p', null, 'Track sleep'),
  choices('Track sleep', [[false, 'Off'], [true, 'On']], tracksSleep(), (on) => { setTracksSleep(on); refresh(); }),
  quiet('Turning it off only hides it: what is in the log stays there.'),
  h('p', null, 'Pumping'),
  choices('Pumping', [[false, 'Off'], [true, 'On']], tracksPumping(), (on) => { setTracksPumping(on); if (!on) stopPumpReminder(); refresh(); }),
  quiet('For whoever pumps: a button to log it, and when the next one is planned. It never counts as a feed.'),
  tracksPumping() && h('button', { class: 'setting-row', key: 'plan', onclick: () => openPumpPlan() }, h('span', null, h('span', { class: 'line' }, 'Pumping plan and reminder'), h('span', { class: 'muted small line' }, planInBrief())), icon('chevron-right', 'muted')),
]);
