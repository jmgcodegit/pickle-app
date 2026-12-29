/** Reminders in the settings, and what keeps them going while the app is open. js/push.js does the work. */
import { h } from './dom.js';
import { icon } from './pictures.js';
import { choices, pill } from './bits.js';
import { app, refresh, tell } from './shell.js';
import { onHomeScreen } from './install.js';
import { GAPS, gapMinutes, setGap } from './gap.js';
import { NotSaved } from '../log.js';
import { device, onThis } from './device.js';
import { missing, renew, setMinutes, setWhichTasks, tryNow, turnOff, turnOn } from '../push.js';

const PATIENCE = 90_000;
const isComputer = device === 'computer';
export const WHY_NOT = {
  pretend: `Not in this made-up log. Once Pickle is ${isComputer ? 'installed' : 'on the Home Screen'} and shared, you can turn them on here.`,
  home: isComputer ? 'These only work once Pickle is installed on this computer, and opened from there.' : 'These only work when Pickle is opened from the Home Screen. In Safari, tap Share, then Add to Home Screen.',
  push: isComputer ? 'This browser can’t show them.' : onThis(`This phone can’t show them. ${device === 'iPad' ? 'An iPad needs iPadOS' : 'An iPhone needs iOS'} 16.4 or later: look in its Settings, under General, Software Update.`),
  sharing: 'The Android phone sends these, so the two phones need to share one log first. Look under Sharing.',
  denied: isComputer ? 'Notifications are turned off for Pickle. Allow them in this computer’s settings, and in the browser’s.' : 'Notifications are turned off for Pickle. In the iPhone’s Settings, tap Notifications, then Pickle, and turn on Allow Notifications.'.replace('iPhone', device === 'iPad' ? 'iPad' : 'iPhone'),
};

/** Of feeds, of when to pump, and of tasks: three wishes of this phone, each with a switch of its own. `since` is the version of Pickle on the Android phone that knows it.
 * `turning`: the switch is being turned, and which way. `trial`: the last "Try it now", when it was asked for, and whether it came. */
const FEEDS = { about: 'feeds', since: '1.2.6', wish: () => app.log.push, turning: null, trial: null };
const PUMPS = { about: 'pump', since: '1.2.13', wish: () => app.log.pumpPush, turning: null, trial: null };
const TASKS = { about: 'tasks', since: '1.2.14', wish: () => app.log.taskPush, turning: null, trial: null };

/** Asked for, and allowed. After a restore, or a new iPhone, the permission may be gone while the wish is still here: then it reads as off. */
const isOn = (of = FEEDS) => Boolean(of.wish()?.on && Notification.permission === 'granted');

export const isReminding = () => !app.pretending && isOn();

const failed = (error) => tell(onThis(error instanceof NotSaved ? error.message : 'That didn’t work. Check that this phone is online, then try again.'), { trouble: true });
const work = (promise) => promise.catch(failed).finally(refresh);

/** Has to ask before anything else happens, or iOS no longer counts it as an answer to the tap. */
function turn(of, on, tasks = null) {
  if (of.turning !== null || on === isOn(of)) return;
  of.turning = on;
  of.trial = null;
  work((on ? turnOn(app.log, gapMinutes(), of.about, tasks).then((answer) => answer === 'default' && tell('Pickle needs your permission to remind you. Nothing has changed.')) : turnOff(app.log, of.about))
    .finally(() => { of.turning = null; }));
  refresh();
}

function test(of) {
  if (app.log.sharing.state !== 'live') return tell('The two phones aren’t connected just now. Try again when it says Live under Sharing.');
  // What comes doesn't say which of them it is about.
  for (const it of [FEEDS, PUMPS, TASKS]) it.trial = null;
  of.trial = { at: Date.now(), came: false };
  work(tryNow(app.log, of.about).catch((error) => { of.trial = null; throw error; }));
  refresh();
}

