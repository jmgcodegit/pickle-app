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

/** A sleep that is still going is always there to be seen, or nobody could stop it. */
export const seen = (entries) => (tracksSleep() ? entries : entries.filter((it) => it.kind !== 'SLEEP' || it.end === null));
