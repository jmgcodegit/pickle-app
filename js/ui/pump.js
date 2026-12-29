/** Pumping, for whoever pumps: the sheet to log it, the timer, and the line that says when the next one is. As in the Android app (ui/pump). The rules are in js/pump.js and
 * js/pumping.js, the page with the plan in ui/pumpplan.js. */
import { h } from './dom.js';
import { icon } from './pictures.js';
import { choices, pill } from './bits.js';
import { app, openSheet, perform, refresh, tell } from './shell.js';
import { clockFields } from './clock.js';
import { gapMinutes } from './gap.js';
import { mayManage } from './may.js';
import { openPumpPlan } from './pumpplan.js';
import { whereItGoes } from './private.js';
import { pumpTimer, setPumpTimer, setTracksPumping, tracksPumping } from './prefs.js';
import { DAY, MINUTE, NOT_YET, amountStep, clock, dayAside, duration, entry, expectedFeed, lastWhole, ml, startAt, stopwatch, withTimes } from '../domain.js';
import { asNote } from '../marked.js';
import { FORGOTTEN_PUMP, counted, giving, givingSide, isApart, lasting, minutesOf, mlOf, pumpedOf, pumpedOn, saying, startedPump, switched, timerOn, withOf } from '../pump.js';
import { nextPumps, nextWords, pumpPlanNote, pumpedIn, withFeed } from '../pumping.js';

const SIDES = [['LEFT', 'Left', 'Left side'], ['RIGHT', 'Right', 'Right side'], ['BOTH', 'Both', 'Both sides']];
const LENGTHS = [5, 10, 15, 20, 30];
const AMOUNTS = [30, 60, 90, 120];
/** In the first days, and below that much. */
const LITTLES = [2, 5, 10, 15];
const LITTLE = 20;
const MOST = 999;
const STEP = 5 * MINUTE;

// What the buttons do

/** Whoever starts a timer wants to see it, so this switches pumping on as well. One that is running goes on. */
export function startPump(on = null, at = null) {
  const running = pumpTimer();
  const from = running?.[0].from ?? Math.min(at ?? Date.now(), Date.now());
  if (!running) { setTracksPumping(true); setPumpTimer(startedPump(on, from)); }
  tell(Date.now() - from >= MINUTE ? `Pumping since ${clock(from)}` : 'Pumping timer started');
}

/** What the timer had counted is in it by now, so that goes, but not before it is safe in the log. */
async function save(pumped, at) {
  if (await perform({ type: 'logPump', pumped, at })) { setPumpTimer(null); refresh(); }
}

// The fields, for the sheet and the editor. A second tap on what is chosen takes it away: nothing has to be said.

