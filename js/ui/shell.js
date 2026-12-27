/** What every screen shares: the log, the four places, sheets, and the message about what was just done. */
import { setTracksSleep, tracksSleep } from './prefs.js';
import { draw, h, morphChildren } from './dom.js';
import { icon } from './pictures.js';
import { action, badge, pill } from './bits.js';
import { NotSaved } from '../log.js';
import { STOOLS, changeEntry, deleteEntry, isShakyTap, joinUndo, label, perform as domainPerform, undoing } from '../domain.js';

const BANNER = 10_000;
const PLACES = [['now', 'Now', 'house'], ['timeline', 'Timeline', 'chart-no-axes-gantt'], ['summary', 'Summary', 'clipboard-list'], ['settings', 'Settings', 'settings']];

export const app = { /** @type {import('../log.js').Log} */ log: null, place: 'now', pretending: false };

const screens = {};
const sheets = [];
let banner = null;
let parts = null;
let whenIdle = () => {};

export const busy = () => sheets.length > 0 || Boolean(document.activeElement?.matches('input, textarea') && document.activeElement.value);

/** [views] maps each place to what draws it; [idle] is called whenever nothing is in the middle of being done. */
export function start(views, idle) {
  Object.assign(screens, views);
  whenIdle = idle;
  const root = document.getElementById('app');
  parts = { page: h('main', { id: 'page', tabindex: '-1' }), banner: h('div', { id: 'banner', role: 'status', 'aria-live': 'polite' }), nav: h('nav', { 'aria-label': 'Places' }) };
  const pretending = app.pretending && h('p', { class: 'pretending' }, 'Made-up entries, to try things out. Nothing here is kept. ', h('a', { href: './' }, 'Finish'));
  root.replaceChildren(...[pretending, parts.page, parts.banner, parts.nav].filter(Boolean));
  tick();
  document.addEventListener('visibilitychange', () => document.hidden || refresh());
}

/** Timers count in seconds, everything else in minutes. Redrawing changes only what differs. */
function tick() {
  if (!document.hidden) refresh();
  const { feed, sleep } = app.log.running;
  const since = feed ? (feed.segments.at(-1)?.start ?? feed.start) : sleep?.start ?? 0;
  setTimeout(tick, 1005 - ((Date.now() - since) % 1000));
}

export function refresh() {
  if (!parts) return;
  const { class: name, view } = screens[app.place];
  parts.page.className = name;
  draw(parts.page, view());
  drawBanner();
  draw(parts.nav, ...PLACES.slice(0, 2).map(place), h('button', { class: 'say', 'aria-label': 'Say or type what happened', onclick: () => app.say() }, icon('mic')), ...PLACES.slice(2).map(place));
  for (const sheet of sheets) sheet.draw();
}

const place = ([name, text, picture]) => h('button', { class: 'place', 'aria-current': app.place === name && 'page', onclick: () => go(name) }, icon(picture), h('span', null, text));

export function go(name) {
  const again = app.place === name;
  app.place = name;
  screens[name].entered?.(again);
  parts.page.replaceChildren();
  parts.page.scrollTop = 0;
  dismiss();
  refresh();
}

// Sheets

/**
 * Something on top of the page. [view] returns its body and its foot, and is asked again whenever anything changes.
 * [onAway] can keep it open when it is dismissed with a tap beside it, by returning false.
 */
export function openSheet(name, view, { whole = false, onAway = () => true, onClosed = () => {} } = {}) {
  const dialog = h('dialog', { class: whole ? 'whole' : null, 'aria-label': name });
  const sheet = {
    draw() { morphChildren(dialog, [h('div', { class: 'sheet', tabindex: '-1', autofocus: true }, view(sheet))]); },
    close() { if (dialog.open) dialog.close(); },
    away() { if (onAway()) sheet.close(); else sheet.draw(); },
    dialog,
  };
  dialog.addEventListener('cancel', (event) => { event.preventDefault(); sheet.away(); });
  dialog.addEventListener('click', (event) => event.target === dialog && sheet.away());
  dialog.addEventListener('close', () => {
    sheets.splice(sheets.indexOf(sheet), 1);
    dialog.remove();
    onClosed();
    refresh();
    whenIdle();
  });
  dismiss();
  sheets.push(sheet);
  document.body.append(dialog);
  sheet.draw();
  dialog.showModal();
  return sheet;
}

/** A question with two answers. */
export function ask(title, text, yes, onYes, { danger = false } = {}) {
  openSheet(title, (sheet) => [
    h('div', { class: 'body' }, h('h2', { class: 'title' }, title), h('p', { class: 'muted' }, text)),
    h('div', { class: 'foot' }, pill(yes, () => { sheet.close(); onYes(); }, { icon: danger ? 'trash-2' : null, main: !danger, tint: danger ? 'danger' : null }), pill('Cancel', () => sheet.close(), { quiet: true })),
  ]);
}

// Messages

