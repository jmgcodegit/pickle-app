/** Reminders of medicines on this phone, and plainly what they can't do. js/medicinepush.js does the work. */
import { h } from './dom.js';
import { icon } from './pictures.js';
import { choices, pill, switchRow } from './bits.js';
import { app, openSheet, refresh, tell } from './shell.js';
import { quiet, top } from './medicineparts.js';
import { device, onThis } from './device.js';
import { onHomeScreen } from './install.js';
import { WHY_NOT } from './remind.js';
import { NotSaved } from '../log.js';
import { missing } from '../push.js';
import { renew, set, tryNow, turnOff, turnOn } from '../medicinepush.js';

const PATIENCE = 90_000;
let turning = null;
let trial = null;
export const isRemindingOfMedicines = () => !app.pretending && isOn();
const isOn = () => Boolean(app.log.privately.wish?.on && Notification.permission === 'granted');
const work = (promise) => promise.catch((error) => tell(onThis(error instanceof NotSaved ? error.message : 'That didn’t work. Check that this phone is online, then try again.'), { trouble: true })).finally(refresh);

/** Has to ask before anything else happens, or iOS no longer counts it as an answer to the tap. */
function turn(on) {
  if (turning !== null || on === isOn()) return;
  turning = on;
  trial = null;
  work((on ? turnOn(app.log).then((answer) => answer === 'default' && tell('Pickle needs your permission to remind you. Nothing has changed.')) : turnOff(app.log)).finally(() => { turning = null; }));
  refresh();
}
function test() {
  if (app.log.sharing.state !== 'live') return tell('The phones aren’t connected just now. Try again when it says Live under Sharing.');
  trial = { at: Date.now(), came: false };
  work(tryNow(app.log).catch((error) => { trial = null; throw error; }));
  refresh();
}
const trialWords = () => (trial.came ? ['check', 'It came. Reminders work.'] : Date.now() - trial.at < PATIENCE ? ['upload', 'Asked. Open Pickle on the Android phone, and give it a minute.']
  : ['circle-alert', 'Nothing has come. Check that an Android phone that is in the private space is online and has Pickle 1.2.14 or later, open Pickle there, then try again.']);

/** First what can't be relied on: nothing here rings by itself. */
const ALARM = 'This app can’t wake this phone by itself. For anything that matters, set an alarm in the phone’s own clock as well.';

export function openMedicineReminders() {
  const sheet = openSheet('Reminders', () => [top(onThis('Reminders on this phone'), { onBack: () => sheet.close() }), h('div', { class: 'body medicines' }, reminders(),
    quiet(onThis('Each phone chooses for itself. When one is logged on any phone, the reminder goes from all of them.')))], { whole: true, tells: true });
}

function reminders() {
  const { log } = app;
  const { wish, within } = log.privately;
  const why = app.pretending ? null : missing({ home: onHomeScreen(), sharing: log.sharing.on }) ?? (within === 'IN' ? null : 'alone');
  const on = turning ?? (app.pretending ? false : isOn());
  return h('section', { class: 'card', key: 'reminder', 'aria-label': 'Reminders' },
    h('div', null, h('h2', { class: 'title' }, onThis('Remind me on this phone')), h('p', null, onThis(ALARM))),
    why ? h('p', { class: 'muted small' }, onThis(WHY_NOT[why] ?? 'A reminder can come from an Android phone, once the log is shared and that phone is in the private space too. Without one, nothing comes.')) : [
      choices('Reminders of medicines', [[false, 'Off'], [true, 'Remind me']], on, (it) => (app.pretending ? tell(WHY_NOT.pretend) : turn(it))),
      turning && h('p', { class: 'muted small', role: 'status' }, 'One moment.'),
      on && !turning && wish && [
        choices('When', [[-15, '15 min before'], [0, 'On time'], [15, '15 min after'], [30, '30 min after']], wish.lead, (lead) => work(set(log, { lead })), { wrap: true }),
        switchRow('Say which medicine', 'Whoever picks up this phone can then read it on the lock screen. Otherwise it only says that something is due.', wish.names, (names) => work(set(log, { names }))),
        pill('Try it now', test), trial && h('div', { class: 'state', role: 'status' }, icon(trialWords()[0], 'muted'), h('p', { class: 'small' }, trialWords()[1])),
      ],
      h('p', { class: 'muted small' }, 'Only an Android phone that is in the private space can send it: switched on, online and with Pickle 1.2.14 or later. Without one, nothing comes.'),
      h('p', { class: 'muted small' }, device === 'computer' ? 'Nothing comes while this computer is asleep or offline.' : `No sound while this ${device === 'iPad' ? 'iPad' : 'iPhone'} is on silent, and a Focus, such as Sleep, holds it back.`),
    ]);
}

/** Does nothing at all for those who haven't turned them on. */
export function keepMedicineReminders(log) {
  let live = false;
  const look = () => { if (!document.hidden && log.privately.wish?.on) renew(log).catch(() => {}); };
  log.addEventListener('change', () => { const now = log.sharing.state === 'live'; if (now && !live) look(); live = now; });
  document.addEventListener('visibilitychange', look);
  navigator.serviceWorker?.addEventListener('message', ({ data }) => {
    if (data === 'new address') look();
    if (data === 'reminded: test' && trial) { trial.came = true; refresh(); }
  });
  look();
}
