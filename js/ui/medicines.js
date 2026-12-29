/** Medicines: the list, which is a place in the bar, what is due, and what comes day by day. Only on phones that are in the private space. js/medicines.js has the rules, js/medicinewords.js the words; nothing here
 * says how much, how often or whether, but what somebody typed from the label. In the same words and order as in the Android app (ui/medicines/MedicinesPage.kt). */
import { h } from './dom.js';
import { icon } from './pictures.js';
import { choices, pill } from './bits.js';
import { lookPicture } from './lookpicture.js';
import { app, go, openSheet, refresh, tell } from './shell.js';
import { onThis } from './device.js';
import { openMedicine, startCard } from './medicinepage.js';
import { badges, endingWith, marks } from './marks.js';
import { openMedicineEditor } from './medicineeditor.js';
import { openPaste } from './medicinepaste.js';
import { openTick } from './medicinetick.js';
import { isRemindingOfMedicines, openMedicineReminders } from './medicineremind.js';
import { book, change, isLooking, lingering, lookingLine, skip, take } from './medicinetaking.js';
import { dayLabel, folds, heading, howMuch, nice, notice, quiet, small, tickLabel, tickPicture, tickSays, top, wayTo } from './medicineparts.js';
import { EVERYONE_CAN, openPrivate } from './private.js';
import { showsMedicines } from './prefs.js';
import { lastOne, tickDays, toStart, tooNear } from '../medicinetimes.js';
import { atWhen, awayWords, dueWords, endWords, lastTaken, medicineLine, medicinesText, missedWords, neededWords, planWords, startWords, tooNearWords, twiceWords } from '../medicinewords.js';
import { ABOUT_MEDICINES, BLEEDING_ELSE, CANT_WAIT, MISSED_DOSE, SAME_INGREDIENT, TELL_PHARMACIST, TOO_MUCH, breastfeedingPage, cantWait, medicineSources } from '../medicineadvice.js';
import { away } from './guide.js';
import { listed } from '../people.js';
import { MINUTE, addDays, dateOf } from '../domain.js';

/** Whether to show anything of it on this phone. */
export const isOpen = () => app.log.privately.within !== 'OUT';

/** Worked out again when something changed, or a minute has gone by. */
let worked = { about: '', all: [] };
export function standings(now = Date.now()) {
  if (!isOpen()) return [];
  const about = [app.log.privately.version, app.log.privately.within, Math.floor(now / MINUTE)].join();
  if (worked.about !== about || worked.log !== app.log) worked = { about, log: app.log, all: book().all(now) };
  return worked.all;
}
export const hasMedicines = () => isOpen() && !book().isEmpty;
/** "Mum’s medicines" */
export const medicinesTitle = () => nice(book().title);

const byName = (a, b) => { const [x, y] = [a.medicine.name.toLowerCase(), b.medicine.name.toLowerCase()]; return x < y ? -1 : x > y ? 1 : 0; };

/** When it ends, or what it waits for. */
export function under(it, now) {
  const { medicine } = it;
  const { medicines, doses } = book().read;
  if (medicine.after === null) return it.stage === 'to_come' ? `Starts ${atWhen(medicine.from, now)}` : endWords(it, doses, now);
  const other = medicines.find((one) => one.id === medicine.after);
  const last = other && lastOne(other, doses, now);
  return `Starts after ${other?.name ?? 'one that isn’t here any more'}${last ? `, whose last one is ${atWhen(last.at, now)}` : ''}`;
}

