/** Pumping in the Summary: plain figures, without any word on whether that is much or little. As in the Android app (ui/pump/PumpCard.kt). */
import { h } from './dom.js';
import { icon } from './pictures.js';
import { barChart } from './charts.js';
import { nextPumpLine } from './pump.js';
import { refresh } from './shell.js';
import { DAY, capital, dayName, duration, lastDayWindow, longDayName, ml } from '../domain.js';
import { agoAndWhen } from '../ago.js';
import { pumpedLine } from '../pump.js';
import { bySide, nextPumps, pumpDays, pumpFigures, pumpGaps, pumpedIn, pumps } from '../pumping.js';

/** The day whose amount stands beside the bars, or null for the last. */
let picked = null;

/** All that the card shows, or null if she has never pumped, and doesn't plan to. The next one is asked for each time it is drawn. */
export function pumpingOf(entries, now) {
  const last = pumps(entries, now).at(-1) ?? null;
  const next = nextPumps(entries, now);
  return last || next ? { last, next, day: pumpFigures(entries, { ...lastDayWindow(now), from: now - DAY + 1 }, now), gaps: pumpGaps(entries, now), days: pumpDays(entries, 7, now) } : null;
}

export function pumpingCard({ last, next, day, gaps, days }, now) {
  const rows = [
    last && ['Last time', [agoAndWhen(last.start, now), pumpedLine(pumpedIn(last))].filter(Boolean).join(' · ')],
    bySide(day) && ['By side', capital(bySide(day))],
    day.withoutAmount > 0 && day.ml !== null && ['No amount logged', day.withoutAmount === 1 ? '1 time' : `${day.withoutAmount} times`],
    gaps.average !== null && ['Usual gap, last 7 days', `${duration(gaps.average)}, average of ${gaps.count}`],
    day.given !== null && ['Given by bottle, expressed', ml(day.given)],
  ].filter(Boolean);
  const big = (value, words) => h('p', null, h('b', null, value), h('span', null, icon('pump', 'pump'), words));
  return h('section', { class: 'card pumped', key: 'pumping', 'aria-label': 'Pumping, last 24 hours' }, h('h2', { class: 'title' }, 'Pumping, last 24 hours'),
    h('div', { class: 'numbers' }, big(day.count, day.count === 1 ? 'Time' : 'Times'), day.ml !== null && big(ml(day.ml), 'Pumped')),
    rows.length > 0 && h('dl', { class: 'more' }, rows.map(([name, value]) => h('div', { key: name }, h('dt', null, name), h('dd', null, value.replace(/(\d) ml\b/g, '$1\u00A0ml'))))),
    day.given !== null && h('p', { class: 'muted small' }, 'Only what was logged. It doesn’t say how much there is in the fridge.'),
    days.length > 1 && days.some((it) => it.figures.ml !== null) && chart(days),
    nextPumpLine(now, next));
}

function chart(days) {
  const last = days.length - 1;
  const found = days.findIndex((it) => it.date === picked);
  const at = found < 0 ? last : found;
  const words = days.map(({ figures }) => (figures.ml !== null ? ml(figures.ml) : figures.count ? 'no amount logged' : 'nothing logged'));
  return barChart({
    id: 'pumped', title: 'Pumped', picture: 'pump', tint: 'pump', picked: at, about: 'Pumped, day by day',
    bars: days.map(({ date, figures }, i) => ({ key: date, value: figures.ml, words: words[i], tick: dayName(date).slice(0, 3), isOpen: i === last, said: `${i === last ? 'Today so far' : longDayName(date)}: ${words[i]}` })),
    reading: [at === last ? 'Today so far' : dayName(days[at].date), words[at]],
    onPick: (i) => { picked = i === last ? null : days[i].date; refresh(); },
  });
}
