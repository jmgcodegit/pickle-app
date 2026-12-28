/**
 * Changing when something was by dragging it on the timeline: its middle moves all of it, its top or bottom edge only the beginning or the end. With a mouse at once, with a finger
 * after holding it a moment, so that the page can still be scrolled. The same five-minute steps and limits as in the Android app (ui/timeline/Adjusting.kt). Not on a phone.
 */
import { room } from './size.js';
import { app, alter, isShown, refresh } from './shell.js';
import { mayChange } from './may.js';
import { MINUTE, elapsed, isRunning, isSpan, snapped, withTimes } from '../domain.js';

const FAR = 4; // Points a mouse may wander in a click.
const HOLD = 350;
const EDGE = 9;
const STEP = 5 * MINUTE;

/** { id, origin, grip: 'start'|'end'|'body', edit, y, window, hour } while something is being dragged. */
let held = null;
/** A finger or a button is down on a block, and nothing has come of it yet. */
let waiting = null;
/** Dropped, and not in the log yet. It stays where it is meanwhile, rather than jump back for a moment. */
let landing = null;
let justDragged = false;

/** How [entry] stands on the screen: where it is being dragged to, if it is. */
export const shownNow = (entry) => { const it = held ?? landing; return it?.id === entry.id ? withTimes(entry, it.edit, Date.now()) : entry; };
/** The log as it would be if what is held were let go here. */
export const withHeld = (entries) => (held || landing ? entries.map(shownNow) : entries);
export const isHeld = (entry) => held?.id === entry.id;

const within = (value, least, most) => Math.min(Math.max(value, least), most);

function editFor({ grip, origin, window: day }, delta, now) {
  const start = snapped(origin.start, delta);
  if (grip === 'start') return { start: within(start, Math.min(origin.start, day.from), origin.end ? Math.max(origin.start, origin.end - STEP) : now) };
  if (grip === 'end') return { end: within(snapped(origin.end, delta), Math.min(origin.end, origin.start + STEP), Math.max(origin.end, Math.min(now, day.to))) };
  const latest = isRunning(origin) ? now : Math.min(now - elapsed(origin, now), day.to - MINUTE);
  const to = within(start, Math.min(origin.start, day.from), Math.max(origin.start, latest));
  return isRunning(origin) ? { start: to } : { moveTo: to };
}

function grab() {
  const { block, pointer, touch } = waiting;
  clearTimeout(waiting.timer);
  held = { ...waiting, edit: {} };
  waiting = null;
  if (!touch) block.setPointerCapture?.(pointer);
  document.documentElement.classList.add('dragging');
  refresh();
}

function drop(saves) {
  clearTimeout(waiting?.timer);
  waiting = null;
  if (!held) return;
  const { id, edit } = held;
  landing = saves && Object.keys(edit).length ? held : null;
  held = null;
  document.documentElement.classList.remove('dragging');
  justDragged = true;
  setTimeout(() => { justDragged = false; }, 50);
  if (landing) alter(id, (row, now) => withTimes(row, edit, now)).finally(() => { landing = null; refresh(); });
  refresh();
}

/** Which part of [block] is under the pointer. A short one can only be moved. */
function gripAt(block, entry, y) {
  const { top, bottom, height } = block.getBoundingClientRect();
  if (!isSpan(entry) || height < 4 * EDGE) return 'body';
  if (y - top < EDGE && !block.matches('.cut-top')) return 'start';
  return bottom - y < EDGE && entry.end !== null && !block.matches('.cut-bottom') ? 'end' : 'body';
}

/** [windowOf] gives the day on the screen, and [hour] is how tall an hour is. */
export function listenToDragging(windowOf, hour) {
  const blockAt = (event) => (room() && isShown('timeline') ? event.target.closest?.('.grid .block') : null);
  const entryOf = (block) => app.log.entries.find((it) => it.id === block?.dataset.id);

  document.addEventListener('pointerdown', (event) => {
    const block = event.isPrimary && event.button === 0 && blockAt(event);
    const entry = block && entryOf(block);
    if (!entry || !mayChange(entry)) return;
    const touch = event.pointerType === 'touch';
    waiting = { id: entry.id, origin: entry, block, pointer: event.pointerId, touch, x: event.clientX, y: event.clientY, window: windowOf(), scrolled: block.closest('.pane, #page').scrollTop, grip: gripAt(block, entry, event.clientY) };
    if (touch) waiting.timer = setTimeout(grab, HOLD);
  });
  document.addEventListener('pointermove', (event) => {
    if (waiting && event.pointerId === waiting.pointer && Math.hypot(event.clientX - waiting.x, event.clientY - waiting.y) > FAR * (waiting.touch ? 2 : 1)) {
      if (waiting.touch) return drop(false); // It is scrolling.
      if (!event.buttons) return void (waiting = null);
      grab();
    }
    if (!held) return void hover(event);
    if (event.pointerId !== held.pointer) return;
    const edit = editFor(held, ((event.clientY - held.y) / hour) * 60 * MINUTE, Date.now());
    if (JSON.stringify(edit) === JSON.stringify(held.edit)) return;
    held.edit = edit;
    refresh();
  });
  document.addEventListener('pointerup', (event) => { if (event.pointerId === (held ?? waiting)?.pointer) drop(true); });
  document.addEventListener('pointercancel', () => drop(false));
  // Once something is held, the finger is for that and no longer for scrolling.
  document.addEventListener('touchmove', (event) => { if (held) event.preventDefault(); }, { passive: false });
  document.addEventListener('contextmenu', (event) => { if (held || waiting?.touch) event.preventDefault(); });
  addEventListener('keydown', (event) => { if (event.key === 'Escape' && held) { event.preventDefault(); event.stopPropagation(); drop(false); } }, true);
  // Letting go isn't a click.
  addEventListener('click', (event) => { if (justDragged) { justDragged = false; event.preventDefault(); event.stopPropagation(); } }, true);

  /** The cursor says what dragging would do. */
  function hover(event) {
    if (event.pointerType === 'touch') return;
    const block = blockAt(event);
    const entry = entryOf(block);
    if (entry && mayChange(entry)) block.dataset.grip = gripAt(block, entry, event.clientY);
  }
}
