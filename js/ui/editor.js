/** Correcting or adding an entry. As in the Android app (ui/editor/EditorSheet.kt), but times are typed or stepped rather than picked from a dial. */
import { h } from './dom.js';
import { icon } from './pictures.js';
import { action, badge, choices, pill, stoolChoices } from './bits.js';
import { tracksSleep } from './prefs.js';
import { app, carryOut, openSheet, remove } from './shell.js';
import { markBadge, marks } from './marks.js';
import { amountFields, milkChoice } from './quick.js';
import { kindChoice } from './meaning.js';
import { mayChange, whyNot } from './may.js';
import { nameOfNote, noteText } from './marked.js';
import { partOfFeed } from './partof.js';
import { noteWords, withWords } from '../counting.js';
import {
  MINUTE, NOT_YET, SIDES, addDays, changeEntry, clock, dateOf, dayAndTime, dayAside, detail, duration, elapsed, endAt, ending, feedingTime, isChanged, isFeed, isReady, isRunning, isSpan, label,
  mergeEdit, newEntry, onDate, otherSide, saveEntry, shortDay, startAt, tidied, timeOf, title, withExtraSegment, withRoomFor, withSegmentLength, withSegmentSide, withTimes, withoutSegment,
} from '../domain.js';

const KINDS = ['BREAST', 'BOTTLE', 'SLEEP', 'NAPPY', 'NOTE'];
const STEP = 5 * MINUTE;

/** Which kind to add at [at], a moment on the day being looked at. */
export function openAdd(at) {
  const sheet = openSheet('Add something', () => [
    h('div', { class: 'body' }, h('h2', { class: 'title head' }, 'Add'), h('div', { class: 'stack' }, KINDS.filter((kind) => kind !== 'SLEEP' || tracksSleep()).map((kind) => {
      const example = { kind };
      return h('button', { class: 'pill plain', onclick: () => { sheet.close(); openEditor(newEntry(app.log.entries, kind, at, Date.now()), true); } }, badge(example), h('span', null, label(kind)));
    }))),
    h('div', { class: 'foot' }, pill('Cancel', () => sheet.close(), { quiet: true })),
  ]);
}

