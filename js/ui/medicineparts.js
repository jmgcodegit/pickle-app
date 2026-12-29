/** The small parts that the pages about medicines share. In the same words as in the Android app (ui/medicines/MedicineParts.kt and TickParts.kt). */
import { h } from './dom.js';
import { icon } from './pictures.js';
import { foldRow } from './bits.js';
import { tickCircle } from './celebrate.js';
import { lookPicture } from './lookpicture.js';
import { onThis } from './device.js';
import { clockFields } from './clock.js';
import { addDays, clock, dateOf, dayName, longDayName, momentOf } from '../format.js';
import { atWhen, hoursLong, planWords, some } from '../medicinewords.js';

/** The rules' words, as they are written everywhere else in this app. */
export const nice = (words) => onThis(words)?.replaceAll('\'', '’');
export const upper = (words) => words.replace(/^./, (it) => it.toUpperCase());
export const small = (words) => words.replace(/^./, (it) => it.toLowerCase());

/** The name of a page. [onBack] is to a page further out, and [onClose] out of all of it. [look]: the picture of the medicine it is about, and [onLook] is for a tap on it. */
export const top = (title, { onBack = null, onClose = null, look = null, onLook = null } = {}) => h('div', { class: 'top-row', key: 'top' }, onBack && h('button', { class: 'round', 'aria-label': 'Back', onclick: onBack }, icon('chevron-left', 'muted')),
  look && (onLook ? h('button', { class: 'look-button', 'aria-label': 'Choose its picture', onclick: onLook }, lookPicture(look)) : lookPicture(look)), h('h1', { class: 'large-title' }, title),
  onClose && h('button', { class: 'round', 'aria-label': 'Close', onclick: onClose }, icon('x', 'muted')));
export const heading = (words, look = null) => h('h2', { class: 'medicine-heading', key: `heading ${words}` }, look && lookPicture(look, 'small'), words);
export const quiet = (words, key = null) => words && h('p', { class: 'muted small', key }, words);
/** Something to look at, or to ask somebody. Never in red: it is nobody's mistake. */
export const notice = (words, key = words) => h('div', { class: 'to-look-at', key }, icon('circle-alert', 'accent', 'small'), h('p', null, words));
/** A row that leads somewhere. [look]: the picture of the medicine that it leads to. */
export const wayTo = (title, detail, onclick, key = title, look = null) => h('button', { class: 'setting-row', key, onclick }, look && lookPicture(look), h('span', null, h('b', { class: 'line' }, title), detail && h('span', { class: 'muted small line' }, detail)), icon('chevron-right', 'muted', 'small'));

/** Make it once for each sheet: it remembers which are open. fold(title, detail, inside, { begin: open from the start, key }), where [inside] is only made when it is. */
export function folds(draw) {
  const open = new Map();
  return (title, detail, inside, { begin = false, key = title } = {}) => {
    const isOpen = open.get(key) ?? begin;
    return h('section', { class: 'medicine-fold', key }, foldRow(isOpen, () => { open.set(key, !isOpen); draw(); }, h('span', null, h('b', { class: 'line' }, title), detail && h('span', { class: 'muted small line' }, detail))), isOpen && h('div', { class: 'stack' }, inside()));
  };
}

// What was typed

const fact = (name, words) => h('div', { key: name + words }, h('dt', null, name), h('dd', { class: 'as-typed' }, words));
const nameOf = (medicines, id) => medicines.find((it) => it.id === id)?.name;

/** As it stands on the page, and as it is held against the box. @param {import('../medicines.js').Medicine} it */
export function typedList(it, medicines, now, { strength = false } = {}) {
  const ends = it.box?.ends ? 'When the box is used up' : it.lasts !== null ? `After ${it.lasts} days${it.until !== null && it.after === null ? `, ${atWhen(it.until, now)}` : ''}` : it.until !== null && `Before ${atWhen(it.until, now)}`;
  return h('dl', { class: 'facts' }, [
    strength && ['Strength', it.strength || 'Nothing typed'], ['How much', it.amount || 'Nothing typed'], ['When', planWords(it.plan)], it.note && ['Words from the label', it.note],
    it.after !== null ? ['Starts', `After ${nameOf(medicines, it.after) ?? 'another one'} is finished, once somebody says so`] : it.from > now && ['Starts', upper(atWhen(it.from, now))], ends && ['Ends', ends],
    it.box && ['In the box', `${some(it.box.count)}, and ${some(it.box.each)} each time. Counted ${atWhen(it.box.at, now)}`],
    ...it.apart.map((one) => ['Keep apart', `${hoursLong(one.minutes)} from ${nameOf(medicines, one.from) ?? 'one that isn’t here any more'}`]), it.why && ['For', it.why], it.toldBy && ['Told by', it.toldBy],
  ].filter(Boolean).map(([name, words]) => fact(name, words)));
}

