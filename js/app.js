import { draw, h, listen } from './ui/dom.js';
import { fitToScreen } from './ui/size.js';
import { device } from './ui/device.js';
import { app, busy, refresh, start } from './ui/shell.js';
import { keepUpToDate, updateIsReady } from './ui/update.js';
import { installPage, listenForInstall, onHomeScreen } from './ui/install.js';
import { firstOpening } from './ui/join.js';
import { now } from './ui/now.js';
import { dayWindowShown, list, timeline } from './ui/timeline.js';
import { summary } from './ui/summary.js';
import { settings } from './ui/settings.js';
import { openEditor } from './ui/editor.js';
import { openSay } from './ui/say.js';
import { keepReminders } from './ui/remind.js';
import { lookAtNames } from './ui/people.js';
import { lookAtAdmin } from './ui/admin.js';
import { keysButton, listenToKeys } from './ui/keys.js';
import { listenToDragging } from './ui/drag.js';
import { listenForPumping } from './ui/pump.js';
import { listenForMedicines, medicines } from './ui/medicines.js';
import { keepMedicineReminders } from './ui/medicineremind.js';
import { listenForTasks, tasks } from './ui/tasks.js';
import { listenForChapter } from './ui/chapter.js';
import { TALL } from './ui/grid.js';

const query = new URLSearchParams(location.search);
const remembered = (name) => { try { return localStorage.getItem(name); } catch { return null; } };
const remember = (name) => { try { localStorage.setItem(name, 'yes'); } catch { /* It asks again next time. */ } };

fitToScreen();
listen();
listenToKeys();
let opening = false;
const idle = keepUpToDate(() => opening || busy());

app.say = openSay;
app.edit = openEditor;
app.keysButton = keysButton;
app.look = lookAtAdmin;
app.updateIsReady = updateIsReady;
app.pretending = query.has('pretend');

if (app.pretending || onHomeScreen() || remembered('pickle-here')) open();
else {
  const redraw = alone(() => installPage(() => { remember('pickle-here'); open(); }));
  listenForInstall(() => app.log || opening || redraw());
}

/** A page without the places. Returns what draws it again. */
function alone(view) {
  const page = h('main', { id: 'page' });
  document.getElementById('app').replaceChildren(page);
  const redraw = () => draw(page, h('div', { class: 'start' }, view()));
  redraw();
  return redraw;
}

async function open() {
  opening = true;
  const { openLog } = await import(app.pretending ? './ui/pretend.js' : './log.js');
  app.log = await openLog(query);
  opening = false;
  // An installed app may ask that its log isn't cleared when the disk is full. Chrome and Edge grant it without a question.
  if (!app.pretending && device !== 'iPhone' && onHomeScreen()) navigator.storage?.persist?.().catch(() => {});
  const { log } = app;
  let started = false;
  const begin = () => {
    if (started) return;
    started = true;
    if (!app.pretending) remember('pickle-started');
    listenToDragging(dayWindowShown, TALL);
    start({ now, timeline, list, tasks, medicines, summary, settings }, idle);
    listenForPumping(() => !busy());
    listenForMedicines(() => !busy());
    listenForTasks(() => !busy());
    listenForChapter(isNew);
  };
  log.addEventListener('change', () => { refresh(); if (started) lookAtNames(busy); });
  if (!app.pretending) { keepReminders(log); keepMedicineReminders(log); }
  const isNew = !log.sharing.on && !log.entries.length && !log.trouble && !(app.pretending ? query.get('pretend') !== 'first' : remembered('pickle-started'));
  if (isNew) alone(() => firstOpening(begin));
  else begin();
}