export function openEditor(original, isNew = false) {
  let draft = original;
  let hint = null;
  let picking = null;
  let otherDay = false;
  let changingKind = false;
  let otherColours = false;
  let leaving = false;

  const set = (next) => { draft = next; hint = null; leaving = false; sheet.draw(); };
  /** Null is a time that can't have happened yet: say so, and leave things as they were. */
  const setTimes = (edit) => {
    if (edit) set(withTimes(draft, edit, Date.now()));
    else { hint = NOT_YET; sheet.draw(); }
  };

  function save() {
    const now = Date.now();
    const { entries, me } = app.log;
    // Another kind is another thing altogether, so nothing of the old one is worth merging.
    const change = isNew || draft.kind !== original.kind ? saveEntry(entries, tidied(draft), now, { me: me?.id ?? null })
      : changeEntry(entries, original.id, (row) => mergeEdit(original, tidied(draft), row, now), now);
    sheet.close();
    carryOut(change);
  }

  /** All about an entry that this phone may only read, and why. */
  const locked = (now) => {
    const { start, end, note, transcript } = original;
    const about = original.kind === 'NOTE' ? null : detail(original, now);
    return [
      h('div', { class: 'body' }, h('div', { class: 'head' }, badge(original), h('h2', { class: 'title' }, original.kind === 'NOTE' ? nameOfNote(original) : title(original))),
        h('p', null, dayAndTime(start) + (end ? ` to ${clock(end)}` : isRunning(original) ? ', still going' : '')),
        about && h('p', null, about), note?.trim() && h('p', { class: 'whole-note' }, noteText(original)),
        transcript?.trim() && transcript !== note && h('p', { class: 'muted small' }, `Heard “${transcript}”`), h('p', { class: 'muted' }, whyNot(original))),
      h('div', { class: 'foot' }, pill('Close', () => sheet.close())),
    ];
  };

  const view = () => {
    const now = Date.now();
    if (!isNew && !mayChange(original)) return locked(now);
    const mark = marks(app.log).of(original);
    const ready = isReady(draft);
    const note = h('textarea', { class: 'field', rows: draft.kind === 'NOTE' ? 3 : 1, autocapitalize: 'sentences', 'aria-label': 'Note', placeholder: draft.kind === 'NOTE' ? 'Temperature, weight, anything at all' : 'Add a note',
      value: noteWords(draft) ?? '', oninput: (e) => { draft = withWords(draft, e.target.value); leaving = false; sheet.draw(); }, key: 'note' });
    return [
      h('div', { class: 'body' },
        h('div', { class: 'head' }, badge(draft), h('h2', { class: 'title' }, isNew ? `Add a ${label(draft.kind).toLowerCase()}` : label(draft.kind))),
        // The words are the point of a note and the amount of a bottle, so those come before the time.
        draft.kind === 'NOTE' && [note, kindChoice(draft.note ?? '', (it) => set({ ...draft, note: it }))],
        draft.kind === 'BOTTLE' && [amountFields(draft.amountMl, (amountMl) => set({ ...draft, amountMl })), milkChoice(draft.milk, (milk) => set({ ...draft, milk }))],
        draft.kind === 'NAPPY' && nappyFields(),
        times(now),
        partOfFeed(draft, now, set),
        draft.kind === 'BREAST' && stretches(now),
        draft.kind !== 'NOTE' && note,
        draft.transcript?.trim() && h('p', { class: 'muted tiny' }, `Heard “${draft.transcript}”`),
        mark && h('p', { class: 'muted tiny' }, markBadge(mark, false), ` Added by ${mark.name}`),
        !isNew && otherKind()),
      h('div', { class: 'foot' },
        leaving && h('p', { class: 'strong', role: 'alert' }, isNew ? 'Save this before closing?' : 'Save the changes?'),
        h('div', { class: 'row' },
          leaving ? pill('Discard', () => sheet.close()) : isNew ? pill('Cancel', () => sheet.close()) : pill('Delete', () => { sheet.close(); remove(original); }, { icon: 'trash-2', tint: 'danger' }),
          pill(ready ? 'Save' : 'Write something first', save, { main: ready, disabled: !ready, wide: true }))),
    ];
  };

  const nappyFields = () => h('div', { class: 'stack' },
    choices('What was in it', [['Wet', 'Wet'], ['Dirty', 'Dirty'], ['Mixed', 'Mixed']], draft.wet && draft.dirty ? 'Mixed' : draft.dirty ? 'Dirty' : 'Wet', (it) => set({ ...draft, wet: it !== 'Dirty', dirty: it !== 'Wet' })),
    draft.dirty && stoolChoices(draft.stool, otherColours, (stool) => set({ ...draft, stool }), () => { otherColours = true; sheet.draw(); }));

  function times(now) {
    const today = dateOf(now);
    const day = dateOf(draft.start);
    const isOther = day !== today && day !== addDays(today, -1);
    return h('div', { class: 'stack' },
      choices('Day', [[addDays(today, -1), 'Yesterday'], [today, 'Today'], [isOther ? day : 'other', isOther ? shortDay(day, now) : 'Other day']], otherDay ? null : day,
        (it) => { if (it === 'other' || isOther && it === day) { otherDay = !otherDay; sheet.draw(); } else { otherDay = false; setTimes(onDate(draft, it, now)); } }),
      otherDay && h('input', { class: 'field', type: 'date', 'aria-label': 'Day', max: today, value: day, onchange: (e) => { if (e.target.value) setTimes(onDate(draft, e.target.value, Date.now())); }, key: 'day' }),
      timeRow('start', isSpan(draft) ? 'Start' : 'Time', draft.start, now, (time) => startAt(draft, time, now)),
      isSpan(draft) && (isRunning(draft)
        ? h('div', { class: 'time-row', key: 'running' }, h('span', { class: 'name' }, 'End'), h('span', { class: 'at' }, h('p', { class: 'small muted' }, 'Still running')), action('Set an end', () => setTimes(ending(draft, now))))
        : timeRow('end', 'End', draft.end, now, (time) => endAt(draft, time, now))),
      draft.kind === 'SLEEP' && h('p', { class: 'muted small centred' }, duration(elapsed(draft, now)) + (isRunning(draft) ? ' so far' : ' asleep')),
      hint && h('p', { class: 'accent small centred', role: 'alert' }, hint));
  }

  /** "Start [−5] 2:10 am [+5]". Tapping the time unfolds fields to type it. */
  function timeRow(which, name, at, now, pick) {
    const aside = which === 'end' ? dayAside(at, draft.start, now) : null;
    const nudge = (by) => { picking = null; setTimes({ [which]: at + by }); };
    return h('div', { class: 'stack', key: which },
      h('div', { class: 'time-row' }, h('span', { class: 'name' }, name),
        h('button', { class: 'step', 'aria-label': `${name} 5 minutes earlier`, onclick: () => nudge(-STEP) }, '−5'),
        h('button', { class: 'at', 'aria-expanded': String(picking === which), 'aria-label': `${name} ${clock(at)}${aside ? `, ${aside}` : ''}, change`, onclick: () => { picking = picking === which ? null : which; sheet.draw(); } }, clock(at), aside && h('small', null, aside)),
        h('button', { class: 'step', 'aria-label': `${name} 5 minutes later`, disabled: at + MINUTE > now, onclick: () => nudge(STEP) }, '+5')),
      picking === which && clockFields(at, name, (time) => setTimes(pick(time))));
  }

  const stretches = (now) => h('div', { class: 'section' }, h('div', { class: 'name' }, h('span', null, 'Sides'), h('span', null, `${duration(feedingTime(draft, now))} in all`)),
    draft.segments.map((it, i) => {
      const length = (it.end ?? now) - it.start;
      const name = label(it.side);
      const change = (by) => set(withSegmentLength(by > 0 ? withRoomFor(draft, by, now) : draft, i, by, now));
      return h('div', { class: 'stretch', key: i },
        h('button', { class: 'side', 'aria-label': `${name}, change to ${label(otherSide(it.side)).toLowerCase()}`, onclick: () => set(withSegmentSide(draft, i, otherSide(it.side))) }, icon('arrow-left-right', 'muted', 'small'), name),
        it.end === null ? h('span', { class: 'length muted' }, `${duration(length)} so far`) : [
          h('button', { class: 'step narrow', 'aria-label': `${name} one minute less`, disabled: length <= MINUTE, onclick: () => change(-MINUTE) }, '−'),
          h('span', { class: 'length' }, duration(length)),
          h('button', { class: 'step narrow', 'aria-label': `${name} one minute more`, onclick: () => change(MINUTE) }, '+'),
          draft.segments.length > 1 && draft.end !== null && h('button', { class: 'round', 'aria-label': `Remove ${name} ${duration(length)}`, onclick: () => set(withoutSegment(draft, i)) }, icon('x', 'muted', 'small'))]);
    }),
    draft.end !== null && h('div', { class: 'row' }, SIDES.map((side) => pill(`Add ${label(side).toLowerCase()}`, () => set(withExtraSegment(withRoomFor(draft, STEP, now), side, STEP, now))))));

  /** Tapped Wet but meant Dirty is easy; this is for a feed that was really a sleep. */
  const otherKind = () => (changingKind
    ? h('div', { class: 'section' }, h('div', { class: 'name' }, 'What was it?'), choices('What was it?', KINDS.map((kind) => [kind, label(kind)]), draft.kind, (kind) => { changingKind = false; set(asKind(kind)); }, { wrap: true }))
    : h('button', { class: 'link', onclick: () => { changingKind = true; sheet.draw(); } }, 'It was something else', icon('chevron-right', 'muted', 'small')));

  function asKind(kind) {
    if (kind === original.kind) return original;
    const { id, updatedAt, addedBy, note, transcript, start, end } = draft;
    const fresh = newEntry(app.log.entries.filter((it) => it.id !== id), kind, start, Date.now());
    const same = { ...fresh, id, updatedAt, addedBy, note: (isFeed(fresh) ? note : noteWords(draft)) || fresh.note, transcript };
    if (!isSpan(same) || !end) return isSpan(same) ? same : { ...same, start };
    return withTimes(same, { start, end }, Date.now());
  }

  const sheet = openSheet(isNew ? `Add a ${label(original.kind).toLowerCase()}` : !mayChange(original) ? label(original.kind) : `Edit ${label(original.kind).toLowerCase()}`, view, {
    saves: true,
    onAway: () => { if (leaving || !isNew && !mayChange(original) || !(isNew ? isReady(draft) && draft !== original : isChanged(original, draft) || draft.kind !== original.kind)) return true; leaving = true; return false; },
  });
}