/** What is due now, with all that has to be known to take it, and the two answers under the thumb. [isTaken]: a moment ago, and it is about to go. */
export function dueCard(it, now, { onPage = false, isTaken = false } = {}) {
  const { medicine, due } = it;
  const { id, name } = medicine;
  const inside = [!onPage && h('b', { class: 'line title' }, name), h('span', { class: 'is-due line' }, [due.part, dueWords(due, now)].filter(Boolean).join('. ')), howMuch(medicine)];
  const about = [!onPage && lookPicture(book().looks.get(id)), h('span', null, inside)];
  return h('section', { class: 'card medicine-card', key: `due ${id}`, 'aria-label': isTaken ? `${name}, taken` : `${name}, due`, 'data-lingers': isTaken }, onPage ? h('div', { class: 'medicine' }, about) : h('button', { class: 'medicine', onclick: () => openMedicine(id) }, about), lookingLine(id),
    isTaken ? h('div', { class: 'is-taken' }, icon('circle-check', 'accent'), 'Taken') : h('div', { class: 'row either' }, pill('Skip', () => skip(medicine, due), { disabled: isLooking(), label: `Skip ${name}` }), pill('Taken', () => take(medicine, due), { main: true, disabled: isLooking(), label: `${name} is taken` })));
}

function neededCard(it, now) {
  const { medicine } = it;
  return h('section', { class: 'card medicine-card', key: `needed ${medicine.id}`, 'aria-label': `${medicine.name}, when needed` },
    h('button', { class: 'medicine', onclick: () => openMedicine(medicine.id) }, lookPicture(book().looks.get(medicine.id)), h('span', null, h('b', { class: 'line title' }, medicine.name), howMuch(medicine), h('span', { class: 'muted small line' }, endingWith(nice(lastTaken(it, now, book().name)), badges(marks(app.log), [it.last?.by]))), neededWords(it, now).map((words) => h('span', { class: 'line' }, words)))),
    lookingLine(medicine.id), pill('Taken now', () => take(medicine, null), { disabled: isLooking(), label: `${medicine.name} is taken now` }));
}

/** All medicines day by day: today with what is done, and as much of the week as wanted. */
function comingDays(all, now, week, turn) {
  const { doses } = book().read;
  const today = dateOf(now);
  const last = addDays(today, week ? 7 : 1);
  const days = new Map(Array.from({ length: week ? 8 : 2 }, (_, i) => [addDays(today, i), []]));
  for (const { medicine, stage } of all) if (medicine.plan.how !== 'needed' && stage !== 'unchecked' && stage !== 'waiting') for (const { day, ticks } of tickDays(medicine, doses, today, last, now)) days.get(day).push(...ticks.map((tick) => ({ medicine, tick })));
  if (!week && [...days.values()].every((it) => !it.length)) return null;
  const row = ({ medicine, tick }) => {
    const { state, doses: done } = tick;
    const about = [tickLabel(tick), state === 'skipped' && 'skipped', state === 'open' && 'not logged', medicine.amount].filter(Boolean).join(', ');
    return h('button', { class: 'day-row', key: `${medicine.id} ${tick.slot?.name ?? ''} ${tick.at}`, 'aria-label': `${medicine.name}, ${tickLabel(tick)}, ${tickSays(tick)}`, onclick: () => openTick(medicine.id, tick.at) },
      tickPicture(tick), lookPicture(book().looks.get(medicine.id), 'small'), h('span', null, h('b', { class: done.length ? 'muted line' : 'line' }, medicine.name), h('span', { class: 'muted small line' }, about)));
  };
  return [...[...days].map(([day, them]) => h('section', { class: 'medicine-day', key: day }, heading(dayLabel(day, now, true)), them.length ? them.sort((a, b) => a.tick.at - b.tick.at || byName(a, b)).map(row) : quiet('Nothing planned'))),
    h('div', { class: 'stack', key: 'week' }, pill(week ? 'Only today and tomorrow' : 'Show the whole week', turn))];
}

