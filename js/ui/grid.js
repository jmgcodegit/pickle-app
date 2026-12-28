/** A day by the hour: sleep, feeds, nappies and notes beside each other, as tall as they lasted. As in the Android app (ui/timeline/DayGrid.kt). */
import { h } from './dom.js';
import { icon } from './pictures.js';
import { pictureOf } from './bits.js';
import { app, pane } from './shell.js';
import { room } from './size.js';
import { isHeld } from './drag.js';
import { markBadge } from './marks.js';
import { spokenEntry } from './marked.js';
import { briefNote } from './meaning.js';
import { openEditor } from './editor.js';
import { openEntry } from './note.js';
import { tracksSleep } from './prefs.js';
import { mayChange } from './may.js';
import { layoutFeeds } from '../feedlane.js';
import { spokenWhole, totalOf } from '../sittings.js';
import { isPumping, pumpedIn } from '../pumping.js';
import { minutesOf, mlOf } from '../pump.js';
import {
  HOUR, MINUTE, SIDES, clock, clockDigits, duration, elapsed, feedingTime, hourMarks, isRunning, isSpan, label, laneOf, lastSide, layoutLane, ml, nappyName, newEntry,
} from '../domain.js';

export const TALL = 80; // Points for an hour.
const LEAST = 28; // For a block, or it couldn't be read, or hit.
const FIVE = 5 * MINUTE;
const LANES = [['SLEEP', 'Sleep', 'moon', 'sleep', 'SLEEP'], ['FEED', 'Feeds', 'baby', 'feed', 'BREAST'], ['NAPPY', 'Nappies', 'droplet', 'wet', 'NAPPY'], ['NOTE', 'Notes', 'notebook-pen', 'note', 'NOTE']];
/** Without the first, unless sleep is tracked or going on now. */
const lanes = () => (tracksSleep() || app.log.running.sleep ? LANES : LANES.slice(1));
const wide = () => (lanes().length < LANES.length ? ' three' : '');
const down = (millis) => (millis / HOUR) * TALL;
/** The page's own rules forbid style="…", but not this. */
const put = (node, style) => { Object.assign(node.style, style); return node; };
const px = (points) => `${Math.round(points * 10) / 10}px`;
const hourName = (at) => { const hour = new Date(at).getHours(); return `${hour % 12 || 12} ${hour < 12 ? 'am' : 'pm'}`; };

/** Lane names, in the part that stays at the top. */
export const laneNames = () => h('div', { class: `lanes names${wide()}`, 'aria-hidden': 'true' }, h('span'), lanes().map(([, name, picture, tint]) => h('span', null, icon(picture, tint, 'tiny'), name)));

export function grid(rows, feeds, window, now, who) {
  const { from, to } = window;
  const here = now >= from && now < to ? down(now - from) : null;
  const hours = hourMarks(from, to);
  return put(h('div', { class: `lanes grid${wide()}`, key: `grid ${from}` },
    h('div', { class: 'gutter', 'aria-hidden': 'true' }, hours.map((at) => (here === null || Math.abs(down(at - from) - here) > 16) && put(h('span', { key: at }, hourName(at)), { top: px(down(at - from)) })),
      here !== null && put(h('b', { key: 'now' }, clockDigits(now)), { top: px(here) }),
      rows.filter(isHeld).flatMap((it) => [it.start, ...(it.end && down(it.end - it.start) > 22 ? [it.end] : [])]).map((at) => put(h('b', { class: 'held-at', key: `held ${at}` }, clockDigits(at)), { top: px(down(at - from)) }))),
    lanes().map(([lane, name, , , kind]) => h('div', { class: 'lane', key: lane, role: 'group', 'aria-label': name, onclick: (event) => add(event, kind, window) },
      lane === 'FEED' ? feedLane(feeds, window, now, who) : layoutLane(rows.filter((it) => laneOf(it.kind) === lane), window, now, (LEAST / TALL) * HOUR).map((it) => block(it, from, now, who)))),
    h('div', { class: 'rules', 'aria-hidden': 'true' }, hours.map((at) => put(h('i', { key: at }), { top: px(down(at - from)) })), here !== null && put(h('i', { class: 'present', key: 'now' }), { top: px(here) }))),
  { height: px(down(to - from) + 24) });
}

