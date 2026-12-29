/** What every screen shares: the log, the places in the bar, sheets, and the message about what was just done. */
import { setTracksSleep, tracksSleep } from './prefs.js';
import { draw, h, morphChildren } from './dom.js';
import { icon } from './pictures.js';
import { room, whenRoomChanges } from './size.js';
import { onThis } from './device.js';
import { action, badge, pill, stoolChoices } from './bits.js';
import { offerAfter } from './meaning.js';
import { hush } from './celebrate.js';
import { NotAllowed, NotSaved } from '../log.js';
import { managers, mayChange, whyNot } from './may.js';
import { changeEntry, deleteEntry, isShakyTap, joinUndo, perform as domainPerform, undoing } from '../domain.js';

const BANNER = 10_000;
const PLACES = [['now', 'Now', 'house'], ['timeline', 'Timeline', 'chart-no-axes-gantt'], ['tasks', 'Tasks', 'circle-check'], ['medicines', 'Medicines', 'pill'], ['summary', 'Summary', 'clipboard-list']];
/** What a message is kept clear of. */
const FOOT = '.adding .pill, .page-foot';

/** What stands side by side where there is room for it. The first gives the place its name. */
const BESIDE = { two: { now: ['now', 'timeline'] }, three: { now: ['now', 'timeline', 'summary'], timeline: ['timeline', 'list'] } };

export const app = { /** @type {import('../log.js').Log} */ log: null, place: 'now', pretending: false };

const screens = {};
const sheets = [];
let banner = null;
let parts = null;
let whenIdle = () => {};

export const busy = () => sheets.length > 0 || Boolean(document.activeElement?.matches('input, textarea') && document.activeElement.value);

/** Nobody is in the middle of anything, and nothing is being said. */
export const isQuiet = () => !busy() && !banner;

/** [views] maps each place to what draws it: { class, name, view(), entered(again, at), settle(), sign(): what its button in the bar shows, { count } or { dot }, and { says } aloud, isAway(): whether this phone hasn't got it }; [idle] is called whenever nothing is in the middle of being done. */
export function start(views, idle) {
  Object.assign(screens, views);
  whenIdle = idle;
  const root = document.getElementById('app');
  parts = { root, page: h('main', { id: 'page', tabindex: '-1' }), banner: h('div', { id: 'banner', role: 'status', 'aria-live': 'polite' }), nav: h('nav', { 'aria-label': 'Places' }) };
  const pretending = app.pretending && h('p', { class: 'pretending' }, 'Made-up entries, to try things out. Nothing here is kept. ', h('a', { href: './' }, 'Finish'));
  root.replaceChildren(...[pretending, parts.page, parts.banner, parts.nav].filter(Boolean));
  lay();
  whenRoomChanges(() => { lay(); parts.page.replaceChildren(); refresh(); settle(); });
  tick();
  settle();
  document.addEventListener('visibilitychange', () => document.hidden || refresh());
}

/** At the side, the places come before the page for the Tab key and for screen readers too. */
const lay = () => (room() ? parts.page.before(parts.nav) : parts.root.append(parts.nav));

const beside = () => BESIDE[room()]?.[app.place] ?? null;
const shown = () => beside() ?? [app.place];
/** Whether [name] can be seen now, by itself or beside something else. */
export const isShown = (name) => shown().includes(name);
/** What scrolls when [name] is scrolled: the page, or its own column. */
export const pane = (name) => parts?.page.querySelector(`:scope > [data-of='${name}']`) ?? parts?.page ?? null;

/** Scrolls each to where it is best looked at first. */
const settle = () => { for (const name of shown()) screens[name].settle?.(); };

const measuring = new Set();
/** How wide the inside of [selector] is where there are columns. Until it is there it counts as [usual], and is drawn again if that was wrong. */
export function widthInside(selector, usual) {
  const find = () => { const it = document.querySelector(selector); return it ? it.clientWidth : 0; };
  const width = find() || usual;
  if (!measuring.has(selector)) {
    measuring.add(selector);
    queueMicrotask(() => { measuring.delete(selector); const now = find(); if (now && now !== width) refresh(); });
  }
  return width;
}

