/** What this phone shows. The log itself never changes with it. */
import { pumpPlanIn } from '../pumping.js';
import { timerFrom, timerText } from '../pump.js';

const SLEEP = 'pickle-sleep';
let sleep = null;

/** Off unless she has turned it on: a newborn is mostly asleep, and it is feeds and nappies that matter. */
export function tracksSleep() {
  if (sleep === null) try { sleep = localStorage.getItem(SLEEP) === '1'; } catch { sleep = false; }
  return sleep;
}

export function setTracksSleep(on) {
  sleep = on;
  try { if (on) localStorage.setItem(SLEEP, '1'); else localStorage.removeItem(SLEEP); } catch { /* Until the app is closed, then. */ }
}

const MEDICINES = 'pickle-medicines-line';
let medicines = null;

/** Whether the first screen has a line about medicines, on a phone that may see them. */
export function showsMedicines() {
  if (medicines === null) try { medicines = localStorage.getItem(MEDICINES) !== '0'; } catch { medicines = true; }
  return medicines;
}

export function setShowsMedicines(on) {
  medicines = on;
  try { if (on) localStorage.removeItem(MEDICINES); else localStorage.setItem(MEDICINES, '0'); } catch { /* Until the app is closed, then. */ }
}

const EXPECT = 'pickle-expect-open';
let expect = null;

/** Whether "What to expect" is folded out in the Summary. */
export function expectOpen() {
  if (expect === null) try { expect = localStorage.getItem(EXPECT) === '1'; } catch { expect = false; }
  return expect;
}

export function setExpectOpen(open) {
  expect = open;
  try { if (open) localStorage.setItem(EXPECT, '1'); else localStorage.removeItem(EXPECT); } catch { /* Until the app is closed, then. */ }
}

// Pumping. Asked for afresh each time, as another window of the app may have changed it. In a made-up log it ends with that.

const PUMPING = 'pickle-pumping';
const PUMP_TIMER = 'pickle-pump-timer';
const box = () => (new URLSearchParams(location.search).has('pretend') ? sessionStorage : localStorage);
/** Until the app is closed, where nothing can be kept. */
const held = new Map();
function kept(name) { try { return box().getItem(name); } catch { return held.get(name) ?? null; } }
function keep(name, value) {
  held.set(name, value);
  try { if (value === null) box().removeItem(name); else box().setItem(name, value); } catch { /* It is held. */ }
}

/** Whether this phone offers pumping: a button, the summary's card, and when the next one is. Off hides none of what was logged. */
export const tracksPumping = () => kept(PUMPING) === '1';
export const setTracksPumping = (on) => keep(PUMPING, on ? '1' : '0');
/** Nobody has said yes or no yet, and it hasn't been offered. */
export const neverAskedAboutPumping = () => kept(PUMPING) === null;

const TASKS = 'pickle-tasks';
/** Whether the first screen has a line for the tasks: true, false, or null if nobody has said, and then it has once there are any. */
export const showsTasks = () => ({ 1: true, 0: false })[kept(TASKS)] ?? null;
export const setShowsTasks = (on) => keep(TASKS, on ? '1' : '0');

/** The one that is running on this phone, or null. It goes on with the app closed. @returns {import('../pump.js').PumpTimer|null} */
export const pumpTimer = () => timerFrom(kept(PUMP_TIMER));
export const setPumpTimer = (timer) => keep(PUMP_TIMER, timer && timerText(timer));

/** A sleep that is still going is always there to be seen, or nobody could stop it. When to pump next has places of its own. */
export const seen = (entries) => entries.filter((it) => (tracksSleep() || it.kind !== 'SLEEP' || it.end === null) && !pumpPlanIn(it));