function trialWords({ trial, since }) {
  if (trial.came) return ['check', 'It came. Reminders work.'];
  if (Date.now() - trial.at < PATIENCE) return ['upload', 'Asked. Open Pickle on the Android phone, and it should come within a minute.'];
  return ['circle-alert', `Nothing has come. Check that the Android phone is online and has Pickle ${since} or later, open Pickle there, then try again.`];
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
  return h('div', { class: 'stack', key: 'reminders' }, h('p', null, onThis('Reminders on this phone')), theSwitch(FEEDS, 'Reminders', () => [
    h('p', null, 'After the last feed began'),
    choices('After the last feed began', GAPS, app.log.push.minutes, (minutes) => { setGap(minutes); work(setMinutes(app.log, minutes)); }, { wrap: true }),
  ]));
}

/** On the page with the plan, by which it goes. Nobody else's phone reminds because of it. */
export const pumpReminder = () => h('section', { class: 'card', key: 'reminder' }, h('div', null, h('h2', { class: 'title' }, onThis('Remind me on this phone')), h('p', { class: 'muted small' }, onThis('One nudge when the next is planned. Each phone has its own switch.'))),
  theSwitch(PUMPS, 'Reminder to pump', () => null));
export const isRemindingToPump = () => !app.pretending && Boolean(app.log.pumpPush?.on);
/** Whoever no longer sees when to pump isn't to be told either. */
export const stopPumpReminder = () => { if (isRemindingToPump()) work(turnOff(app.log, 'pump')); };

/** On the page with the tasks, and in the settings. [usual]: which ones, for whoever has this phone, until they say. */
export const taskReminder = (usual) => h('section', { class: 'card', key: 'task-reminder' }, h('div', null, h('h2', { class: 'title' }, onThis('Remind me on this phone')),
  h('p', { class: 'muted small' }, onThis('When a task is due that has a day or a time. Each phone has its own switch.'))),
  theSwitch(TASKS, 'Reminders of tasks', () => choices('Which tasks', [['mine', 'For me'], ['anyone', 'And for anyone']], app.log.taskPush.tasks ?? 'mine', (it) => work(setWhichTasks(app.log, it))), usual));

/** The switch, what stands in its way, and what belongs to it while it is on. */
function theSwitch(of, name, inside, tasks = null) {
  const { log } = app;
  const why = app.pretending ? 'pretend' : missing({ home: onHomeScreen(), sharing: log.sharing.on });
  const push = of.wish();
  const { turning, trial } = of;
  if (why) return h('p', { class: 'muted small' }, WHY_NOT[why]);
  const on = turning ?? isOn(of);
  return [
    choices(name, [[false, 'Off'], [true, 'Remind me']], on, (it) => turn(of, it, of.wish()?.tasks ?? tasks)),
    turning && h('p', { class: 'muted small', role: 'status' }, 'One moment.'),
    !on && push?.stoppedThere && h('p', { class: 'small' }, 'They were stopped on the Android phone.'),
    on && !turning && [
      inside(),
      pill('Try it now', () => test(of)),
      trial && h('div', { class: 'state', role: 'status' }, icon(trialWords(of)[0], 'muted'), h('p', { class: 'small' }, trialWords(of)[1])),
    ],
    h('p', { class: 'muted small' }, of !== FEEDS ? `Only an Android phone in this log can send it: switched on, online and with Pickle ${of.since} or later. Without one, nothing comes. Don’t rely on it alone.${of === TASKS ? ' None come between 10 pm and 7 am, unless a task has a time in the night.' : ''}`
      : 'The Android phone sends it, so that one has to be switched on, online and have Pickle 1.2.6 or later. Don’t rely on it alone.'),
    h('p', { class: 'muted small' }, isComputer ? 'Nothing comes while this computer is asleep or offline. A phone is better for this.' : `No sound while this ${device === 'iPad' ? 'iPad' : 'iPhone'} is on silent. A Focus, such as Sleep, holds it back unless you allow Pickle there: Settings, Focus, Apps.`),
  ];
}

/** Does nothing at all for those who haven't turned them on. */
export function keepReminders(log) {
  let live = false;
  const look = () => {
    if (document.hidden || !(log.push?.on || log.pumpPush?.on || log.taskPush?.on)) return;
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
    const tried = [FEEDS, PUMPS, TASKS].find((it) => it.trial);
    if (data === 'reminded: test' && tried) { tried.trial.came = true; refresh(); }
  });
  look();
}