/** Timers count in seconds, everything else in minutes. Redrawing changes only what differs. */
function tick() {
  if (!document.hidden) { refresh(); app.look?.(); }
  const { feed, sleep } = app.log.running;
  const since = feed ? (feed.segments.at(-1)?.start ?? feed.start) : sleep?.start ?? 0;
  setTimeout(tick, 1005 - ((Date.now() - since) % 1000));
}

export function refresh() {
  if (!parts) return;
  // It was taken from this phone while it was being looked at.
  if (screens[app.place].isAway?.()) { app.place = 'now'; parts.page.replaceChildren(); }
  const columns = beside();
  parts.page.className = columns ? 'beside' : screens[app.place].class;
  draw(parts.page, columns ? columns.map((name) => h('section', { class: `pane ${screens[name].class}`, 'data-of': name, 'aria-label': screens[name].name, key: name }, screens[name].view())) : screens[app.place].view());
  drawBanner();
  draw(parts.nav, ...[...PLACES.filter(([name]) => !screens[name].isAway?.()).map(place), ...(room() ? [settingsButton('place cog', h('span', null, 'Settings')), app.keysButton?.()] : [])].filter(Boolean));
  for (const sheet of sheets) sheet.draw();
}

function place([name, text, picture]) {
  const { count = 0, dot = false, says = null } = screens[name].sign?.() ?? {};
  return h('button', { class: 'place', key: name, 'aria-current': app.place === name && 'page', 'aria-label': says && `${text}, ${says}`, onclick: () => go(name) }, icon(picture), h('span', null, text),
    count ? h('b', { class: 'count' }, count > 9 ? '9+' : String(count)) : dot && h('i', { class: 'dot' }));
}

/** The way to the settings: at the top of the first screen, or where the bar is at the side, at its foot. */
export function settingsButton(name, ...inside) {
  const isNew = Boolean(app.updateIsReady?.());
  return h('button', { class: name, key: 'settings', 'aria-label': isNew ? 'Settings, an update is ready' : 'Settings', 'aria-current': app.place === 'settings' && 'page', onclick: () => go('settings') }, icon('settings', 'muted'), inside, isNew && h('i', { class: 'dot' }));
}

/** [at] is a part of that place to open, if it has any. */
export function go(name, at = null) {
  if (screens[name].isAway?.()) return;
  const again = app.place === name;
  app.place = name;
  for (const it of shown()) screens[it].entered?.(again, at);
  parts.page.replaceChildren();
  parts.page.scrollTop = 0;
  dismiss();
  refresh();
}

// Sheets

/**
 * Something on top of the page. [view] returns its body and its foot, and is asked again whenever anything changes.
 * [onAway] can keep it open when it is dismissed with a tap beside it, by returning false.
 * [saves]: the main button in its foot is what Enter does (keys.js). [wide] has two columns where there is room. [tells]: messages are shown in it, over its foot, and don't wait
 * until it is closed.
 */
