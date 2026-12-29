/** Typing in what is on a box, and holding it against the box once more before it is saved. Every field begins empty: nothing here proposes how much, how far apart or how often. As in the
 * Android app (ui/medicines/MedicineEditor.kt). js/medicinedraft.js says what comes of the fields. */
import { h } from './dom.js';
import { choices, pill } from './bits.js';
import { app, openSheet, tell } from './shell.js';
import { lookPicture } from './lookpicture.js';
import { openLook } from './medicinelook.js';
import { book, change } from './medicinetaking.js';
import { dayLabel, folds, heading, nice, notice, quiet, small, top, typedList, upper, wayTo } from './medicineparts.js';
import { openPicture } from './medicinepicture.js';
import { EMPTY, draftOf, medicineOf, missingIn } from '../medicinedraft.js';
import { medicineFrom, medicineJson } from '../medicines.js';
import { lookWords, looksOf } from '../medicinelooks.js';
import { noMatch } from '../medicinetimes.js';
import { DAYS, noMatchWords } from '../medicinewords.js';
import { timeOfDay } from '../pump.js';
import { addDays, dateOf } from '../domain.js';

const PARTS = ['First thing', 'Morning', 'Midday', 'Afternoon', 'Evening', 'Bedtime'];
const digits = (text) => text.replace(/\D/g, '').slice(0, 2);

/**
 * [before]: the one to change, or null for a new one, begun as [draft]. [title], [note] and [onSkip], "Leave this one out", are for going through a list, where [onSaved] gets each that was
 * saved, and [onBack] is told that somebody went back. [how]: the label's own words, beside when to take it.
 */
