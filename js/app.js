import { draw, h, listen } from './ui/dom.js';
import { fitToScreen } from './ui/size.js';
import { app, busy, refresh, start } from './ui/shell.js';
import { keepUpToDate } from './ui/update.js';
import { installPage, onHomeScreen } from './ui/install.js';
import { firstOpening } from './ui/join.js';
import { now } from './ui/now.js';
import { timeline } from './ui/timeline.js';
import { summary } from './ui/summary.js';
import { settings } from './ui/settings.js';
import { openEditor } from './ui/editor.js';
import { openSay } from './ui/say.js';
import { keepReminders } from './ui/remind.js';
import { lookAtNames } from './ui/people.js';

const query = new URLSearchParams(location.search);
const remembered = (name) => { try { return localStorage.getItem(name); } catch { return null; } };
const remember = (name) => { try { localStorage.setItem(name, 'yes'); } catch { /* It asks again next time. */ } };

fitToScreen();
listen();
let opening = false;
const idle = keepUpToDate(() => opening || busy());

app.say = openSay;
app.edit = openEditor;
app.pretending = query.has('pretend');

if (app.pretending || onHomeScreen() || remembered('pickle-here')) open();
else alone(() => installPage(() => { remember('pickle-here'); open(); }));

/** A page without the four places. Returns what draws it again. */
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
  const { log } = app;
  let started = false;
  const begin = () => {
    if (started) return;
    started = true;
    if (!app.pretending) remember('pickle-started');
    start({ now, timeline, summary, settings }, idle);
  };
  log.addEventListener('change', () => { refresh(); if (started) lookAtNames(busy); });
  if (!app.pretending) keepReminders(log);
  const isNew = !log.sharing.on && !log.entries.length && !log.trouble && !(app.pretending ? query.get('pretend') !== 'first' : remembered('pickle-started'));
  if (isNew) alone(() => firstOpening(begin));
  else begin();
}