/** Draws them for what they are given, and remembers only whether each side is asked for by itself. */
function pumpFields(first) {
  let apart = first.left?.ml != null && first.right?.ml != null;
  const again = (list, chosen, name, set, more) => h('div', { class: `row ${more ?? ''}`.trim(), role: 'group', 'aria-label': name }, list.map(([value, words, said]) =>
    h('button', { class: 'choice', 'aria-pressed': String(value === chosen), 'aria-label': said, onclick: () => { document.activeElement?.blur(); set(value === chosen ? null : value); } }, words)));

  function amount(value, name, set) {
    const typed = (event) => {
      const field = event.target;
      const clean = field.value.replace(',', '.').replace(/[^\d.]/g, '').replace(/(\..*)\./g, '$1').slice(0, 5);
      const next = parseFloat(clean);
      if (next > MOST) { field.value = bare(value); return; }
      if (field.value !== clean) field.value = clean;
      set(Number.isNaN(next) ? null : next);
    };
    const now = value ?? 0;
    const step = (up) => { document.activeElement?.blur(); const next = now + (up ? 1 : -1) * amountStep(now, up); set(next > 0 ? Math.min(next, MOST) : null); };
    return h('div', { class: 'time-row' },
      h('button', { class: 'step', 'aria-label': `${name}, less`, disabled: now <= 0, onclick: () => step(false) }, '−'),
      h('input', { class: 'field amount', inputmode: 'decimal', autocomplete: 'off', 'aria-label': `${name} in millilitres`, value: bare(value), placeholder: '– ml', oninput: typed }),
      h('button', { class: 'step', 'aria-label': `${name}, more`, onclick: () => step(true) }, '+'));
  }
  const small = mlOf(first) !== null && mlOf(first) < LITTLE;

  return (pumped, set, little = small) => {
    const on = withOf(pumped);
    const [minutes, all] = [minutesOf(pumped), mlOf(pumped)];
    const [left, right] = [pumped.left, pumped.right];
    const bothTimed = on === 'BOTH' && left?.minutes != null && right?.minutes != null;
    const each = on === 'BOTH' && apart;
    const part = (name, aside, ...inside) => h('div', { class: 'section', key: name }, h('div', { class: 'name' }, h('span', null, name), aside && h('span', { class: 'said-so' }, aside)), inside);
    return h('div', { class: 'stack loose pump-fields', key: 'pump-fields' },
      again(SIDES, on, 'Side', (it) => set(pumpedOn(pumped, it)), 'sides'),
      part('How long', bothTimed ? `Left ${duration(left.minutes * MINUTE)}, right ${duration(right.minutes * MINUTE)}` : minutes !== null && duration(minutes * MINUTE),
        again(LENGTHS.map((it) => [it, `${it}m`, `${it} minutes`]), bothTimed ? null : minutes, 'How long', (it) => set(lasting(pumped, it)))),
      // An amount for both together stays until a side has its own, and is saved. Over two empty fields it has to say what it is.
      part('How much', each && all !== null && `${ml(all)} ${left?.ml != null || right?.ml != null ? 'in all' : 'for both together'}`,
        each ? ['left', 'right'].map((side) => h('div', { class: 'of-side', key: side }, h('b', null, side === 'left' ? 'Left' : 'Right'), amount(pumped[side]?.ml ?? null, side === 'left' ? 'Left, amount' : 'Right, amount', (it) => set(givingSide(pumped, side, it)))))
          : h('div', { class: 'stack', key: 'all' }, amount(all, 'Amount', (it) => set(giving(pumped, it))),
            again((little ? LITTLES : AMOUNTS).map((it) => [it, bare(it), ml(it)]), all, 'Usual amounts', (it) => set(giving(pumped, it)))),
        on === 'BOTH' && choices('Amount', [[false, 'In all'], [true, 'Each side']], each, (it) => { document.activeElement?.blur(); apart = it; set(!it && isApart(pumped) ? giving(pumped, all) : pumped); })));
  };
}

const bare = (amount) => (amount === null ? '' : ml(amount).replace(' ml', ''));

/** In the editor: the same fields, and the words that go with them. [original] is the note it was opened with. */
export function pumpedFields(original) {
  const fields = pumpFields(pumpedIn(original));
  // As typed, or the space at the end of a word would go before the next one is there.
  let words = pumpedIn(original).more ?? '';
  return (draft, set) => {
    const pumped = pumpedIn(draft);
    const next = (it) => set({ ...draft, note: asNote(it) });
    return pumped && [fields(pumped, next), h('textarea', { class: 'field', rows: 1, autocapitalize: 'sentences', 'aria-label': 'Note', placeholder: 'Add a note', value: words, oninput: (e) => { words = e.target.value; next(saying(pumped, words)); }, key: 'note' })];
  };
}

/** The row for it among what can be added on the timeline. [add] is given the note to begin with. */
export const pumpAdder = (add) => tracksPumping() && h('button', { class: 'pill plain', key: 'pump', onclick: () => add(asNote(pumpedOf())) }, h('span', { class: 'badge is-pump' }, icon('pump')), h('span', null, 'Pump'));