function whoSees(now) {
  const { state, waitingToBeSent, hearing } = app.log.privately;
  const isUnsent = waitingToBeSent > 0 && (hearing.heard === null || now - hearing.heard > 2 * MINUTE);
  return [
    state.everyone ? wayTo(EVERYONE_CAN, state.mayChoose ? 'Tap to leave somebody out' : 'Whoever joins later as well', openPrivate, 'who')
      : state.within === 'IN' ? wayTo(`Everyone you choose can see this: ${listed(state.names, 9)}`, state.mayChoose ? 'Nobody else in the log can. Tap to change that' : 'Nobody else in the log can', openPrivate, 'who')
      : state.mayChoose ? wayTo(onThis('Only on this phone'), 'Let everyone in the log see it, or choose who can', openPrivate, 'who') : quiet(onThis('Only on this phone.'), 'who'),
    isUnsent && notice('What was logged here last hasn’t reached the other phones yet. Tell them, so that nobody gives it twice.', 'unsent'),
  ];
}

let week = false;
let fold = folds(refresh);

export const medicines = {
  class: 'padded standing', name: 'Medicines', view,
  entered: (again) => { if (!again) { week = false; fold = folds(refresh); } app.log.privately.look(); },
  isAway: () => !isOpen(),
  sign: () => (isAnyDue() ? { dot: true, says: 'something is due' } : null),
};
/** Whether anything is to be taken now. */
export const isAnyDue = (now = Date.now()) => hasMedicines() && standings(now).some((it) => it.due);

/** Until somebody has said whose they are, that is asked before the first one. */
const asking = (then) => () => (book().isEmpty && book().read.whose === null ? openWhose(then) : then());

function view() {
  const now = Date.now();
  const { mayChange, isEmpty, read } = book();
  const { medicines, doses, unreadable, whose } = read;
  const all = [...standings(now)].sort(byName);
  const at = (...stages) => all.filter((it) => stages.includes(it.stage));
  const row = (it, words) => wayTo(it.medicine.name, words, () => openMedicine(it.medicine.id), it.medicine.id, book().looks.get(it.medicine.id));
  const part = (name, them, show) => them.length > 0 && h('section', { class: 'medicine-group', key: name }, heading(name), them.map(show));
  const missed = all.flatMap((it) => { const words = missedWords(it.missed, now); return words ? [`${it.medicine.name}: ${small(words)}`] : []; });
  const isPlural = unreadable > 1;
  const over = at('over', 'stopped').filter((it) => !it.isArchived);
  const away = all.filter((it) => it.isArchived);
  const isAway = at('on').map((it) => awayWords(it.medicine, now)).find(Boolean);
  return h('div', { class: 'standing-page' },
    h('h1', { class: 'large-title' }, medicinesTitle()),
    h('div', { class: 'body medicines' }, whoSees(now),
      unreadable > 0 && notice(onThis(`${isPlural ? `${unreadable} medicines` : 'One medicine'} can’t be shown on this phone. A newer version of the app wrote ${isPlural ? 'them' : 'it'}. Close this app and open it again to update it.`), 'unreadable'),
      isEmpty ? [h('p', null, 'Write down what is on each box: what it is called, how much to take and when. Then everyone who can see this sees when the next one is due, and can tick it off.'), mayChange && whose !== null && wayTo('Whose medicines', whose.trim() || 'Nobody has said', () => openWhose()), quiet(ABOUT_MEDICINES)] : [
        !isRemindingOfMedicines() && all.some((it) => it.due || it.next) && h('section', { class: 'card', key: 'no-reminders' }, h('p', null, onThis('This phone doesn’t remind of medicines.')), pill(onThis('Remind me on this phone'), openMedicineReminders)),
        toStart(all).map((it) => startCard(it, now)),
        all.filter((it) => it.twice && !it.isArchived).map((it) => h('section', { class: 'card', key: `twice ${it.medicine.id}` }, h('p', null, `${it.medicine.name}: ${nice(twiceWords(it.twice, now, book().name))}`), pill('Look at it', () => openMedicine(it.medicine.id)))),
        isAway && notice(nice(isAway), 'away'),
        part('Due', [...all.filter((it) => it.due), ...lingering.all.filter((was) => all.some((it) => it.medicine.id === was.medicine.id && !it.due))].sort((a, b) => a.due.at - b.due.at), (it) => dueCard(it, now, { isTaken: !all.includes(it) })),
        part('To check against the box', at('unchecked'), (it) => row(it, 'Nobody is reminded of it until that is done')),
        missed.length > 0 && h('section', { class: 'card', key: 'missed' }, missed.map((words) => h('p', { key: words }, words)), quiet(MISSED_DOSE)),
        part('When needed', at('on').filter((it) => it.medicine.plan.how === 'needed'), (it) => neededCard(it, now)),
        comingDays(all, now, week, () => { week = !week; refresh(); }),
        tooNear(medicines, doses, now).slice(0, 3).map((it) => quiet(tooNearWords(it, now), tooNearWords(it, now))),
        part('All of them', at('on', 'to_come', 'waiting'), (it) => row(it, [planWords(it.medicine.plan), under(it, now)].filter(Boolean).join('. '))),
        over.length > 0 && fold(`Finished (${over.length})`, null, () => over.map((it) => row(it, nice(lastTaken(it, now, book().name)))), { key: 'finished' }),
        h('div', { key: 'ways' }, away.length > 0 && wayTo('Archive', `${away.length === 1 ? '1 medicine' : `${away.length} medicines`}, with all that was logged`, openArchive), wayTo(onThis('Reminders on this phone'), isRemindingOfMedicines() ? 'On' : 'Off', openMedicineReminders), wayTo('More', 'Signs that can’t wait, whom to ask, and sharing the list', openMore), mayChange && wayTo('Whose medicines', whose?.trim() || 'Nobody has said', () => openWhose())),
        quiet(ABOUT_MEDICINES),
      ]),
    mayChange && h('div', { class: 'foot page-foot' }, h('div', { class: 'row either' }, pill('Paste a list', asking(openPaste), { icon: 'clipboard-paste' }), pill('Add one', asking(() => openMedicineEditor()), { icon: 'plus', main: isEmpty }))));
}

