/** One box of the days, large: to say that it was taken or skipped, to move it, or to take back what was logged. As in the Android app (ui/medicines/TickParts.kt). */
import { h } from './dom.js';
import { choices, pill } from './bits.js';
import { lookPicture } from './lookpicture.js';
import { app, openSheet } from './shell.js';
import { badges, marks } from './marks.js';
import { book, change, isLooking, lookingLine, skip, take, takeAway } from './medicinetaking.js';
import { dayLabel, howMuch, nearestTime, nice, notice, quiet, tickLabel, timeFields, top, wayTo } from './medicineparts.js';
import { MISSED_DOSE } from '../medicineadvice.js';
import { standing } from '../medicines.js';
import { move, tickDays, tooNear } from '../medicinetimes.js';
import { atWhen, missedWords, planWords, tooNearWords } from '../medicinewords.js';
import { listed } from '../people.js';
import { DAY, MINUTE, clock, dateOf } from '../domain.js';

const gone = (sheet) => [top('Medicines', { onBack: () => sheet.close() }), h('div', { class: 'body' }, h('p', null, 'It isn’t on the list any more.'))];

/** [at] is where the box is. */
export function openTick(id, at) {
  /** The moment that is being typed. */
  let picking = null;
  const pick = (next) => { picking = next; sheet.draw(); };
  const sheet = openSheet('One time', () => {
    const now = Date.now();
    const medicine = app.log.privately.within === 'OUT' ? null : book().byId(id);
    const tick = medicine && tickDays(medicine, book().read.doses, dateOf(at), dateOf(at), now)[0].ticks.find((it) => it.at === at);
    if (!tick) return gone(sheet);
    const { slot } = tick;
    const then = (work) => { sheet.close(); return work; };
    const canLog = medicine.checkedAt > 0 && medicine.after === null && !tick.doses.length;
    const mayMove = !tick.doses.length && slot && book().mayChange && medicine.stopped === null && medicine.after === null && medicine.plan.how !== 'needed';
    return [
      top(medicine.name, { onBack: () => sheet.close(), look: book().looks.get(id) }),
      h('div', { class: 'body medicines' }, h('p', { class: 'title' }, `${dayLabel(dateOf(tick.at), now, true)}, ${tickLabel(tick)}`), slot?.was && quiet(`Moved from ${clock(slot.was)}.`, 'was'), h('div', { class: 'stack' }, howMuch(medicine)),
        tick.doses.map((dose) => h('section', { class: 'card', key: dose.id }, h('p', { class: 'by' }, badges(marks(app.log), [dose.by]), `${dose.taken ? 'Taken' : 'Skipped'} ${atWhen(dose.at, now)}${book().name(dose.by) ? `, logged by ${book().name(dose.by)}` : ''}`), book().mayTakeBack(dose) && pill('Take this away', () => then(takeAway(dose))))),
        tick.state === 'open' && quiet(`${missedWords([tick], now)} ${MISSED_DOSE}`, 'missed'), !medicine.checkedAt && quiet('It has to be checked against the box first.', 'unchecked'),
        mayMove && wayTo('Take it at another time', 'Only this one, or this and all later ones', () => { sheet.close(); openMove(id, slot); }), lookingLine(id)),
      canLog && h('div', { class: 'foot' },
        picking !== null ? whenTaken(picking, tick.at, pick, (time) => then(take(medicine, slot, time))) : [
          pill('Taken now', () => then(take(medicine, slot)), { main: true, disabled: isLooking() }),
          h('div', { class: 'row either', key: 'others' }, tick.at < now - MINUTE && pill(`Taken at ${clock(tick.at)}`, () => then(take(medicine, slot, tick.at))), pill('Taken at another time', () => pick(Math.min(tick.at, now))), pill('Skipped', () => then(skip(medicine, slot)))),
        ]),
    ];
  }, { whole: true, tells: true });
}

/** Asks for the time of day in the foot of a page: [typed] is the moment so far, close to [near] and never still to come. [set] gets the next, or null to leave it, and [use] the one that counts. */
export const whenTaken = (typed, near, set, use) => h('div', { class: 'stack', key: 'picking' }, h('p', { class: 'strong' }, 'When was it taken?'), timeFields(typed, 'When was it taken', (time) => set(nearestTime(time, near, Date.now()))),
  h('div', { class: 'row' }, pill('Cancel', () => set(null)), pill(`Taken ${atWhen(typed, Date.now())}`, () => use(typed), { main: true, wide: true })));

const WAYS = [['one', 'Only this one'], ['later', 'This and all later ones'], ['all', 'Move the whole rhythm']];

/** Another time for [slot]: first when, then how much of the plan goes along, with what that comes to before anything is saved. */
export function openMove(id, slot) {
  let to = null;
  let which = null;
  const sheet = openSheet('Another time', () => {
    const now = Date.now();
    const medicine = book().byId(id);
    if (!medicine || !book().mayChange) return gone(sheet);
    const { medicines, doses } = book().read;
    const isTimed = medicine.plan.how === 'times';
    const way = isTimed ? which : 'later';
    const moved = to !== null && way ? move(medicine, slot, to, way, doses) : null;
    const next = moved?.medicine;
    const near = next ? tooNear(medicines.map((it) => (it.id === id ? next : it)), doses, now).filter((it) => it.one.id === id || it.other.id === id).slice(0, 3) : [];
    const save = async () => { if (await change(book().move(id, slot, to, way), `${medicine.name}: ${atWhen(to, now)} instead`, 'That couldn’t be moved. Look again')) sheet.close(); };
    return [
      top('Another time', { onBack: () => sheet.close() }),
      h('div', { class: 'body medicines' }, h('div', { class: 'medicine', key: 'what' }, lookPicture(book().looks.get(id)), h('p', null, `${medicine.name}, ${atWhen(slot.at, now)}`)),
        h('div', { class: 'stack', key: 'to' }, h('p', { class: 'strong' }, to === null ? 'Choose the new time' : `Now ${atWhen(to, now)}`), timeFields(to ?? slot.at, `Instead of ${clock(slot.at)}`, (time) => { to = nearestTime(time, slot.was ?? slot.at); sheet.draw(); })),
        to !== null && isTimed && h('div', { class: 'one-by-one', key: 'which' }, choices('How much of it goes along', WAYS, which, (it) => { which = it; sheet.draw(); })),
        moved?.not && notice(nice(moved.not), 'not'),
        next && h('section', { class: 'card', key: 'new' }, h('h2', { class: 'muted small' }, 'The new times'), way !== 'one' && h('p', null, planWords(next.plan)), h('p', null, newTimes(next, doses, Math.min(now, to), now)), near.map((it) => notice(tooNearWords(it, now)))),
        quiet('What was taken stays as it is. The label, or whoever prescribed it, says how far apart they should be.')),
      h('div', { class: 'foot' }, pill('Save', save, { main: true, disabled: !next })),
    ];
  }, { whole: true, tells: true });
}

/** "Next: at 3:30 pm, at 8:00 pm, tomorrow at 8:00 am and on Fri at 2:00 pm". */
function newTimes(medicine, doses, from, now) {
  const { due, coming, next } = standing(medicine, doses, now);
  const all = [due, ...(coming.length ? coming : [next])].filter((it) => it && it.at >= from - DAY).slice(0, 5);
  return all.length ? `Next: ${listed(all.map((it) => atWhen(it.at, now)), 9)}` : 'Nothing more is to come';
}