/** Save works as it is. Everything else is only for whoever can still see straight. */
export function openPump() {
  // As it was when the sheet opened: the lengths stand still while the amounts are filled in.
  const timer = pumpTimer();
  const opened = Date.now();
  let pumped = timer ? counted(timer, opened) : pumpedOf();
  /** Null: she has just finished. */
  let at = timer ? timer[0].from : null;
  let picking = false;
  let hint = null;
  const fields = pumpFields(pumped);
  const lately = app.log.entries.filter((it) => it.start > opened - 3 * DAY).map(pumpedIn).filter(Boolean).map(mlOf).filter((it) => it !== null);
  const little = lately.length > 0 && Math.max(...lately) < LITTLE;
  const canPlan = !timer && mayManage() && !pumpPlanNote(app.log.entries);

  const began = (now) => at ?? Math.max(now, opened) - (minutesOf(pumped) ?? 0) * MINUTE;
  const begin = (moment) => { at = Math.min(moment, Date.now()); hint = null; sheet.draw(); };
  function typed(time) {
    const now = Date.now();
    const note = entry({ kind: 'NOTE', start: began(now) });
    const edit = startAt(note, time, now);
    if (edit) return begin(withTimes(note, edit, now).start);
    hint = NOT_YET;
    sheet.draw();
  }

  function start(now) {
    const from = began(now);
    const aside = dayAside(from, now, now) ?? (at !== null ? null : minutesOf(pumped) === null ? 'just now' : 'until now');
    const step = (words, by, said, disabled = false) => h('button', { class: 'step', 'aria-label': `Start ${said}`, disabled, onclick: () => { picking = false; begin(began(Date.now()) + by); } }, words);
    return h('div', { class: 'stack pump-start', key: 'start' },
      h('div', { class: 'time-row' }, h('span', { class: 'name' }, 'Start'), step('−5', -STEP, '5 minutes earlier'),
        h('button', { class: 'at', 'aria-expanded': String(picking), 'aria-label': `Start ${clock(from)}${aside ? `, ${aside}` : ''}, change`, onclick: () => { picking = !picking; sheet.draw(); } }, clock(from), aside && h('small', null, aside)),
        step('+5', STEP, '5 minutes later', from + MINUTE > now)),
      picking && clockFields(from, 'Start', typed), hint && h('p', { class: 'accent small centred', role: 'alert' }, hint));
  }

  const sheet = openSheet('Pump', () => [
    h('div', { class: 'body' }, h('div', { class: 'head' }, icon('pump', 'pump'), h('h2', { class: 'title' }, 'Pump')),
      whereItGoes() && h('p', { class: 'muted small', key: 'where' }, whereItGoes()),
      fields(pumped, (it) => { pumped = it; sheet.draw(); }, little), start(Date.now()),
      canPlan && pill('Plan the next one', () => openPumpPlan(), { quiet: true })),
    h('div', { class: 'foot' }, timer
      ? [pill('Save', () => { sheet.close(); save(pumped, at); }, { main: true }), pill('Stop without saving', () => { setPumpTimer(null); sheet.close(); }, { quiet: true })]
      : h('div', { class: 'row either' }, pill('Start timer', () => { sheet.close(); startPump(withOf(pumped), at); }, { icon: 'play' }), pill('Save', () => { sheet.close(); save(pumped, at); }, { main: true }))),
  ], { saves: true });
}

// On the first screen

/** While she pumps, on the phone that has the timer. Done opens the sheet, where the amount goes, and the timer runs on until that is saved. */
export function pumpCard(now) {
  const timer = pumpTimer();
  if (!timer) return null;
  const { from } = timer[0];
  return h('section', { class: 'timer pumping', key: 'pumping', 'aria-label': 'Pumping' },
    h('div', { class: 'top' }, h('span', { class: 'badge is-pump' }, icon('pump')),
      h('div', null, h('h2', { class: 'strong' }, 'Pumping ', h('span', { role: 'timer' }, stopwatch(Math.max(now - from, 0)))), h('p', { class: 'muted small' }, `Since ${clock(from)}${now - from > FORGOTTEN_PUMP ? '. Still going?' : ''}`)),
      h('button', { class: 'pill done', onclick: openPump }, 'Done')),
    choices('Pumping', SIDES.map(([side, words]) => [side, words, `Pumping, ${words.toLowerCase()}`]), timerOn(timer), (side) => { setPumpTimer(switched(pumpTimer() ?? timer, side, Date.now())); refresh(); }));
}

const feedDue = (now) => { const last = lastWhole(app.log.entries, now); return last && now - last.start < DAY ? expectedFeed(last, { gapMinutes: gapMinutes() }) : null; };
/** What is planned, and a word if a feed is expected at about the same time: [words, or null]. @param {import('../pumping.js').NextPumps} next */
export const nextInWords = (next, now) => [nextWords(next, now), withFeed(next, feedDue(now), now)];

/** One quiet line, and under it another if a feed is expected at about the same time. A tap opens the plan. */
export function nextPumpLine(now, next = nextPumps(app.log.entries, now)) {
  if (!next) return null;
  const [words, feed] = nextInWords(next, now);
  return h('button', { class: 'next-pump', key: 'next-pump', onclick: () => openPumpPlan() }, icon('pump', 'pump'), h('span', null, words, feed && h('span', { class: 'muted small line' }, feed)), icon('chevron-right', 'muted', 'small'));
}

/** From the reminder: the app is opened at #pump, or told by its service worker if it is open already. [canOpen]: nobody is in the middle of anything. */
export function listenForPumping(canOpen) {
  const open = () => { if (canOpen()) openPump(); };
  const look = () => {
    if (location.hash !== '#pump') return;
    history.replaceState(null, '', location.pathname + location.search);
    open();
  };
  addEventListener('hashchange', look);
  navigator.serviceWorker?.addEventListener('message', ({ data }) => { if (data === 'open: pump') open(); });
  look();
}
