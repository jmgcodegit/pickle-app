/** How sharing is going, in plain words: a quiet sign on the first screen, and one under Settings, Sharing. */
import { h } from './dom.js';
import { icon } from './pictures.js';
import { app, go } from './shell.js';
import { onThis } from './device.js';
import { privateQuestion } from './private.js';

const WAIT = 5_000;
let unsettledSince = null;

const waitingWords = (count) => (count === 1 ? '1 thing is waiting to be sent' : `${count} things are waiting to be sent`);

/** [others]: how many share it besides this phone. */
export function sharingWords(sharing, others = 1) {
  const [picture, state, about] = wordsFor(sharing, others);
  return [picture, state, onThis(about)];
}

function wordsFor({ on, state, message, waiting }, others) {
  if (!on) return ['smartphone', 'Not shared', 'This log is only on this phone.'];
  switch (state) {
    case 'live': return waiting ? ['upload', 'Sending', `${waitingWords(waiting)}.`] : ['check', 'Live', others > 1 ? 'All your phones have the same log.' : others ? 'Both phones have the same log.' : 'Everything is sent.'];
    case 'offline': return ['circle-alert', 'Offline', `Everything is saved on this phone. ${waiting ? `${waitingWords(waiting)}, and will go as soon as there’s a connection.` : 'It catches up as soon as there’s a connection.'}`];
    case 'trouble': return ['circle-alert', 'Sharing needs a look', message || 'Something went wrong. It will keep trying, and everything is saved on this phone.'];
    default: return ['upload', 'Connecting', waiting ? `${waitingWords(waiting)}.` : 'One moment.'];
  }
}

/** Nothing at all while sharing works, or has only just stopped. */
export function sharingSign() {
  const { on, state, waiting } = app.log.sharing;
  const asked = on && state !== 'trouble' && privateQuestion();
  if (asked) return h('button', { class: 'link', onclick: () => go('settings', 'sharing') }, icon('circle-question-mark', 'muted', 'small'), asked);
  if (!on || (state === 'live' && !waiting)) { unsettledSince = null; return null; }
  unsettledSince ??= Date.now();
  if (state !== 'trouble' && Date.now() - unsettledSince < WAIT) return null;
  const words = state === 'trouble' ? 'Sharing needs a look' : [state === 'offline' ? 'Offline' : 'Not sent yet', waiting ? `${waiting} waiting to be sent` : onThis('saved on this phone')].join(', ');
  return h('button', { class: 'link', onclick: () => go('settings', 'sharing') }, icon('circle-alert', 'muted', 'small'), words);
}