/** The amount and the words from the label: always together, wherever it is due. */
export const howMuch = ({ amount, strength, note }) => [(amount || strength) && h('span', { class: 'how-much', key: 'how-much' }, amount && h('b', { class: 'line' }, amount), strength && h('span', { class: 'muted small line' }, strength)), note && h('span', { class: 'from-label as-typed line', key: 'label' }, note)];

// The days, as on the paper list

/** "Today", "Tomorrow", "Yesterday" or "Tue 23 Dec". */
export function dayLabel(day, now, long = false) {
  const today = dateOf(now);
  return day === today ? 'Today' : day === addDays(today, 1) ? 'Tomorrow' : day === addDays(today, -1) ? 'Yesterday' : long ? longDayName(day) : dayName(day);
}
/** "First thing, 7:00 am", or only the time. @param {import('../medicinetimes.js').Tick} tick */
export const tickLabel = ({ at, slot }) => [slot?.part, clock(at)].filter(Boolean).join(', ');
/** What a screen reader says of a box, and what its picture says to everyone else. */
export function tickSays({ state, doses }) {
  const count = doses.filter((it) => it.taken).length;
  return { taken: count > 1 ? `logged ${count} times` : 'taken', skipped: 'skipped', due: 'due', open: 'not logged', coming: 'to come' }[state];
}
const PICTURES = { skipped: ['minus', 'muted'], due: ['circle', 'accent'], open: ['circle', 'muted'], coming: ['circle', 'muted'] };
/** What the box of a dose is called, for its circle to be found again. */
export const tickKey = ({ medicine, at }) => `${medicine} ${at}`;
export const tickPicture = ({ state, doses }) => (state === 'taken' ? tickCircle(true, tickKey(doses.findLast((it) => it.taken)), { size: 'tick-picture' }) : icon(...PICTURES[state], 'tick-picture'));

/** A row for each day, and in it a box for each time. [days] as from tickDays. */
export function grid(days, now, onTick) {
  const most = Math.min(4, Math.max(1, ...days.map((it) => it.ticks.length)));
  const today = dateOf(now);
  const box = (day, tick) => h('button', { class: `tick-box is-${tick.state}`, key: `${tick.slot?.name ?? ''} ${tick.at}`, 'aria-label': `${dayLabel(day, now)}, ${tickLabel(tick)}, ${tickSays(tick)}`, onclick: () => onTick(tick) },
    // "am" on a line of its own: four times a day have to fit side by side.
    tickPicture(tick), h('span', null, clock(tick.at).split('\u00A0').map((it) => h('span', { class: 'line' }, it))));
  return h('div', { class: `tick-grid of-${most}`, key: 'grid' }, days.map(({ day, ticks }) => h('div', { class: 'tick-day', key: day, role: 'group', 'aria-label': dayLabel(day, now, true) },
    h('span', { class: day === today ? 'is-today' : 'muted' }, dayLabel(day, now)), h('div', { class: 'tick-row' }, ticks.length ? ticks.map((it) => box(day, it)) : h('span', { class: 'muted small nothing' }, 'Nothing')))));
}

// A time of day

/** That time of day no more than half a day from [near]: "1 am" for what was at 11 pm is after midnight. [past]: never one still to come. */
export function nearestTime(time, near, past = null) {
  const day = dateOf(near);
  const all = [-1, 0, 1].map((it) => momentOf(addDays(day, it), time)).sort((a, b) => Math.abs(a - near) - Math.abs(b - near));
  return past === null || all[0] <= past ? all[0] : [0, -1].map((it) => momentOf(addDays(day, it), time)).find((it) => it <= past) ?? past;
}
export const timeFields = clockFields;
