/** One medicine: what is due of it, its days with a box for each time, what was typed from its label, and what can be changed. As in the Android app (ui/medicines/MedicinePage.kt). */
import { h } from './dom.js';
import { pill } from './bits.js';
import { app, ask, openSheet } from './shell.js';
import { badges, marks } from './marks.js';
import { dueCard, under } from './medicines.js';
import { book, change, isLooking, lingering, lookingLine, take } from './medicinetaking.js';
import { chooseLook } from './medicinelook.js';
import { openMedicineEditor } from './medicineeditor.js';
import { openTick, whenTaken } from './medicinetick.js';
import { folds, grid, heading, howMuch, nice, notice, quiet, top, typedList } from './medicineparts.js';
import { DONT_STOP, MISSED_DOSE } from '../medicineadvice.js';
import { dosesOf, standing } from '../medicines.js';
import { lastOne, noMatch, tickDays, toStart, tooNear } from '../medicinetimes.js';
import { atWhen, awayWords, lastTaken, leftWords, missedWords, neededWords, noMatchWords, planWords, startWords, tooNearWords, twiceWords } from '../medicinewords.js';
import { addDays, dateOf, dayAndTime } from '../domain.js';

const MOST_LOGGED = 60;
const IS_THE_BOX = 'Hold the box beside this. Is every word and every number as on its label?';
const earliest = (...days) => days.filter(Boolean).reduce((a, b) => (b < a ? b : a));
const latest = (...days) => days.filter(Boolean).reduce((a, b) => (b > a ? b : a));

/** The question on the day, and the answer. [start]: one of what toStart found. */
export function startCard({ medicine, after }, now) {
  return h('section', { class: 'card', key: `start ${medicine.id}` }, h('p', null, nice(startWords({ medicine, after }))),
    book().mayChange ? pill(`Start ${medicine.name}`, () => change(book().begin(medicine.id), `${medicine.name} starts now`)) : quiet('Someone who can change everything can start it.'));
}