/** [then]: what was wanted when this got in between. It goes on without an answer as well. */
function openWhose(then = null) {
  let name = book().read.whose ?? '';
  const usual = [...new Map([...book().names, 'Mum'].map((it) => [it.toLowerCase(), it])).values()];
  const set = (next) => { name = next; sheet.draw(); };
  const save = async () => { if (name.trim() && (await change(book().say(name), `${nice(name.trim())}: on the list as whose they are`))) sheet.close(); };
  let isLeft = false;
  const sheet = openSheet('Whose medicines are these?', () => [
    top('Whose medicines are these?', { onBack: () => { isLeft = true; sheet.close(); } }),
    h('div', { class: 'body medicines' }, quiet('So that everyone who helps knows whom they are for.'), h('div', { class: 'two-by-two' }, choices('Whose', usual.map((it) => [it, it]), name.trim(), set, { wrap: true })),
      h('label', { class: 'labelled' }, h('span', null, 'Or somebody else'), h('input', { class: 'field', value: name, maxlength: 30, autocapitalize: 'words', autocomplete: 'off', enterkeyhint: 'done', oninput: (e) => set(e.target.value), onkeydown: (e) => e.key === 'Enter' && e.target.blur() }))),
    h('div', { class: 'foot' }, then && pill('Say it later', () => sheet.close(), { quiet: true }), pill('Save', save, { main: true, disabled: !name.trim() })),
  ], { whole: true, tells: true, onAway: () => (isLeft = true), onClosed: () => { if (!isLeft) then?.(); } });
}

/** What can't wait stands first. It has numbers to call, which have to be legible in Ember too. */
/** Those that were put away, the latest first. */
function openArchive() {
  const sheet = openSheet('Archive', () => {
    const now = Date.now();
    const away = app.log.privately.within === 'OUT' ? [] : standings(now).filter((it) => it.isArchived).sort((a, b) => b.medicine.archived - a.medicine.archived);
    return [top('Archive', { onBack: () => sheet.close() }), h('div', { class: 'body medicines' },
      quiet(away.length ? 'They are stopped, and nothing reminds of them. A tap shows what was logged, and takes one out again.' : 'Nothing is in the archive.', 'about'),
      away.map((it) => wayTo([it.medicine.name, it.medicine.strength].filter(Boolean).join(', '), nice(lastTaken(it, now, book().name)), () => openMedicine(it.medicine.id), it.medicine.id, book().looks.get(it.medicine.id))))];
  }, { whole: true, tells: true });
}

