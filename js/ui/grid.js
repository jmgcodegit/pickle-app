/** A day by the hour: sleep, feeds, nappies and notes beside each other, as tall as they lasted. As in the Android app (ui/timeline/DayGrid.kt). */
import { h } from './dom.js';
import { icon } from './pictures.js';
import { pictureOf } from './bits.js';
import { app } from './shell.js';
import { markBadge } from './marks.js';
import { openEditor } from './editor.js';
import { tracksSleep } from './prefs.js';
import {
  HOUR, MINUTE, SIDES, clock, clockDigits, duration, elapsed, feedingTime, hourMarks, isRunning, isSpan, label, laneOf, lastSide, layoutLane, nappyName, newEntry, spoken,
} from '../domain.js';

const TALL = 80; // Points for an hour.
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

export function grid(rows, window, now, who) {
  const { from, to } = window;
  const here = now >= from && now < to ? down(now - from) : null;
  const hours = hourMarks(from, to);
  return put(h('div', { class: `lanes grid${wide()}`, key: `grid ${from}` },
    h('div', { class: 'gutter', 'aria-hidden': 'true' }, hours.map((at) => (here === null || Math.abs(down(at - from) - here) > 16) && put(h('span', { key: at }, hourName(at)), { top: px(down(at - from)) })),
      here !== null && put(h('b', { key: 'now' }, clockDigits(now)), { top: px(here) })),
    lanes().map(([lane, name, , , kind]) => h('div', { class: 'lane', key: lane, role: 'group', 'aria-label': name, onclick: (event) => add(event, kind, window) },
      layoutLane(rows.filter((it) => laneOf(it.kind) === lane), window, now, (LEAST / TALL) * HOUR).map((it) => block(it, from, now, who)))),
    h('div', { class: 'rules', 'aria-hidden': 'true' }, hours.map((at) => put(h('i', { key: at }), { top: px(down(at - from)) })), here !== null && put(h('i', { class: 'present', key: 'now' }), { top: px(here) }))),
  { height: px(down(to - from) + 24) });
}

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

/** How tall a line of the words in a block is, at the size she has chosen for her phone. */
const line = () => parseFloat(getComputedStyle(document.documentElement).fontSize) * .765 * 1.3;
const minutes = (millis) => Math.round(millis / MINUTE);

/** The words in a block, the most telling first. The picture beside them says what kind it is. */
function words(entry, now) {
  switch (entry.kind) {
    case 'SLEEP': return [duration(elapsed(entry, now)), isRunning(entry) ? `from ${clockDigits(entry.start)}` : clockDigits(entry.start)];
    case 'BREAST': {
      const sides = SIDES.filter((side) => feedingTime(entry, now, side) >= MINUTE / 2).map((side) => `${label(side)[0]} ${minutes(feedingTime(entry, now, side))}`).join(' · ');
      return [sides || label(lastSide(entry) ?? 'LEFT'), clock(entry.start)];
    }
    case 'BOTTLE': return [entry.amountMl ? `${entry.amountMl} ml` : 'Bottle', clock(entry.start)];
    case 'NAPPY': return [entry.stool ? label(entry.stool) : nappyName(entry), clock(entry.start)];
    default: return [entry.note?.trim() || 'Note', null];
  }
}

function block({ entry, top, bottom, column, columns, clippedStart, clippedEnd }, from, now, who) {
  const tall = down(bottom - top);
  const [first, second] = words(entry, now);
  const mark = who.of(entry);
  const roomy = tall >= 62;
  const [picture, tint] = pictureOf(entry);
  // Whole lines of a note, or the last would be cut through.
  const lines = entry.kind === 'NOTE' ? String(Math.max(1, Math.floor((tall - 8) / line()))) : '';
  const name = ['block', `is-${entry.kind === 'BOTTLE' ? 'bottle' : entry.dirty ? 'dirty' : tint}`, isRunning(entry) && 'running', clippedStart && 'cut-top', clippedEnd && 'cut-bottom', roomy && 'roomy'].filter(Boolean).join(' ');
  // Left runs down the left edge, right down the right one, true to the hours. A gap is a pause.
  const sides = entry.kind === 'BREAST' ? entry.segments.map((it, i) => {
    const share = (at) => Math.min(Math.max((at - from - top) / (bottom - top), 0), 1) * 100;
    const starts = Math.min(share(it.start), 82);
    return (it.end ?? now) > from + top && put(h('i', { class: `side ${it.side === 'LEFT' ? 'left' : 'right'}`, key: i }), { top: `${starts}%`, height: `${Math.max(share(it.end ?? now) - starts, 14)}%` });
  }) : [];
  return put(h('button', { class: name, key: entry.id, 'aria-label': `${spoken(entry, now, mark?.name)}. Edit`, onclick: () => openEditor(app.log.entries.find((it) => it.id === entry.id) ?? entry) },
    sides,
    h('span', { class: entry.kind === 'NAPPY' ? 'pictures solid' : 'pictures' }, entry.wet && entry.dirty && icon('droplet', 'wet', 'tiny'), icon(picture, tint, 'tiny')),
    h('span', { class: 'words' }, put(h('b', null, first), { webkitLineClamp: lines }), roomy && second && h('span', null, second)),
    mark && (roomy || (entry.kind === 'NAPPY' && !(entry.wet && entry.dirty))) && columns === 1 && markBadge(mark, false)),
  { top: px(down(top) + 1), height: px(tall - 2), left: `${(column / columns) * 100}%`, width: `calc(${100 / columns}% - 3px)` });
}

/** Where to look first: a little before now, or the day's first entry. */
export function aim(rows, { from, to }, now) {
  const page = document.getElementById('page');
  const shown = document.querySelector('.grid');
  if (!page || !shown) return;
  const first = rows.length ? Math.max(Math.min(...rows.map((it) => it.start)), from) : from + 6 * HOUR;
  const y = now >= from && now < to ? down(now - from) - page.clientHeight * .5 : down(first - from) - 24;
  page.scrollTop = Math.max(0, y);
}