export function openSheet(name, view, { whole = false, wide = false, saves = false, tells = false, onAway = () => true, onClosed = () => {} } = {}) {
  const dialog = h('dialog', { class: whole ? 'whole' : wide ? 'wide' : null, 'data-saves': saves, 'aria-label': name });
  const sheet = {
    draw() { morphChildren(dialog, [h('div', { class: 'sheet', tabindex: '-1', autofocus: true }, view(sheet)), tells && h('div', { class: 'over', role: 'status', 'aria-live': 'polite' }, sheet === sheets.at(-1) && banner && bannerCard())].filter(Boolean)); },
    tells,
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
export function ask(heading, about, yes, onYes, { danger = false } = {}) {
  const [title, text] = [heading, about].map(onThis);
  openSheet(title, (sheet) => [
    h('div', { class: 'body' }, h('h2', { class: 'title' }, title), h('p', { class: 'muted' }, text)),
    h('div', { class: 'foot' }, pill(yes, () => { sheet.close(); onYes(); }, { icon: danger ? 'trash-2' : null, main: !danger, tint: danger ? 'danger' : null }), pill('Cancel', () => sheet.close(), { quiet: true })),
  ]);
}

// Messages

/** [about] is the entry it is about, [undo] is what domain.js made to take it back, or for what isn't an entry a function that does, and says whether that was still possible, [offer] is another button: [words, what it does].
 * [question] takes the place of the message, with two answers: { picture, title, words, yes, no, onYes, soft: neither answer is urged }. */
export function tell(message, { about = null, undo = null, offer = null, question = null, trouble = false } = {}) {
  clearTimeout(banner?.timer);
  banner = { message, about, undo, offer, question, trouble, key: Date.now(), timer: setTimeout(dismiss, trouble || question ? 2 * BANNER : BANNER) };
  refresh();
}

export function dismiss() {
  if (!banner) return;
  clearTimeout(banner.timer);
  banner = null;
  if (parts) drawBanner();
}

/** Where there is room: over the buttons of the first screen, or if it would cover a timer there, beside them; elsewhere at the bottom, and above Add. */
function besideButtons(card) {
  const box = (it) => it?.getBoundingClientRect();
  const tiles = parts.page.querySelector('.tiles');
  const above = [...parts.page.querySelectorAll('.middle > *')].at(-1);
  const fits = tiles && (!above || box(tiles).top - box(above).bottom > card.offsetHeight + 16);
  const where = pane(tiles && !fits && isShown('timeline') ? 'timeline' : 'now');
  const buttons = fits || where === parts.page ? tiles ?? where.querySelector(FOOT) : where.querySelector(FOOT);
  const { left, width } = box(where);
  const { height } = box(parts.root);
  const wide = Math.min(width - 32, 620);
  const up = Math.min(Math.max(height - (box(buttons)?.top ?? Infinity) + 10, 24), height - 220);
  Object.assign(card.style, { left: `${Math.round(left + (width - wide) / 2)}px`, right: 'auto', width: `${Math.round(wide)}px`, bottom: `${Math.round(up)}px` });
}

/** How far up the message goes: over the strip on the first screen, over Add on the timeline and among the tasks, else just over the microphone. */
function aboveButtons() {
  const { height } = parts.page.parentNode.getBoundingClientRect();
  const nav = parts.nav.getBoundingClientRect().height + 32;
  const tiles = parts.page.querySelector(`.tiles, ${FOOT}`)?.getBoundingClientRect().top;
  return Math.round(tiles === undefined ? nav : Math.min(Math.max(height - tiles + 6, nav), height - 220));
}

function drawBanner() {
  const sheet = sheets.at(-1);
  if (sheet?.tells) { parts.banner.replaceChildren(); return void sheet.draw(); }
  if (!banner) return void parts.banner.replaceChildren();
  const card = bannerCard();
  if (!room()) card.style.bottom = `${aboveButtons()}px`;
  draw(parts.banner, card);
  if (room()) besideButtons(parts.banner.firstChild);
}

function bannerCard() {
  const { message, undo, offer, question, trouble, key } = banner;
  const about = banner.about && (app.log.byId(banner.about.id) ?? banner.about);
  const buttons = [
    undo && action('Undo', () => { dismiss(); takeBack(undo); }),
    offer ? action(offer[0], () => { dismiss(); offer[1](); }) : about && mayChange(about) && action('Edit', () => { dismiss(); app.edit(about); }),
    !undo && !offer && !about && h('button', { class: 'round', 'aria-label': 'Close', onclick: dismiss }, icon('x', 'muted')),
  ];
  return question ? asking(question, undo, key) : h('div', { class: `banner${trouble ? ' trouble' : ''}`, key },
    h('div', { class: 'line' }, trouble ? icon('circle-alert', 'danger') : about && badge(about), h('p', { class: 'words' }, message), buttons),
    about?.kind === 'NAPPY' && about.dirty && undo && mayChange(about) && stoolChoices(about.stool, banner.others, (stool) => colour(about, stool, undo), () => { banner.others = true; drawBanner(); }),
  );
}

const asking = ({ picture: [picture, tint], title, words, yes, no, onYes, soft = false }, undo, key) => h('div', { class: 'banner', key },
  h('div', { class: 'line' }, h('span', { class: `badge is-${tint}` }, icon(picture)), h('p', { class: 'words' }, title, h('span', { class: 'line-below' }, words)), undo && action('Undo', () => { dismiss(); takeBack(undo); })),
  h('div', { class: 'row' }, pill(yes, () => { dismiss(); onYes(); }, { main: !soft }), pill(no, dismiss)));

async function colour(nappy, stool, undo) {
  const now = Date.now();
  const change = changeEntry(app.log.entries, nappy.id, (row) => ({ ...row, stool }), now);
  const words = banner?.message;
  if (change && (await write(change))) tell(words ?? change.message, { about: change.focus, undo: joinUndo(undo, change.undo) });
}

// Changing the log

const trouble = (words) => tell(onThis(app.log.trouble ?? words), { trouble: true });

/** Does [work], and says so if it couldn't be saved. */
export async function trying(work) {
  try { return await work(); } catch (error) { trouble(error instanceof NotSaved ? error.message : 'That couldn’t be saved. Please try again.'); return null; }
}

/** Writes what a tap, a sentence or the editor came to (see domain.js). True once it is safely on the phone. */
export async function write({ save = [], remove = [] }) {
  try {
    // Before the first step, or a change in two would be left half done.
    const refused = app.log.refused?.({ save, remove });
    if (refused) throw new NotAllowed(refused);
    for (const id of remove) await app.log.remove(id);
    if (save.length) await app.log.saveAll(save);
    refresh();
    return true;
  } catch (error) {
    if (error instanceof NotAllowed) tell(error.entry ? whyNot(error.entry) : `Only ${managers()} can change this.`);
    else trouble(error instanceof NotSaved ? error.message : 'That couldn’t be saved. Please try again.');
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
  change = { ...change, undo: change.undo && asItIsCalled(change.undo), focus: change.focus && (app.log.byId(change.focus.id) ?? change.focus) };
  if (change.undo) latest = change.undo;
  if (quietly) return true;
  if (change.draft) tell(change.message, { undo: change.undo, offer: ['Add it', () => app.edit(change.draft, true)] });
  else tell(change.message, { undo: change.undo, about: change.focus, question: offerAfter(change) });
  return true;
}

/** Something was done that isn't an entry, such as a task: says so, and [undo] takes it back, resolving to whether that was still possible. */
export function done(message, undo) {
  latest = undo;
  tell(message, { undo });
}

/** The latest change that can still be taken back, for whoever types or says "undo". */
let latest = null;
export const undoLast = () => (latest ? takeBack(latest) : tell('There’s nothing to undo'));

/** An entry has another name once it has moved into the private space, or out of it. */
function asItIsCalled(undo) {
  const now = (id) => app.log.byId(id)?.id ?? id;
  const named = (it) => ({ ...it, id: now(it.id) });
  return { ...undo, restore: undo.restore.map(named), left: undo.left.map(named), remove: undo.remove.map(now) };
}

async function takeBack(undo) {
  latest = null;
  if (typeof undo === 'function') return trying(async () => tell((await undo()) ? 'Undone' : 'Not undone. It has been changed on another phone since'));
  const back = undoing(asItIsCalled(undo), app.log.entries, Date.now());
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
  if (what.type === 'stopFeed') hush();
  return carryOut(domainPerform(app.log.entries, [what], now, { me: app.log.me?.id ?? null }));
}
