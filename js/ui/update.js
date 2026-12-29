/** The part of sw.js that lives in the page: when may a new version take over? */
const HOUR = 3_600_000;
let checked = 0;
let isReady = () => false;
/** A new version is here, and waits until nobody is in the middle of anything. */
export const updateIsReady = () => isReady();

/** [busy] says whether starting afresh would lose anything. Returns something to call whenever that may have changed. */
export function keepUpToDate(busy) {
  const workers = navigator.serviceWorker;
  if (!workers) return () => {};
  let registration = null;
  let stale = false;
  isReady = () => stale || Boolean(registration?.waiting && workers.controller);
  // The first worker ever only starts to look after this page. Any later one means that the files have changed.
  const looked = Boolean(workers.controller);
  workers.addEventListener('controllerchange', () => { stale = looked; tryNow(); });

  function tryNow() {
    if (busy()) return;
    if (stale) { stale = false; location.reload(); }
    else if (registration?.waiting && workers.controller) registration.waiting.postMessage('take over');
  }

  async function check() {
    if (document.hidden || Date.now() - checked < HOUR) return;
    checked = Date.now();
    await registration?.update().catch(() => {}); // Offline, most likely. The next time will do.
  }

  workers.register('sw.js', { updateViaCache: 'none' }).then((it) => {
    registration = it;
    checked = Date.now();
    it.addEventListener('updatefound', () => it.installing?.addEventListener('statechange', tryNow));
    tryNow();
  }).catch(() => {});
  document.addEventListener('visibilitychange', () => { check(); tryNow(); });
  return tryNow;
}
