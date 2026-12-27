/** What this phone shows. The log itself never changes with it. */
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

/** A sleep that is still going is always there to be seen, or nobody could stop it. */
export const seen = (entries) => (tracksSleep() ? entries : entries.filter((it) => it.kind !== 'SLEEP' || it.end === null));