export function openMedicineEditor({ before = null, draft: begun = null, title = null, note = null, how = null, onSkip = null, onSaved = null, onBack = null } = {}) {
  const draft = structuredClone(begun ?? (before ? draftOf(before) : { ...EMPTY }));
  const first = JSON.stringify(draft);
  let leaving = false;
  /** What is typed, all of it, ready to be held against the box. */
  let ready = null;
  let saving = false;
  /** A time that is being typed: { part, hour, minute, pm, instead: the one it takes the place of }. */
  let adding = null;
  const fold = folds(() => sheet.draw());
  const set = (more) => { Object.assign(draft, more); leaving = false; sheet.draw(); };
  const isSame = () => leaving || JSON.stringify(draft) === first;

  /** Its picture, as it is while it is typed: what was chosen, or what the others leave it. */
  const lookNow = () => { const { medicines } = book().read; const it = { ...draft, id: before?.id ?? '' }; return looksOf(before ? medicines.map((one) => (one.id === it.id ? it : one)) : [...medicines, it]).get(it.id); };
  const choose = () => openLook({ ...draft, id: before?.id ?? '' }, lookNow(), (look) => { set({ look }); return true; }, 'Take this one');
  /** Then nothing of what stands on the box is another, and it needn't be held against it once more. */
  const isOnlyLook = () => before && JSON.stringify(draft) !== first && JSON.stringify({ ...draft, look: null }) === JSON.stringify({ ...JSON.parse(first), look: null });

  async function save(medicine) {
    // Two taps by a shaky thumb are one.
    if (saving) return;
    // As the other phones will read it, or it would never be seen there.
    if (!medicineFrom(medicine.id, medicineJson(medicine))) return tell('That doesn’t fit together, so it wasn’t saved.', { trouble: true });
    saving = true;
    const isDone = await change(before ? book().change(before, medicine) : book().add(medicine), `${before ? 'Changed' : 'On the list'}: ${medicine.name}`);
    saving = false;
    if (!isDone) return;
    sheet.close();
    onSaved?.(medicine);
  }

  const field = (name, key, { hint = '', rows = 0, number = false, value = draft[key], onText = (text) => set({ [key]: text }) } = {}) => h('label', { class: number ? 'labelled counted' : 'labelled', key }, h('span', null, name),
    h(rows ? 'textarea' : 'input', { class: number ? 'field amount' : 'field', rows: rows || null, value, placeholder: hint || null, inputmode: number ? 'decimal' : null, maxlength: rows ? 600 : 200, autocapitalize: key === 'name' ? 'words' : 'sentences', autocomplete: 'off', spellcheck: 'false', autocorrect: 'off',
      enterkeyhint: rows ? null : 'done', oninput: (e) => onText(e.target.value), onkeydown: (e) => !rows && e.key === 'Enter' && e.target.blur() }));
  const list = (name, options, chosen, onChoose) => h('div', { class: 'one-by-one', key: name }, choices(name, options, chosen, onChoose));

  /** A time of day, with nothing in it to begin with. */
  function newTime() {
    const { part, hour, minute, pm, instead } = adding;
    const type = (key) => (e) => { adding[key] = e.target.value = digits(e.target.value); sheet.draw(); };
    const isGood = hour !== '' && Number(hour) >= 1 && Number(hour) <= 12 && Number(minute) <= 59 && pm !== null;
    const at = (Number(hour) % 12 + (pm ? 12 : 0)) * 60 + Number(minute);
    const input = (words, key) => h('input', { class: 'field', key, inputmode: 'numeric', autocomplete: 'off', placeholder: words, 'aria-label': `Time, ${words}`, value: adding[key], oninput: type(key) });
    const half = (words, value) => h('button', { class: 'choice', role: 'radio', 'aria-checked': String(pm === value), onclick: () => { document.activeElement?.blur(); adding.pm = value; sheet.draw(); } }, words);
    const add = () => { const { [instead]: _, ...others } = draft.times; adding = null; set({ times: { ...others, [at]: part } }); };
    return h('div', { class: 'card', key: 'adding' }, h('p', { class: 'strong' }, part ? `${part} is at` : 'At what time?'), h('div', { class: 'clock', role: 'group', 'aria-label': 'A time to take it' }, input('hour', 'hour'), input('min', 'minute'), half('am', false), half('pm', true)),
      h('div', { class: 'row' }, pill('Cancel', () => { adding = null; sheet.draw(); }, { quiet: true }), pill(isGood ? `${instead === null ? 'Add' : 'Change to'} ${timeOfDay(at)}` : 'Add', add, { wide: true, disabled: !isGood })));
  }
  const begin = (part, instead = null) => { adding = { part, instead, hour: instead === null ? '' : String(Math.floor(instead / 60) % 12 || 12), minute: instead === null ? '' : String(instead % 60).padStart(2, '0'), pm: instead === null ? null : instead >= 720 }; sheet.draw(); };

  /** By the clock, or by a part of the day, which then has a time for its reminder. */
  function atTimes() {
    const times = Object.keys(draft.times).map(Number).sort((a, b) => a - b);
    const takeOut = (at) => { const { [at]: _, ...others } = draft.times; set({ times: others }); };
    const left = PARTS.filter((it) => !Object.values(draft.times).includes(it));
    return [
      times.map((at) => h('div', { class: 'row either', key: `at ${at}` }, pill([draft.times[at], timeOfDay(at)].filter(Boolean).join(', '), () => begin(draft.times[at], at)), pill(`Take ${timeOfDay(at)} out`, () => takeOut(at), { quiet: true }))),
      adding ? newTime() : [
        pill(times.length ? 'Add another time' : 'Add a time', () => begin('')),
        left.length > 0 && [quiet('Or a part of the day, with a time for its reminder:'), h('div', { class: 'by-three', key: 'parts' }, left.map((it) => h('button', { class: 'choice', key: it, onclick: () => begin(it) }, it)))],
      ],
      h('div', { class: 'by-three', key: 'which' }, choices('Which days', [['daily', 'Every day'], ['days', 'Certain days'], ['each', 'Every few days']], draft.which, (which) => set({ which }), { wrap: true })),
      draft.which === 'days' && h('div', { class: 'by-four', role: 'group', 'aria-label': 'Days', key: 'days' }, DAYS.map((name, i) => h('button', { class: 'choice', key: name, 'aria-pressed': String(draft.days.includes(i + 1)), onclick: () => set({ days: draft.days.includes(i + 1) ? draft.days.filter((it) => it !== i + 1) : [...draft.days, i + 1] }) }, name))),
      draft.which === 'each' && field('Every how many days? 2 is every other day', 'each', { number: true }),
    ];
  }
  const plan = () => draft.how === 'times' ? atTimes() : draft.how === 'every' ? [field('Every how many hours, by the label', 'hours', { number: true }), quiet('Counted from when it was last taken.')]
    : draft.how === 'needed' && [field('At least how many hours apart, by the label', 'hours', { number: true }), field('At most how many times in 24 hours, by the label', 'most', { number: true }), quiet('Times, not tablets. Left empty, nothing is said about it.')];

  const dayField = (name, value, onDay) => h('input', { class: 'field', type: 'date', key: name, 'aria-label': name, value: value ?? '', onchange: (e) => onDay(e.target.value || null) });
  const onDay = (day, now) => (day >= addDays(dateOf(now), -1) && day <= addDays(dateOf(now), 1) ? small(dayLabel(day, now)) : dayLabel(day, now));
  function starts(others, now) {
    return [
      list('Starts', [['now', 'From now on'], ['day', draft.start === 'day' && draft.startDay ? `On ${onDay(draft.startDay, now)}`.replace(/^On (today|tomorrow|yesterday)$/, (_, day) => day.replace(/^./, (it) => it.toUpperCase())) : 'On another day'], ...(others.length ? [['after', 'After another one is finished']] : [])], draft.start, (start) => set({ start })),
      draft.start === 'day' && dayField('The day it starts', draft.startDay, (startDay) => set({ startDay })),
      draft.start === 'after' && [h('div', { class: 'two-by-two', key: 'follows' }, choices('Which one it follows', others.map((it) => [it.id, it.name]), draft.after, (after) => set({ after }), { wrap: true })), quiet('It never starts by itself. On that day the app asks.')],
    ];
  }
  const inTheBox = () => [field('How many are in the box now', 'count', { number: true }), field('How many go each time, by the label', 'takes', { number: true }), quiet('It counts down each time one is logged as taken.')];
  const ends = (now) => [
    list('Ends', [['open', 'Nobody said'], ['days', 'After some days'], ['date', draft.end === 'date' && draft.lastDay ? `Last day: ${dayLabel(draft.lastDay, now, true)}` : 'On a date'], ['box', 'When the box is used up']], draft.end, (end) => set({ end })),
    draft.end === 'days' && field('For how many days, by the label', 'lasts', { number: true }), draft.end === 'date' && dayField('Its last day', draft.lastDay, (lastDay) => set({ lastDay })), draft.end === 'box' && inTheBox(),
  ];
  function keptApart(others) {
    const without = (id) => { const { [id]: _, ...left } = draft.apart; return left; };
    return [others.map((it) => { const isOn = it.id in draft.apart; return h('div', { class: 'stack', key: it.id }, h('button', { class: 'choice', 'aria-pressed': String(isOn), onclick: () => set({ apart: isOn ? without(it.id) : { ...draft.apart, [it.id]: '' } }) }, it.name),
      isOn && field(`Hours apart from ${it.name}, by the label`, `apart ${it.id}`, { number: true, value: draft.apart[it.id], onText: (text) => set({ apart: { ...draft.apart, [it.id]: text } }) })); }),
    quiet('Where two planned times are nearer than that, a line says so. Nothing is moved by itself.')];
  }

  const check = (now) => [
    top('Check it against the box', { onBack: () => { ready = null; sheet.draw(); } }),
    h('div', { class: 'body medicines check', key: 'check' }, h('p', null, 'Hold the box beside this. Is every word and every number as on its label?'), h('div', { class: 'medicine', key: 'name' }, lookPicture(lookNow()), h('h2', { class: 'large-title' }, ready.name)), typedList(ready, book().read.medicines, now, { strength: true }),
      noMatch(ready) && notice(nice(noMatchWords(noMatch(ready), ready)), 'no-match'), !before && quiet('Until it is checked, nobody is reminded of it.')),
    h('div', { class: 'foot', key: 'check-foot' }, pill('It matches the box', () => save({ ...ready, checkedAt: Date.now(), checkedBy: app.log.me?.id ?? '' }), { main: true, disabled: saving }),
      h('div', { class: 'row either' }, pill('Go back', () => { ready = null; sheet.draw(); }), !before && pill('Check it later', () => save(ready), { disabled: saving }))),
  ];

  const sheet = openSheet(before ? 'Change a medicine' : 'Add a medicine', () => {
    const now = Date.now();
    if (app.log.privately.within === 'OUT' || !book().mayChange) return [top('Medicines', { onBack: () => sheet.close() }), h('div', { class: 'body' }, h('p', null, onlyThey()))];
    if (ready) return check(now);
    const missing = missingIn(draft);
    const others = book().read.medicines.filter((it) => it.id !== before?.id && it.stopped === null).sort((a, b) => (a.name.toLowerCase() < b.name.toLowerCase() ? -1 : 1));
    const apart = Object.keys(draft.apart).length;
    return [
      top(title ?? (before ? `Change ${before.name}` : 'Add a medicine'), { onBack: () => { sheet.away(); if (!sheet.dialog.open) onBack?.(); } }),
      h('div', { class: 'body medicines', key: 'fields' }, note && notice(note, 'note'), !before && !begun && isSame() && pill('Take a picture of the box', () => { sheet.close(); openPicture(); }, { icon: 'camera' }), quiet('Only what stands on the box or the label. If something isn’t there, leave it empty.'),
        field('Name, as on the box', 'name'), field('Strength and kind', 'strength', { hint: 'As on the box: tablets, capsules, syrup' }), field('How much to take each time', 'amount', { hint: 'Word for word from the label' }),
        field('Words from the label', 'note', { hint: 'With food, whole with water, no alcohol', rows: 2 }), quiet('They are shown each time it is due.'),
        wayTo('Picture', `${upper(lookWords(lookNow()))}. Tap for another one`, choose, 'look', lookNow()),
        h('section', { class: 'stack', key: 'when' }, heading('When'), how && h('p', { class: 'from-label', key: 'how' }, how), list('When', [['times', 'At set times'], ['every', 'Every so many hours'], ['needed', 'Only when needed']], draft.how, (how) => { adding = null; set({ how }); }), plan()),
        h('section', { class: 'stack', key: 'starts' }, heading('Starts'), starts(others, now)), h('section', { class: 'stack', key: 'ends' }, heading('Ends'), ends(now)),
        draft.end !== 'box' && fold('Count what is in the box', draft.count ? `${draft.count}, and ${draft.takes} each time` : 'Then it says how many should be left', inTheBox, { begin: draft.count !== '' }),
        others.length > 0 && fold('Keep apart from another one', apart ? `${apart} chosen` : 'If the label says so', () => keptApart(others), { begin: apart > 0 }),
        fold('What it is for, and who said so', [draft.why, draft.toldBy].filter(Boolean).join(', ') || 'If you like', () => [field('What it is for', 'why'), field('Who said to take it', 'toldBy', { hint: 'The ward, the GP' })])),
      h('div', { class: 'foot', key: 'fields-foot' }, leaving && h('p', { class: 'strong', role: 'alert' }, 'Leave without saving?'), missing && quiet(nice(missing), 'missing'),
        leaving && pill('Leave', () => { sheet.close(); onBack?.(); }), onSkip && pill('Leave this one out', () => { sheet.close(); onSkip(); }),
        isOnlyLook() ? pill('Save', () => save({ ...before, look: draft.look }), { main: true, disabled: saving }) : pill('Next: check it against the box', () => { ready = medicineOf(draft, before, book().read.doses, Date.now()); sheet.draw(); sheet.dialog.querySelector('.body').scrollTop = 0; }, { main: true, disabled: Boolean(missing) || adding !== null })),
    ];
  }, { whole: true, tells: true, onAway: () => { if (ready) { ready = null; return false; } if (isSame()) return true; leaving = true; return false; } });
}
const onlyThey = () => 'Only someone who can change everything can change a medicine.';
