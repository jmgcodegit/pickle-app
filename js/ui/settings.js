/** A short list of what can be set. Each row has a file of its own in settings/, and opens in place. */
import { h } from './dom.js';
import { icon } from './pictures.js';
import { go } from './shell.js';
import { room } from './size.js';
import { openAt } from './settings/category.js';
import { babySettings } from './settings/baby.js';
import { reminderSettings } from './settings/reminders.js';
import { forgetTrouble } from './admin.js';
import { sharingSettings } from './settings/sharing.js';
import { backupSettings } from './settings/backups.js';
import { trackingSettings } from './settings/tracking.js';
import { helpSettings } from './settings/help.js';
import { lookSettings } from './settings/look.js';
import { aboutSettings } from './settings/about.js';

/** From another screen, go('settings', 'baby') opens one of them: the first word given to category() is its name. */
export const settings = { class: 'padded', name: 'Settings', view: () => view(), entered: (again, at) => { forgetTrouble(); openAt(at); } };

const view = () => [
  // It isn't in the bar, so the way back is here, but where the bar is at the side.
  h('div', { class: 'page-top' }, !room() && h('button', { class: 'round', 'aria-label': 'Back to Now', onclick: () => go('now') }, icon('chevron-left', 'muted')), h('h1', { class: 'large-title' }, 'Settings')),
  h('div', { class: 'categories' }, babySettings(), reminderSettings(), sharingSettings(), backupSettings(), trackingSettings(), helpSettings(), lookSettings(), aboutSettings()),
];