/** [about] is the entry it is about, [undo] is what domain.js made to take it back, [offer] is another button: [words, what it does]. */
export function tell(message, { about = null, undo = null, offer = null, trouble = false } = {}) {
  clearTimeout(banner?.timer);
  banner = { message, about, undo, offer, trouble, key: Date.now(), timer: setTimeout(dismiss, trouble ? 2 * BANNER : BANNER) };
  refresh();
}

export function dismiss() {
  if (!banner) return;
  clearTimeout(banner.timer);
  banner = null;
  if (parts) drawBanner();
}

/** How far up the message goes: over the strip on the first screen, over Add on the timeline, else just over the microphone. */
function aboveButtons() {
  const { height } = parts.page.parentNode.getBoundingClientRect();
  const nav = parts.nav.getBoundingClientRect().height + 32;
  const tiles = parts.page.querySelector('.tiles, .adding .pill')?.getBoundingClientRect().top;
  return Math.round(tiles === undefined ? nav : Math.min(Math.max(height - tiles + 6, nav), height - 220));
}

function drawBanner() {
  if (!banner) return void parts.banner.replaceChildren();
  const { message, undo, offer, trouble, key } = banner;
  const about = banner.about && (app.log.entries.find((it) => it.id === banner.about.id) ?? banner.about);
  const buttons = [
    undo && action('Undo', () => { dismiss(); takeBack(undo); }),
    offer ? action(offer[0], () => { dismiss(); offer[1](); }) : about && action('Edit', () => { dismiss(); app.edit(about); }),
    !undo && !offer && !about && h('button', { class: 'round', 'aria-label': 'Close', onclick: dismiss }, icon('x', 'muted')),
  ];
  const card = h('div', { class: `banner${trouble ? ' trouble' : ''}`, key },
    h('div', { class: 'line' }, trouble ? icon('circle-alert', 'danger') : about && badge(about), h('p', { class: 'words' }, message), buttons),
    about?.kind === 'NAPPY' && about.dirty && undo && h('div', { class: 'wrap', role: 'group', 'aria-label': 'Colour' }, STOOLS.map((stool) =>
      h('button', { class: 'choice', 'aria-pressed': String(about.stool === stool), onclick: () => colour(about, stool, undo) }, label(stool)))),
  );
  card.style.bottom = `${aboveButtons()}px`;
  draw(parts.banner, card);
}

async function colour(nappy, stool, undo) {
  const now = Date.now();
  const change = changeEntry(app.log.entries, nappy.id, (row) => ({ ...row, stool: row.stool === stool ? null : stool }), now);
  const words = banner?.message;
  if (change && (await write(change))) tell(words ?? change.message, { about: change.focus, undo: joinUndo(undo, change.undo) });
}

// Changing the log

const trouble = (words) => tell(app.log.trouble ?? words, { trouble: true });

/** Writes what a tap, a sentence or the editor came to (see domain.js). True once it is safely on the phone. */
export async function write({ save = [], remove = [] }) {
  try {
    for (const id of remove) await app.log.remove(id);
    if (save.length) await app.log.saveAll(save);
    refresh();
    return true;
  } catch (error) {
    trouble(error instanceof NotSaved ? error.message : 'That couldn’t be saved. Please try again.');
    return false;
  }
}

/** Writes a change, says what it did, and offers the way back. */
export async function carryOut(change, { quietly = false } = {}) {
  if (!change || !(await write(change))) return false;
  // Said or typed, a sleep that then couldn't be seen would seem lost.
  if (!tracksSleep() && change.created?.some((it) => it.kind === 'SLEEP')) {
    setTracksSleep(true);
    change = { ...change, message: `${change.message}. Sleep is shown again` };
    refresh();
  }
  if (change.undo) latest = change.undo;
  if (quietly) return true;
  if (change.draft) tell(change.message, { undo: change.undo, offer: ['Add it', () => app.edit(change.draft, true)] });
  else tell(change.message, { undo: change.undo, about: change.focus });
  return true;
}

/** The latest change that can still be taken back, for whoever types or says "undo". */
let latest = null;
export const undoLast = () => (latest ? takeBack(latest) : tell('There’s nothing to undo'));

async function takeBack(undo) {
  latest = null;
  const back = undoing(undo, app.log.entries, Date.now());
  if (await write(back)) tell(back.message);
}

export const remove = (entry) => carryOut(deleteEntry(app.log.entries, entry.id));

/** Changes one entry as it is in the log now, whatever has happened to it since it was drawn. */
export const alter = (id, change) => { const now = Date.now(); return carryOut(changeEntry(app.log.entries, id, (row) => change(row, now), now)); };

let last = null;

/** One of the buttons on the first screen. */
export function perform(what) {
  const now = Date.now();
  if (last && isShakyTap(last.what, what, now - last.at)) return;
  last = { what, at: now };
  return carryOut(domainPerform(app.log.entries, [what], now, { me: app.log.me?.id ?? null }));
}
