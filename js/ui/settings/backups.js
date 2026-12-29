import { h } from '../dom.js';
import { pill } from '../bits.js';
import { app, refresh } from '../shell.js';
import { clock, dateOf, dayName } from '../../domain.js';
import { category, line, quiet } from './category.js';
import { trouble } from './saving.js';
import { device } from '../device.js';

const SAVED = 'pickle-backup-at';
let savedAt = null;

function lastSaved() {
  if (savedAt === null) try { savedAt = Number(localStorage.getItem(SAVED)) || 0; } catch { savedAt = 0; }
  return savedAt;
}
function saved() {
  if (app.pretending) return;
  savedAt = Date.now();
  try { localStorage.setItem(SAVED, String(savedAt)); } catch { /* It says so until the app is closed, then. */ }
  refresh();
}

/** Nothing here saves by itself, so it says when somebody last did. A shared log is on the partner's phone as well. */
export function backupLine(at, now, { on, state, waiting }) {
  if (at) return line(`Last saved ${dateOf(at) === dateOf(now) ? 'today' : dayName(dateOf(at))}, ${clock(at)}`);
  return on && state === 'live' && !waiting ? line('None saved here, but the log is shared') : line('None saved yet', true);
}

export const backupSettings = () => category('backups', 'Backups', 'download', backupLine(lastSaved(), Date.now(), app.log.sharing), () => [
  quiet(device === 'computer' ? 'The log is kept in this browser. Clearing its data for this page, or removing the app, may delete it.' : 'Deleting Pickle from the Home Screen deletes the log on this phone.'),
  app.log.privately.count > 0 && quiet('What this phone saves holds the private space too. Whoever can open the file can read it.'),
  pill('Save a backup', backUp, { icon: 'download' }),
  quiet(device === 'computer' ? 'The whole log as a file. The Android app can read it.' : 'The whole log as a file, to keep in Files or send to yourself. The Android app can read it.'),
]);

async function backUp() {
  try {
    const { name, text } = await app.log.backup();
    const file = ['application/json', 'text/plain'].map((type) => new File([text], name, { type })).find((it) => navigator.canShare?.({ files: [it] }));
    if (file) {
      await navigator.share({ files: [file] });
      return void saved();
    }
    const link = h('a', { href: URL.createObjectURL(new Blob([text], { type: 'application/json' })), download: name });
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
    saved();
  } catch (error) {
    if (error.name !== 'AbortError') trouble(error, 'The backup couldn’t be saved. Please try again.');
  }
}