export function openMedicine(id) {
  /** From three days ago to a week ahead, as far as it goes, and more either way when asked for. */
  let [back, ahead] = [3, 7];
  let picking = null;
  const pick = (next) => { picking = next; sheet.draw(); };
  const fold = folds(() => sheet.draw());

  function days(medicine, doses, now) {
    if (medicine.after !== null) return null;
    const isNeeded = medicine.plan.how === 'needed';
    const today = dateOf(now);
    const { stopped, until } = medicine;
    const end = isNeeded ? now : stopped !== null && stopped <= now ? stopped : until !== null && until <= now ? until : lastOne(medicine, doses, now)?.at ?? null;
    const last = end === null ? null : dateOf(end);
    const first = dateOf(Math.min(medicine.from, dosesOf(doses, medicine)[0]?.at ?? Infinity));
    const from = latest(first, addDays(earliest(today, last), -back));
    const to = latest(from, earliest(latest(isNeeded ? today : addDays(today, ahead), first), last));
    const list = tickDays(medicine, doses, from, to, now);
    if (list.every((it) => !it.ticks.length)) return null;
    return h('section', { class: 'stack', key: 'days' }, heading('Day by day', book().looks.get(id)), from > first && pill('Earlier', () => { back += 14; sheet.draw(); }, { quiet: true }), grid(list, now, (tick) => openTick(id, tick.at)),
      !isNeeded && (last === null || to < last) && pill('Later', () => { ahead += 14; sheet.draw(); }, { quiet: true }), quiet('Tap a box to tick it, to move it, or to take back what was logged.'));
  }

  const line = (words, key, person) => h('p', { class: 'muted small by', key }, badges(marks(app.log), [person]), words);
  const logged = (doses) => [...doses.slice(0, MOST_LOGGED).map((it) => line(`${dayAndTime(it.at)}: ${it.taken ? 'taken' : 'skipped'}${book().name(it.by) ? `, logged by ${book().name(it.by)}` : ''}`, it.id, it.by)), doses.length > MOST_LOGGED && quiet(`and ${doses.length - MOST_LOGGED} before that`)];
  const remove = ({ name }) => ask(`Delete ${name}?`, 'It goes from every phone, with everything that was logged for it. It can’t be looked up any more then. If it is only over, archive it instead.', 'Delete', async () => { if (await change(book().delete(id), `Deleted: ${name}`)) sheet.close(); }, { danger: true });
  const edit = () => openMedicineEditor({ before: book().byId(id) });

  const sheet = openSheet('A medicine', () => {
    const now = Date.now();
    const medicine = app.log.privately.within === 'OUT' ? null : book().byId(id);
    if (!medicine) return [top('Medicines', { onBack: () => sheet.close() }), h('div', { class: 'body' }, h('p', null, 'It isn’t on the list any more.'))];
    const { medicines, doses } = book().read;
    const { name } = medicine;
    const may = book().mayChange;
    const it = standing(medicine, doses, now);
    const isUnchecked = it.stage === 'unchecked';
    const isNeeded = medicine.plan.how === 'needed';
    const missed = missedWords(it.missed, now);
    const mine = dosesOf(doses, medicine).toReversed();
    const wrong = noMatch(medicine);
    const isAway = awayWords(medicine, now);
    return [
      top(name, { onBack: () => sheet.close(), look: book().looks.get(id), onLook: may ? () => chooseLook(book().byId(id)) : null }),
      h('div', { class: 'body medicines' },
        medicine.strength && !it.due && h('p', { key: 'strength' }, medicine.strength),
        isUnchecked && h('section', { class: 'card', key: 'check' }, h('h2', { class: 'title' }, 'Check it against the box'), h('p', null, IS_THE_BOX), typedList(medicine, medicines, now),
          may ? h('div', { class: 'row either' }, pill('Change it', edit), pill('It matches the box', () => change(book().check(medicine), `Checked: ${name}`), { main: true })) : quiet('Someone who can change everything has to do that.')),
        toStart(book().all(now)).filter((one) => one.medicine.id === id).map((one) => startCard(one, now)),
        it.due ? dueCard(it, now, { onPage: true }) : lingering.get(id) ? dueCard(lingering.get(id), now, { onPage: true, isTaken: true }) : !isUnchecked && h('div', { class: 'stack', key: 'how-much' }, howMuch({ ...medicine, strength: '' })),
        !isUnchecked && h('div', { class: 'medicine-lines', key: 'lines' }, h('p', null, planWords(medicine.plan)), quiet(under(it, now), 'under'), quiet(leftWords(it), 'left'), neededWords(it, now).map((words) => h('p', { key: words }, words)), isNeeded && line(lastTaken(it, now, book().name), 'last', it.last?.by)),
        isNeeded && it.stage === 'on' && h('div', { class: 'stack', key: 'now' }, lookingLine(id), picking !== null ? whenTaken(picking, now, pick, (time) => { pick(null); take(medicine, null, time); })
          : [pill('Taken now', () => take(medicine, null), { main: true, disabled: isLooking() }), pill('Taken at another time', () => pick(now), { quiet: true })]),
        wrong && notice(nice(noMatchWords(wrong, medicine)), 'no-match'),
        it.twice && notice(nice(twiceWords(it.twice, now, book().name)), 'twice'),
        missed && h('section', { class: 'card', key: 'missed' }, h('p', null, missed), quiet(MISSED_DOSE)),
        tooNear(medicines, doses, now).filter(({ one, other }) => one.id === id || other.id === id).slice(0, 3).map((one) => notice(tooNearWords(one, now))),
        isAway && notice(nice(isAway), 'away'),
        days(medicine, doses, now),
        !isUnchecked && fold('What was typed', medicine.checkedAt > 1 && `Checked against the box ${atWhen(medicine.checkedAt, now)}`, () => typedList(medicine, medicines, now)),
        mine.length > 0 && fold(`What was logged (${mine.length})`, null, () => logged(mine), { key: 'logged' }),
        may && h('div', { class: 'stack', key: 'change' }, it.isArchived ? pill('Take it out of the archive', () => change(book().archive(id, false), `Back on the list: ${name}`)) : !isUnchecked && pill('Change it', edit),
          it.stage === 'stopped' ? pill('Go on with it', () => change(book().resume(id), `${name} goes on`)) : it.stage !== 'over' && [pill('Stop it', () => change(book().stop(id), `Stopped: ${name}`)), quiet(`No more reminders, and what was logged stays. The NHS says: ${DONT_STOP}`)],
          !it.isArchived && [pill('Archive it', async () => { if (await change(book().archive(id, true), `In the archive: ${name}`)) sheet.close(); }, { icon: 'archive' }),
            quiet(it.stage === 'over' || it.stage === 'stopped' ? 'Out of the way, with all that was logged. It can be taken out again.' : 'It is stopped, with no more reminders, and out of the way with all that was logged. It can be taken out again.')],
          pill('Delete it with all that was logged', () => remove(medicine), { quiet: true }))),
    ];
  }, { whole: true, tells: true });
  app.log.privately.look();
}
