/** What was just done, inside a sheet that stays open: the message on the page itself would be hidden behind it. */
import { h } from './dom.js';
import { action } from './bits.js';
import { app, carryOut, write } from './shell.js';
import { undoing } from '../domain.js';

export function notices(redraw) {
  let shown = null;
  const say = (message, about = {}) => { shown = message && { message, ...about }; redraw(); };
  return {
    say,
    /** Writes a change (see domain.js), and says so if it failed or [message] is given. True once it is on the phone. */
    async commit(change, message = null, offer = null) {
      if (!change) return true;
      if (!(await carryOut(change, { quietly: true }))) return void say(app.log.trouble ?? 'That couldn’t be saved. Please try again.', { trouble: true });
      if (!change.undo) say(change.message);
      else if (message) say(message, { undo: change.undo, offer });
      return true;
    },
    view: () => h('div', { class: 'notice-place', role: 'status', 'aria-live': 'polite' }, shown && h('div', { class: `notice${shown.trouble ? ' trouble' : ''}` }, h('p', null, shown.message),
      shown.undo && action('Undo', async () => { const back = undoing(shown.undo, app.log.entries, Date.now()); if (await write(back)) say(back.done ? null : back.message); }),
      shown.offer && action(shown.offer[0], shown.offer[1]),
      !shown.undo && action('OK', () => say(null)))),
  };
}