function openMore() {
  const pages = [...new Map([...medicineSources, breastfeedingPage].map((it) => [it.url, it])).values()];
  async function share() {
    const text = medicinesText(standings(), Date.now());
    if (navigator.share) return void navigator.share({ text }).catch((error) => error.name === 'AbortError' || tell('Sharing didn’t open. Please try again.', { trouble: true }));
    try { await navigator.clipboard.writeText(text); tell('Copied'); } catch { tell('That couldn’t be copied.', { trouble: true }); }
  }
  const ring = (number, main) => h('a', { class: main ? 'pill main' : 'pill', href: `tel:${number}` }, icon('phone'), `Ring ${number}`);
  const sheet = openSheet('More', () => [
    top('More', { onBack: () => sheet.close() }),
    h('div', { class: 'body medicines legible' },
      h('section', { class: 'card' }, h('h2', { class: 'title' }, CANT_WAIT), cantWait.map((it) => h('div', { key: it.heading }, h('p', { class: 'strong' }, it.heading), h('ul', { class: 'reasons' }, it.signs.map((sign) => h('li', null, sign))))), ring('999', true)),
      h('p', null, BLEEDING_ELSE), heading('When you aren’t sure'), [TOO_MUCH, MISSED_DOSE, SAME_INGREDIENT, TELL_PHARMACIST].map((it) => h('p', { key: it }, it)), ring('111', false),
      heading('For a midwife, a doctor or a pharmacist'), quiet('The whole list as text: what was typed and when it was last taken. It goes only to whom you send it.'),
      pill(`${navigator.share ? 'Share' : 'Copy'} ${book().read.whose?.trim() ? medicinesTitle() : 'medicines'}`, share, { icon: navigator.share ? 'share-2' : 'copy' }),
      heading('Where this comes from'), h('div', null, pages.map(({ title, url }) => away(title, url))), quiet('All pages were read on 28 December 2026. The signs are in their words.')),
  ], { whole: true, tells: true });
}

// Elsewhere

/** What the first screen says of them, only while something is due, or somebody has to say whether one starts. */
function lineWords(now) {
  if (!hasMedicines() || !showsMedicines()) return null;
  const all = standings(now);
  const line = medicineLine(all, now);
  const [start] = toStart(all);
  return line?.isDue ? { words: line.text, id: line.medicine } : start ? { words: nice(startWords(start)), id: start.medicine.id } : null;
}
/** One line on the first screen, on phones that are in. */
export function medicinesLine(now) {
  const line = lineWords(now);
  return line && h('button', { class: 'next-pump next-medicine due-now', key: 'next-medicine', onclick: () => go('medicines') }, lookPicture(book().looks.get(line.id), 'small'), h('span', null, line.words), icon('chevron-right', 'muted', 'small'));
}
/** Also for whoever has no line about it. */
export const medicineIsDue = (now) => hasMedicines() && Boolean(medicineLine(standings(now), now)?.isDue);
/** For its row in the settings. */
export const medicinesInBrief = () => (hasMedicines() ? onThis(`${medicinesTitle()}: what is due when, and reminders on this phone`) : 'What is due when, for Mum or anyone else.');

/** From the reminder: the app is opened at #medicines, or told by its service worker if it is open already. */
export function listenForMedicines(canOpen) {
  const open = () => { if (canOpen()) go('medicines'); };
  const look = () => {
    if (location.hash !== '#medicines') return;
    history.replaceState(null, '', location.pathname + location.search);
    open();
  };
  addEventListener('hashchange', look);
  navigator.serviceWorker?.addEventListener('message', ({ data }) => { if (data === 'open: medicines') open(); });
  look();
}