/** Hours and minutes to type, and am or pm to tap: always by the 12-hour clock, whatever the phone is set to. */
function clockFields(at, name, onTime) {
  const [hours, minutes] = timeOf(at).split(':').map(Number);
  const read = (row) => { const [hour, minute] = [...row.querySelectorAll('input')].map((it) => parseInt(it.value, 10)); return hour >= 1 && hour <= 12 && minute >= 0 && minute <= 59 ? [hour, minute] : null; };
  const choose = (row, pm) => { const time = read(row); if (time) onTime(`${String((time[0] % 12) + (pm ? 12 : 0)).padStart(2, '0')}:${String(time[1]).padStart(2, '0')}`); };
  const field = (words, value) => h('input', { class: 'field', inputmode: 'numeric', autocomplete: 'off', maxlength: 2, enterkeyhint: 'done', 'aria-label': `${name}, ${words}`, value,
    onfocusin: (e) => e.target.select(), onchange: (e) => choose(e.target.parentNode, hours >= 12), onkeydown: (e) => e.key === 'Enter' && e.target.blur() });
  const half = (words, pm) => h('button', { class: 'choice', role: 'radio', 'aria-checked': String(hours >= 12 === pm), onclick: (e) => { const row = e.target.parentNode; document.activeElement?.blur(); choose(row, pm); } }, words);
  return h('div', { class: 'clock', role: 'group', 'aria-label': `${name}, typed`, key: 'clock' }, field('hour', String(hours % 12 || 12)), field('minutes', String(minutes).padStart(2, '0')), half('am', false), half('pm', true));
}
