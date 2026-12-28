/** A day as a strip: sleep fills it, feeds stand taller than it, nappies sit above, notes tick below. As in the Android app (ui/timeline/DayRibbon.kt). */
import { h } from './dom.js';
import { shapeOf } from './pictures.js';
import { widthInside } from './shell.js';
import { room } from './size.js';
import { DAY, HOUR, capital, clockHourName, elapsed, isFeed, isSpan } from '../format.js';
import { SITTINGS_LOOK_BACK, sittings } from '../sittings.js';
import { isPumping, pumpedIn } from '../pumping.js';

const TOP = 17;
const BAND = 24;
const PHONE = 396; // As if drawn on her phone; other phones only stretch it a little.

/** To count whole feeds, [entries] have to go back SITTINGS_LOOK_BACK further than [from]. */
export function ribbon(entries, from, to, now, onOpen = null) {
  const WIDTH = room() ? widthInside('.ribbon', PHONE) : PHONE;
  const x = (at) => ((Math.min(Math.max(at, from), to) - from) / (to - from)) * WIDTH;
  const end = (it) => (it.kind === 'BOTTLE' ? it.start : it.start + elapsed(it, now));
  const shown = entries.filter((it) => it.start < to && (it.start >= from || (isSpan(it) && end(it) > from)));
  const block = (it, narrowest, top, height, name) => {
    const width = Math.max(x(end(it)) - x(it.start), narrowest);
    return h('rect', { class: name, x: Math.min(x(it.start), WIDTH - width), y: top, width, height, rx: Math.min(name === 'sleep' ? 6 : 3, width / 2) });
  };
  // A solid drop and a solid poo, side by side for a mixed one.
  const nappy = (it) => {
    const both = it.wet && it.dirty;
    const edge = both ? 11 : 6;
    const at = Math.min(Math.max(x(it.start), edge), WIDTH - edge);
    return [
      (it.wet || !it.dirty) && h('path', { class: 'wet', d: `M${at - (both ? 6 : 0)} 1.5c1.6 2.9 3.2 4.5 3.2 6.3a3.2 3.2 0 0 1-6.4 0c0-1.8 1.6-3.4 3.2-6.3z` }),
      it.dirty && h('path', { class: 'dirty', d: shapeOf('dirty'), transform: `translate(${at + (both ? 4.5 : 0) - 6} -0.8) scale(.5)` }),
    ];
  };
  const hours = [];
  for (let at = new Date(from).setMinutes(0, 0, 0); at < to; at += HOUR) if (at >= from && new Date(at).getHours() % 6 === 0) hours.push(at);
  const line = (at, top, bottom, name) => h('line', { class: name, x1: x(at), x2: x(at), y1: top, y2: bottom });

  return h(onOpen ? 'button' : 'div', { class: 'ribbon', onclick: onOpen, role: onOpen ? null : 'img', 'aria-label': inWords(shown, entries, from, to, now) + (onOpen ? '. Open the timeline' : ''), key: 'ribbon' },
    h('svg', { viewBox: `0 0 ${WIDTH} 48`, preserveAspectRatio: 'none', 'aria-hidden': 'true' },
      h('rect', { class: 'band', x: 0, y: TOP, width: WIDTH, height: BAND, rx: 6 }),
      hours.map((at) => line(at, TOP, TOP + BAND, 'hour')),
      shown.filter((it) => it.kind === 'SLEEP').map((it) => block(it, 3, TOP, BAND, 'sleep')),
      shown.filter(isFeed).map((it) => block(it, 5, TOP - 3, BAND + 6, it.kind === 'BREAST' ? 'feed' : 'bottle')),
      shown.filter((it) => it.kind === 'NAPPY').map(nappy),
      shown.filter((it) => it.kind === 'NOTE').map((it) => line(it.start, TOP + BAND + 1, TOP + BAND + 5, isPumping(it) ? 'pump' : 'note')),
      now >= from && now <= to && line(now, TOP - 5, TOP + BAND + 5, 'present')),
    h('span', { class: 'hours', 'aria-hidden': 'true' }, hours.map((at) => {
      const share = x(at) / WIDTH;
      const words = h('span', { class: share < 0.08 ? 'first' : share > 0.92 ? 'last' : null }, clockHourName(at));
      words.style.left = `${share * 100}%`;
      return words;
    })));
}

function inWords(shown, entries, from, to, now) {
  const count = (list, one, many) => list.length && `${list.length} ${list.length === 1 ? one : many}`;
  const of = (kind) => shown.filter((it) => it.kind === kind);
  const what = [count(sittings(entries.filter((it) => it.start >= from - SITTINGS_LOOK_BACK)).filter((it) => it.start >= from && it.start < to), 'feed', 'feeds'), count(of('SLEEP'), 'sleep', 'sleeps'), count(of('NAPPY'), 'nappy', 'nappies'), count(of('NOTE').filter((it) => !isPumping(it)), 'note', 'notes'), count(of('NOTE').filter(pumpedIn), 'pump', 'pumps')].filter(Boolean);
  const when = to - now < 60_000 && to >= now && to - from <= DAY + 1 ? 'Last 24 hours' : capital(`${clockHourName(from)} to ${clockHourName(to)}`);
  return `${when}: ${what.join(', ') || 'nothing logged'}`;
}
