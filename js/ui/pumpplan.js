/** The page with the pumping plan: when the next ones are, how that is set, the reminder on this phone, and behind "More" what NHS pages say. As in the Android app (ui/pump/PumpPlanDialog.kt). */
import { h } from './dom.js';
import { icon } from './pictures.js';
import { choices, foldRow, pill } from './bits.js';
import { app, carryOut, openSheet } from './shell.js';
import { clockFields } from './clock.js';
import { mayChange, mayManage } from './may.js';
import { nextInWords } from './pump.js';
import { isRemindingToPump, pumpReminder } from './remind.js';
import { sourcesRow } from './sources.js';
import { MINUTE, capital, changeEntry, clock, dateOf, duration, entry, momentOf, saveEntry } from '../domain.js';
import { asNote } from '../marked.js';
import { isPlanned, planLine, planOf, sortedTimes, timeOfDay } from '../pump.js';
import { PUMP_ABOUT, PUMP_ASK, PUMP_CALL, PUMP_HELPLINE, pumpAdvice, pumpSources } from '../pumpadvice.js';
import { nextPumps, pumpPlanIn, pumpPlanNote } from '../pumping.js';

const GAPS = [120, 150, 180, 240];
const USUAL_NIGHT = { from: 23 * 60, to: 5 * 60, once: true };
const USUAL_TIMES = [6, 9, 12, 15, 18, 21].map((hour) => hour * 60);
const EVERYONE = 'Everyone who shares the log can see each pump, how much it was, and this plan.';

const planNow = () => { const note = pumpPlanNote(app.log.entries); return note ? pumpPlanIn(note) : planOf(); };
/** What the plan is, for its row in the settings. */
export const planInBrief = () => { const plan = planNow(); return isPlanned(plan) ? capital(planLine(plan)) : 'No plan yet'; };

/** One note holds the plan, for every phone that shares the log. It is rewritten rather than followed by another. */
function keep(plan) {
  const { entries, me } = app.log;
  const now = Date.now();
  const old = pumpPlanNote(entries);
  const note = asNote(plan);
  if (old?.note === note) return;
  carryOut(old && mayChange(old) ? changeEntry(entries, old.id, (row) => ({ ...row, note, start: Math.max(now, row.start + 1) }), now)
    : saveEntry(entries, entry({ kind: 'NOTE', start: Math.max(now, (old?.start ?? 0) + 1), note }), now, { me: me?.id ?? null }), { quietly: true });
}

/** A time of day has no date. For the fields it is one of today's. */
const today = (minutes) => momentOf(dateOf(Date.now()), `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`);
const minuteOf = (time) => { const [hour, minute] = time.split(':').map(Number); return hour * 60 + minute; };
const unbroken = (words) => words.replaceAll(' ', '\u00A0');