/** The parts of one feed each have their block, below one another, tied together by an outline with their total. It is heard once, before its parts. */
function feedLane(feeds, window, now, who) {
  const { placed, ties } = layoutFeeds(feeds, window, now, (LEAST / TALL) * HOUR, ((line() + 4) / TALL) * HOUR);
  return placed.flatMap((it) => {
    const begins = ties.findIndex((tie) => tie.whole.parts.includes(it.entry));
    return [begins >= 0 && tied(...ties.splice(begins, 1), now), block(it, window.from, now, who)];
  });
}

const tied = ({ whole, top, bottom, header, column, columns }, now) => put(h('div', { class: 'tie', key: `tie ${whole.first.id}`, role: 'img', 'aria-label': spokenWhole(whole, now) },
  put(h('span', null, totalOf(whole, now)), { height: px(down(header)) })), { top: px(down(top)), height: px(down(bottom - top) + 2), left: `${(column / columns) * 100}%`, width: `calc(${100 / columns}% - 1px)` });

/** A tap where nothing is offers to add something at that time. Nothing is saved until she says so. */
function add(event, kind, { from, to }) {
  const lane = event.target.closest('.lane');
  // A short entry is smaller than a fingertip: just beside it means it.
  const near = [...lane.querySelectorAll('.block')].map((it) => [it, it.getBoundingClientRect()])
    .map(([it, box]) => [it, Math.max(box.top - event.clientY, event.clientY - box.bottom, box.left - event.clientX, event.clientX - box.right)]).sort((x, y) => x[1] - y[1])[0];
  if (near && near[1] <= 12) return void near[0].click();
  const y = event.clientY - lane.getBoundingClientRect().top;
  const at = Math.round((from + (y / TALL) * HOUR) / FIVE) * FIVE;
  if (at < from || at >= to || at > Date.now()) return;
  openEditor(newEntry(app.log.entries, kind, at, Date.now()), true);
}

/** The lanes' shares are those in css/app.css. */
function laneWidth(lane) {
  const root = parseFloat(getComputedStyle(document.documentElement).fontSize);
  const width = pane('timeline')?.clientWidth ?? 428;
  const all = (room() ? Math.min(width - 40, 40 * root) : Math.min(width, 40 * root) - 32) + 20 - 2.9 * root;
  const shares = lanes().length < LANES.length ? { FEED: 1.5, NAPPY: 1.45, NOTE: 1.35 } : { SLEEP: 1, FEED: 1.52, NAPPY: 1.46, NOTE: 1.18 };
  return (all * shares[lane]) / Object.values(shares).reduce((sum, it) => sum + it, 0);
}

const pen = document.createElement('canvas').getContext('2d');
function widthOf(text) {
  pen.font = `500 ${parseFloat(getComputedStyle(document.documentElement).fontSize) * .765}px Atkinson, system-ui, sans-serif`;
  return pen.measureText(text.replace(/\d/g, '0')).width; // Digits are all as wide as each other there.
}

/** How tall a line of the words in a block is, at the size she has chosen for her phone. */
const line = () => parseFloat(getComputedStyle(document.documentElement).fontSize) * .765 * 1.3;
const minutes = (millis) => Math.round(millis / MINUTE);

/** The words in a block, the most telling first. The picture beside them says what kind it is. */
function words(entry, now) {
  switch (entry.kind) {
    // "1h34" where it is narrow, as when only the end of a sleep is on this day.
    case 'SLEEP': { const what = duration(elapsed(entry, now)); return [[what, what.replace(/(\d+h)\s(\d+)m/, '$1$2')], isRunning(entry) ? `from ${clockDigits(entry.start)}` : clockDigits(entry.start), what]; }
    case 'BREAST': {
      const sides = SIDES.filter((side) => feedingTime(entry, now, side) >= MINUTE / 2).map((side) => `${label(side)[0]} ${minutes(feedingTime(entry, now, side))}`).join(' · ');
      const what = sides || label(lastSide(entry) ?? 'LEFT');
      // Three columns beside each other can leave less than on a phone.
      return [[`${clockDigits(entry.start)} · ${what}`, what, room() && duration(feedingTime(entry, now))].filter(Boolean), clock(entry.start), what];
    }
    case 'BOTTLE': { const what = entry.amountMl ? `${entry.amountMl} ml` : 'Bottle'; return [[`${clockDigits(entry.start)} · ${what}`, what], clock(entry.start), what]; }
    case 'NAPPY': return [[entry.stool && `${nappyName(entry)} · ${label(entry.stool).toLowerCase()}`, entry.stool && label(entry.stool), nappyName(entry)].filter(Boolean), clock(entry.start), entry.stool ? label(entry.stool) : nappyName(entry)];
    default: {
      const pumped = pumpedIn(entry);
      if (!pumped) return [briefNote(entry) || 'Note', null];
      const what = (mlOf(pumped) !== null ? ml(mlOf(pumped)) : minutesOf(pumped) !== null ? duration(minutesOf(pumped) * MINUTE) : 'Pumped').replaceAll(' ', '\u00A0');
      return [[what, what.replace(/\u00A0ml$/, '')], null];
    }
  }
}

