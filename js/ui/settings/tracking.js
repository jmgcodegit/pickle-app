import { h } from '../dom.js';
import { choices } from '../bits.js';
import { refresh } from '../shell.js';
import { setTracksSleep, tracksSleep } from '../prefs.js';
import { category, line, quiet } from './category.js';

export const trackingSettings = () => category('tracking', 'What you track', 'list', line(tracksSleep() ? 'Feeds, nappies, notes and sleep' : 'Feeds, nappies and notes'), () => [
  h('p', null, 'Track sleep'),
  choices('Track sleep', [[false, 'Off'], [true, 'On']], tracksSleep(), (on) => { setTracksSleep(on); refresh(); }),
  quiet('Turning it off only hides it: what is in the log stays there.'),
]);
