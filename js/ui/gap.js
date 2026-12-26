/** How long this phone expects between feeds, for the line that says when the next one is due. Each phone has its own, as on Android. */
const KEY = 'pickle-gap';
export const GAPS = [[120, '2h'], [150, '2h 30m'], [180, '3h'], [210, '3h 30m'], [240, '4h']];
let gap = null;

export function gapMinutes() {
  if (gap === null) {
    let kept = NaN;
    try { kept = Number(localStorage.getItem(KEY)); } catch { /* Then it is the usual one. */ }
    gap = GAPS.some(([minutes]) => minutes === kept) ? kept : 180;
  }
  return gap;
}

export function setGap(minutes) {
  gap = minutes;
  try { localStorage.setItem(KEY, String(minutes)); } catch { /* Until the app is closed, then. */ }
}