export function openPumpPlan() {
  // What was set stays there to come back to, while this is open.
  let gap = planOf({ every: 180 });
  let times = planOf({ times: USUAL_TIMES });
  /** 'from', 'to' or 'add': whose time is being typed. */
  let typing = null;
  let adding = 9 * 60;
  let more = false;
  const sources = sourcesRow(pumpSources.map(({ title, url }) => [title, url]));
  const type = (which) => { typing = typing === which ? null : which; sheet.draw(); };

  /** The coming 24 hours as a list to read at a glance, or to go to sleep by. */
  function coming(next, now) {
    const [words, feed] = nextInWords(next, now);
    const days = new Map();
    for (const at of next.later) days.set(dateOf(at), [...(days.get(dateOf(at)) ?? []), at]);
    return h('div', { class: 'stack', key: 'coming' }, h('div', null, h('p', { class: 'title is-pump' }, words), feed && h('p', { class: 'muted' }, feed)),
      days.size > 0 && h('section', { class: 'card later' }, h('h2', { class: 'muted small' }, next.due > now ? 'Then, in the next 24 hours' : 'If that’s now, then'),
        h('dl', null, [...days].map(([day, list]) => h('div', { key: day }, h('dt', { class: 'muted small' }, day === dateOf(now) ? 'Today' : 'Tomorrow'), h('dd', null, list.map((at, i) => [i > 0 && ', ', h('span', { class: 'keep' }, clock(at))])))))));
  }

  const timeButton = (which, words, minutes) => pill(`${words} ${unbroken(timeOfDay(minutes))}`, () => type(which), { icon: 'clock' });

  function every(plan) {
    const { night } = plan;
    const other = { from: 'to', to: 'from' };
    return [h('p', null, 'From the start of one to the start of the next'),
      choices('How often', sortedTimes([...GAPS, plan.every]).map((it) => [it, duration(it * MINUTE)]), plan.every, (it) => keep({ ...plan, every: it }), { wrap: true }),
      h('p', null, 'At night'),
      choices('At night', [[null, 'As by day'], [true, 'Once'], [false, 'Not at all']], night?.once ?? null, (once) => { typing = null; keep({ ...plan, night: once === null ? null : { ...(night ?? USUAL_NIGHT), once } }); }, { wrap: true }),
      night && h('div', { class: 'row either', key: 'night' }, timeButton('from', 'From', night.from), timeButton('to', 'To', night.to)),
      night && ['from', 'to'].includes(typing) && clockFields(today(night[typing]), typing === 'from' ? 'From' : 'To', (time) => { const at = minuteOf(time); if (at !== night[other[typing]]) keep({ ...plan, night: { ...night, [typing]: at } }); })];
  }

  function atTimes(plan) {
    const alone = plan.times.length === 1;
    return [h('p', null, alone ? 'Once a day' : 'Tap a time to take it away'),
      h('div', { class: 'wrap', key: 'times' }, plan.times.map((it) => h('button', { class: 'choice of-day', key: it, disabled: alone, 'aria-label': alone ? timeOfDay(it) : `${timeOfDay(it)}, take away`, onclick: () => keep({ ...plan, times: plan.times.filter((one) => one !== it) }) },
        unbroken(timeOfDay(it)), !alone && icon('x', 'muted', 'small')))),
      typing !== 'add' ? pill('Add a time', () => type('add'), { icon: 'plus' })
        : h('div', { class: 'stack', key: 'add' }, clockFields(today(adding), 'Pump at', (time) => { adding = minuteOf(time); sheet.draw(); }),
          h('div', { class: 'row' }, pill('Cancel', () => type('add'), { quiet: true }), pill(`Add ${unbroken(timeOfDay(adding))}`, () => { typing = null; keep({ ...plan, times: sortedTimes([...plan.times, adding]) }); sheet.draw(); }, { wide: true })))];
  }

  function planning(plan) {
    const how = plan.every !== null ? 'every' : plan.times.length ? 'times' : 'none';
    if (how === 'every') gap = plan; else if (how === 'times') times = plan;
    return h('section', { class: 'stack planning', key: 'planning', 'aria-label': 'When to pump' },
      choices('When to pump', [['none', 'No plan'], ['every', 'Every so often'], ['times', 'At set times']], how, (it) => { typing = null; keep({ none: planOf(), every: gap, times }[it]); }, { wrap: true }),
      how === 'every' ? every(plan) : how === 'times' && atTimes(plan));
  }

  /** Only for whoever asks: what NHS pages say, whom to ring, and where it is from. It has a number to call, which has to be legible in Ember too. */
  const advice = () => h('section', { class: more ? 'fold legible' : 'fold', key: 'more' }, foldRow(more, () => { more = !more; sheet.draw(); }, h('span', null, 'More about pumping')),
    more && h('div', null, h('p', { class: 'muted small' }, PUMP_ABOUT),
      pumpAdvice.map(({ said, by }) => h('figure', { class: 'quoted', key: said }, h('blockquote', null, `“${said}”`), h('figcaption', { class: 'muted small' }, by))),
      h('p', null, PUMP_ASK), h('a', { class: 'pill', href: `tel:${PUMP_HELPLINE.replaceAll(' ', '')}` }, icon('phone'), `Ring ${PUMP_HELPLINE}`), h('p', null, PUMP_CALL), sources()));

  const sheet = openSheet('Pumping plan', () => {
    const now = Date.now();
    const plan = planNow();
    const next = nextPumps(app.log.entries, now);
    return [
      h('div', { class: 'body pump-plan' }, h('h1', { class: 'large-title' }, 'Pumping plan'), next && coming(next, now), mayManage() ? planning(plan) : !next && h('p', { class: 'muted' }, 'There is no plan yet.'),
        (isPlanned(plan) || isRemindingToPump()) && pumpReminder(), h('p', { class: 'muted small' }, EVERYONE), advice()),
      h('div', { class: 'foot' }, pill('Close', () => sheet.close(), { icon: 'x' })),
    ];
  }, { whole: true });
}