function block({ entry, top, bottom, column, columns, clippedStart, clippedEnd, lowered = 0, tied: isTied = false }, from, now, who) {
  const tall = down(bottom - top);
  const mark = who.of(entry);
  const roomy = tall >= 62;
  const marked = mark && (roomy || (entry.kind === 'NAPPY' && !(entry.wet && entry.dirty))) && columns === 1;
  const [says, second, short] = words(entry, now);
  // The longest that fits, as on Android. With a line of its own for the time, the first needn't repeat it.
  const room = laneWidth(laneOf(entry.kind)) / columns - (entry.kind === 'BREAST' ? 41 : 33) - (entry.wet && entry.dirty ? 17 : 0) - (marked && !roomy ? 22 : 0) - (isTied ? 6 : 0);
  const first = roomy && short ? short : Array.isArray(says) ? says.find((it) => widthOf(it) <= room) ?? says.at(-1) : says;
  const [picture, tint] = pictureOf(entry);
  // Whole lines of a note, or the last would be cut through.
  const lines = entry.kind === 'NOTE' ? String(Math.max(1, Math.floor((tall - 8) / line()))) : '';
  const name = ['block', `is-${entry.kind === 'BOTTLE' ? 'bottle' : entry.dirty ? 'dirty' : entry.kind === 'NOTE' ? 'note' : tint}`, isPumping(entry) && 'is-pump', isRunning(entry) && 'running', clippedStart && 'cut-top', clippedEnd && 'cut-bottom', roomy && 'roomy', isHeld(entry) && 'held'].filter(Boolean).join(' ');
  // Left runs down the left edge, right down the right one, true to the hours. A gap is a pause.
  const sides = entry.kind === 'BREAST' ? entry.segments.map((it, i) => {
    const share = (at) => Math.min(Math.max((at - from - top + lowered) / (bottom - top), 0), 1) * 100;
    const starts = Math.min(share(it.start), 82);
    return (it.end ?? now) > from + top - lowered && put(h('i', { class: `side ${it.side === 'LEFT' ? 'left' : 'right'}`, key: i }), { top: `${starts}%`, height: `${Math.max(share(it.end ?? now) - starts, 14)}%` });
  }) : [];
  return put(h('button', { class: name, key: entry.id, 'data-id': entry.id, 'aria-label': `${spokenEntry(entry, now, mark?.name)}. ${mayChange(entry) ? 'Edit' : 'Open'}`, onclick: () => openEntry(entry) },
    sides,
    h('span', { class: entry.kind === 'NAPPY' ? 'pictures solid' : 'pictures' }, entry.wet && entry.dirty && icon('droplet', 'wet', 'tiny'), icon(picture, tint, 'tiny')),
    h('span', { class: 'words' }, put(h('b', null, first), { webkitLineClamp: lines }), roomy && second && h('span', null, second)),
    marked && markBadge(mark, false)),
  { top: px(down(top) + 1), height: px(tall - 2), left: isTied ? `calc(${(column / columns) * 100}% + 3px)` : `${(column / columns) * 100}%`, width: `calc(${100 / columns}% - ${isTied ? 9 : 3}px)` });
}

/** Where to look first: a little before now, or the day's first entry. */
export function aim(rows, { from, to }, now) {
  const page = pane('timeline');
  const shown = document.querySelector('.grid');
  if (!page || !shown) return;
  const first = rows.length ? Math.max(Math.min(...rows.map((it) => it.start)), from) : from + 6 * HOUR;
  const y = now >= from && now < to ? down(now - from) - page.clientHeight * .5 : down(first - from) - 24;
  page.scrollTop = Math.max(0, y);
}
