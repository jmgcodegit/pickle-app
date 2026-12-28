/** Reminders in the settings, and what keeps them going while the app is open. js/push.js does the work. */
import { h } from './dom.js';
import { icon } from './pictures.js';
import { choices, pill } from './bits.js';
import { app, refresh, tell } from './shell.js';
import { onHomeScreen } from './install.js';
import { GAPS, gapMinutes, setGap } from './gap.js';
import { NotSaved } from '../log.js';
import { device, onThis } from './device.js';
import { missing, renew, setMinutes, tryNow, turnOff, turnOn } from '../push.js';

const PATIENCE = 90_000;
const isComputer = device === 'computer';
const WHY_NOT = {
  pretend: `Not in this made-up log. Once Pickle is ${isComputer ? 'installed' : 'on the Home Screen'} and shared, you can turn them on here.`,
  home: isComputer ? 'These only work once Pickle is installed on this computer, and opened from there.' : 'These only work when Pickle is opened from the Home Screen. In Safari, tap Share, then Add to Home Screen.',
  push: isComputer ? 'This browser can’t show them.' : onThis(`This phone can’t show them. ${device === 'iPad' ? 'An iPad needs iPadOS' : 'An iPhone needs iOS'} 16.4 or later: look in its Settings, under General, Software Update.`),
  sharing: 'The Android phone sends these, so the two phones need to share one log first. Look under Sharing.',
  denied: isComputer ? 'Notifications are turned off for Pickle. Allow them in this computer’s settings, and in the browser’s.' : 'Notifications are turned off for Pickle. In the iPhone’s Settings, tap Notifications, then Pickle, and turn on Allow Notifications.'.replace('iPhone', device === 'iPad' ? 'iPad' : 'iPhone'),
};

/** The switch is being turned, and which way. */
let turning = null;
/** The last "Try it now": when it was asked for, and whether it came. */
let trial = null;

/** Asked for, and allowed. After a restore, or a new iPhone, the permission may be gone while the wish is still here: then it reads as off. */
const isOn = () => Boolean(app.log.push?.on && Notification.permission === 'granted');

export const isReminding = () => !app.pretending && isOn();

const failed = (error) => tell(onThis(error instanceof NotSaved ? error.message : 'That didn’t work. Check that this phone is online, then try again.'), { trouble: true });
const work = (promise) => promise.catch(failed).finally(refresh);

/** Has to ask before anything else happens, or iOS no longer counts it as an answer to the tap. */
function turn(on) {
  if (turning !== null || on === isOn()) return;
  turning = on;
  trial = null;
  work((on ? turnOn(app.log, gapMinutes()).then((answer) => answer === 'default' && tell('Pickle needs your permission to remind you. Nothing has changed.')) : turnOff(app.log))
    .finally(() => { turning = null; }));
  refresh();
}

function test() {
  if (app.log.sharing.state !== 'live') return tell('The two phones aren’t connected just now. Try again when it says Live under Sharing.');
  trial = { at: Date.now(), came: false };
  work(tryNow(app.log).catch((error) => { trial = null; throw error; }));
  refresh();
}

function trialWords() {
  if (trial.came) return ['check', 'It came. Reminders work.'];
  if (Date.now() - trial.at < PATIENCE) return ['upload', 'Asked. Open Pickle on the Android phone, and it should come within a minute.'];
  return ['circle-alert', 'Nothing has come. Check that the Android phone is online and has Pickle 1.2.6 or later, open Pickle there, then try again.'];
}

/** In a few words, for a closed row: [words, whether something is wrong]. Null while they are off. */
export function remindersInBrief() {
  const { push, sharing } = app.log;
  if (app.pretending) return null;
  if (!push?.on) return push?.stoppedThere ? ['Stopped on the Android phone', true] : null;
  if (missing({ home: onHomeScreen(), sharing: sharing.on }) || !isOn()) return ['Notifications are off', true];
  return [`Every ${GAPS.find(([minutes]) => minutes === push.minutes)?.[1] ?? `${push.minutes}m`}, from the Android phone`, false];
}

export function reminders() {
  const { log } = app;
  const why = app.pretending ? 'pretend' : missing({ home: onHomeScreen(), sharing: log.sharing.on });
  const { push } = log;
  const on = why ? false : turning ?? isOn();
  return h('div', { class: 'stack', key: 'reminders' }, h('p', null, onThis('Reminders on this phone')),
    why ? h('p', { class: 'muted small' }, WHY_NOT[why]) : [
      choices('Reminders', [[false, 'Off'], [true, 'Remind me']], on, turn),
      turning && h('p', { class: 'muted small', role: 'status' }, 'One moment.'),
      !on && push?.stoppedThere && h('p', { class: 'small' }, 'They were stopped on the Android phone.'),
      on && !turning && [
        h('p', null, 'After the last feed began'),
        choices('After the last feed began', GAPS, push.minutes, (minutes) => { setGap(minutes); work(setMinutes(log, minutes)); }, { wrap: true }),
        pill('Try it now', test),
        trial && h('div', { class: 'state', role: 'status' }, icon(trialWords()[0], 'muted'), h('p', { class: 'small' }, trialWords()[1])),
      ],
      h('p', { class: 'muted small' }, 'The Android phone sends it, so that one has to be switched on, online and have Pickle 1.2.6 or later. Don’t rely on it alone.'),
      h('p', { class: 'muted small' }, isComputer ? 'Nothing comes while this computer is asleep or offline. A phone is better for this.' : `No sound while this ${device === 'iPad' ? 'iPad' : 'iPhone'} is on silent. A Focus, such as Sleep, holds it back unless you allow Pickle there: Settings, Focus, Apps.`),
    ]);
}

/** Does nothing at all for those who haven't turned them on. */
export function keepReminders(log) {
  let live = false;
  const look = () => {
    if (document.hidden || !log.push?.on) return;
    renew(log).catch(() => {}); // The next time will do.
    // She's here, so what is still on the lock screen has done its work.
    navigator.serviceWorker?.getRegistration().then((it) => it?.getNotifications()).then((shown) => shown?.forEach((it) => it.close())).catch(() => {});
  };
  log.addEventListener('change', () => {
    const now = log.sharing.state === 'live';
    if (now && !live) look();
    live = now;
  });
  document.addEventListener('visibilitychange', look);
  navigator.serviceWorker?.addEventListener('message', ({ data }) => {
    if (data === 'new address') look();
    if (data === 'reminded: test' && trial) { trial.came = true; refresh(); }
  });
  look();
}
