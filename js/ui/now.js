/** The first screen: what is going on, and everything that can be logged with one thumb. */
import { h } from './dom.js';
import { elephant, icon } from './pictures.js';
import { bigDuration, choices, pill } from './bits.js';
import { app, alter, go, isShown, pane, perform, refresh } from './shell.js';
import { markBadge, marks } from './marks.js';
import { ribbon } from './ribbon.js';
import { openBottle, openNote } from './quick.js';
import { gapMinutes } from './gap.js';
import { openGuide } from './guide.js';
import { slot } from './slot.js';
import { pumpTimer, seen, tracksPumping, tracksSleep } from './prefs.js';
import { nextPumpLine, openPump, pumpCard } from './pump.js';
import { medicinesLine } from './medicines.js';
import { sharingSign } from './sharing.js';
import { tasksLine } from './tasks.js';
import {
  ASK_FEED_AFTER, ASK_SLEEP_AFTER, DAY, HOUR, MINUTE, SIDES, age, babyName, clock, dateOf, dayName, describeFeed, duration, elapsed, feedingTime, guideFor, guideQuestion,
  isPaused, label, lastSide, lastWhole, nextFeed, sinceLastFeed, stopwatch, suggestedSide, withEnd,
} from '../domain.js';
import { onThis } from './device.js';
import { SITTINGS_LOOK_BACK, wholeInWords } from '../sittings.js';

/** When "Still going" was tapped, by entry: ask again only after as long again. */
const askAgain = new Map();

export const now = { class: 'home', name: 'Now', view };

function view() {
  const { log } = app;
  const present = Date.now();
  const { feed, sleep } = log.running;
  const pumping = pumpTimer();
  const last = lastWhole(log.entries, present);
  // Something just logged as "45 minutes ago" shouldn't read 44 until the next minute.
  const recent = seen(log.entries).filter((it) => it.start < present + HOUR && (it.end ?? present) > present - DAY && (it.start > present - DAY || it.kind === 'SLEEP' || it.kind === 'BREAST'));
  const who = marks(log);
  // On phones that are in the private space: what is due, or comes next. Then the next pump. The tasks are the quietest, under the ribbon.
  const medicine = medicinesLine(present);
  const lines = [medicine, tracksPumping() && !pumping && nextPumpLine(present)].filter(Boolean);
  const next = lines.length > 0 && h('div', { class: 'next-lines', key: 'next-lines' }, lines);
  const tasks = tasksLine(present);
  const nextIsBelow = (next || tasks) && buttonsStay([next, tasks].filter(Boolean), feed, sleep);
  // Below the buttons nobody would see that something is due: then it takes the place of a quieter line.
  const dueAbove = nextIsBelow && medicine?.classList.contains('due-now') && medicinesLine(present);
  if (dueAbove) medicine.remove();
  const said = slot(log, present);
  const instead = (place, usual) => (said?.place === place ? said.card : usual);
  return h('div', { class: feed ? 'now feeding' : 'now' },
    header(log, present), log.trouble && h('p', { class: 'problem', role: 'alert' }, onThis(log.trouble)), sharingSign(), instead('expect', dueAbove || (!feed && !sleep && expect(log, present))), instead('slot', null),
    h('div', { class: 'middle' },
      feed && feedCard(feed, present, who, Boolean(sleep)),
      sleep && (feed && elapsed(sleep, present) < ASK_SLEEP_AFTER ? sleepRow(sleep, present, who) : sleepCard(sleep, present, who, Boolean(feed))),
      pumpCard(present),
      !feed && (!last ? !sleep && !pumping && welcome(log) : sleep || pumping ? lastFeedLine(last, present, who, log) : sinceLast(last, present, who, log)),
      !nextIsBelow && next,
      instead('ribbon', recent.length > 0 && !isShown('timeline') && ribbon(seen(log.entries).filter((it) => it.start > present - DAY - SITTINGS_LOOK_BACK), present - DAY, present, present, () => go('timeline'))),
      !nextIsBelow && tasks),
    tiles(log, present, feed, sleep), nextIsBelow && h('div', { class: 'below', key: 'below' }, next && next.hasChildNodes() && next, tasks));
}

/** Whether when to pump next, and the tasks, have to go under the buttons, because above them they would push them down: with large letters, or on a small phone. Settled before anyone sees it. */
let moved = { about: '', isBelow: false };
function buttonsStay(lines, feed, sleep) {
  const page = pane('now');
  const about = [...lines.map((it) => it.textContent), feed?.id, sleep?.id, page.clientWidth, page.clientHeight, document.documentElement.style.fontSize].join(' ');
  if (moved.about !== about) moved = { about, isBelow: false };
  if (!moved.isBelow) queueMicrotask(() => {
    if (moved.about !== about || moved.isBelow || !document.querySelector('.now .next-pump')) return;
    // Kind words, and what's new, only have the room that nothing else needs.
    const others = [...page.querySelectorAll('.now > :is(.kind, .aside:not(.call)):not([hidden])')];
    for (const it of others) it.hidden = true;
    moved.isBelow = page.scrollHeight > page.clientHeight;
    for (const it of others) it.hidden = false;
    if (moved.isBelow) refresh();
  });
  return moved.isBelow;
}

const header = (log, present) => h('header', null,
  h('h1', null, babyName(log.baby)), h('span', { class: 'muted keep' }, age(log.baby, dateOf(present))), h('span', { class: 'date muted small' }, dayName(dateOf(present))),
  h('button', { class: 'say', 'aria-label': 'Say or type what happened', onclick: () => app.say() }, icon('mic', 'muted')));

/** The way into the guide: a quiet line, kept well away from the buttons that log things. */
function expect(log, present) {
  const guide = guideFor(log.baby, dateOf(present));
  if (!guide && log.baby.born) return null;
  return h('button', { class: 'link', onclick: () => openGuide() }, guide ? guideQuestion(guide) : 'What to expect at each age', icon('chevron-right', 'muted', 'small'));
}

const startedBy = (who, entry) => { const mark = who.other(entry); return mark ? `, started by ${mark.name}` : ''; };

const described = (feed) => (feed.isInParts ? wholeInWords(feed, feed.end ?? feed.start) : describeFeed(feed.first));
/** Whoever fed her, or both. */
const whoFed = (feed, who) => { const all = [...new Set(feed.parts.map(who.of).filter(Boolean))]; return all.length > 0 && [' ', h('span', { class: 'keep' }, all.map((it) => markBadge(it)))]; };

function sinceLast(feed, present, who, log) {
  const next = suggestedSide(log.entries, present);
  return h('section', { class: 'since', key: 'since' },
    h('p', { class: 'muted' }, !feed.isInParts && feed.first.kind === 'BOTTLE' ? 'Since last feed' : 'Since last feed started'),
    h('p', { class: 'big' }, bigDuration(duration(present - sinceLastFeed(feed)))),
    h('div', { class: 'last' },
      h('div', null, h('p', null, described(feed), whoFed(feed, who)), next && h('p', { class: 'next' }, `Try ${label(next).toLowerCase()} next`)),
      elephant('awake')), due(log, present));
}

/** Few have reminders on this phone, so at least it is there to be seen. */
const due = (log, present) => { const next = nextFeed(log.entries, present, { gapMinutes: gapMinutes() }); return next && h('p', { class: next.isDue ? 'due strong' : 'due muted' }, next.text); };

/** The same facts in brief, for when a sleep card has the stage. */
function lastFeedLine(feed, present, who, log) {
  const next = suggestedSide(log.entries, present);
  return h('section', { key: 'brief' }, h('p', { class: 'strong' }, `${duration(present - sinceLastFeed(feed))} since last feed`),
    h('p', { class: 'muted small' }, [described(feed), next && `try ${label(next).toLowerCase()} next`].filter(Boolean).join(', '), whoFed(feed, who)), due(log, present));
}

const welcome = (log) => h('section', { class: 'welcome', key: 'welcome' }, elephant('awake', 'large'), h('h2', { class: 'title' }, `Hello, ${babyName(log.baby)}`),
  h('p', { class: 'muted' }, 'Tap a side when the first feed starts, or tap the microphone and say what happened.'));

function feedCard(feed, present, who, compact) {
  const paused = isPaused(feed);
  const side = label(lastSide(feed)).toLowerCase();
  const sides = SIDES.filter((it) => feed.segments.some((s) => s.side === it)).map((it) => `${label(it)} ${duration(feedingTime(feed, present, it))}`).join(', ');
  return timerCard({
    title: paused ? `Paused on the ${side}` : `Feeding on the ${side}`, tint: 'feed', time: feedingTime(feed, present), compact, pose: paused ? 'awake' : 'feeding',
    detail: [sides, `Since ${clock(feed.start)}${startedBy(who, feed)}`],
    // A paused feed isn't a mystery: Stop ends it where the pause began.
    controls: (!paused && forgotten(feed, present, ASK_FEED_AFTER, 'Still feeding?', [[20, '20 min'], [30, '30 min'], [40, '40 min']])) || h('div', { class: 'controls' },
      paused ? control('Resume', 'play', { type: 'resumeFeed' }) : control('Pause', 'pause', { type: 'pauseFeed' }),
      control('Switch', 'arrow-left-right', { type: 'switchSide' }), control('Stop', 'square', { type: 'stopFeed' }, true)),
  });
}

const control = (words, picture, what, main = false) => h('button', { class: main ? 'tile main' : 'tile', 'aria-label': `${words} ${words === 'Switch' ? 'sides' : 'feeding'}`, onclick: () => perform(what) }, icon(picture), words);

const awake = () => h('button', { class: 'pill sleeping', onclick: () => perform({ type: 'stopSleep' }) }, icon('sun'), 'Awake');

const sleepCard = (sleep, present, who, compact) => timerCard({
  title: 'Asleep', tint: 'sleep', time: elapsed(sleep, present), pose: 'asleep', compact, detail: [`Since ${clock(sleep.start)}${startedBy(who, sleep)}`],
  controls: forgotten(sleep, present, ASK_SLEEP_AFTER, 'Still asleep?', [[60, '1 hour'], [120, '2 hours'], [180, '3 hours']]) || awake(),
});

/** Asleep while also feeding: one line is enough, unless it has clearly been forgotten. */
const sleepRow = (sleep, present, who) => h('section', { class: 'timer slim', key: 'sleep-row' }, elephant('asleep', 'tiny'),
  h('div', null, h('p', { class: 'strong' }, `Asleep ${stopwatch(elapsed(sleep, present))}`), h('p', { class: 'muted small' }, `Since ${clock(sleep.start)}${startedBy(who, sleep)}`)), awake());

const timerCard = ({ title, tint, time, detail, pose, compact, controls }) => h('section', { class: compact ? 'timer compact' : 'timer', key: tint, 'aria-label': title },
  h('div', { class: 'top' }, h('div', null, h('h2', { class: `strong is-${tint}` }, title), h('p', { class: 'time', role: 'timer' }, stopwatch(time)), detail.map((it) => h('p', { class: 'muted small' }, it))),
    elephant(pose, compact ? 'small' : 'medium')), controls);

/** Past [after], a gentle question with likely answers. "Still going" puts it away for as long again. */
function forgotten(entry, present, after, question, lengths) {
  if (present - entry.start < after || present < (askAgain.get(entry.id) ?? 0)) return null;
  return h('div', { class: 'stack' }, h('p', null, `${question} If not, it ended after`),
    choices('It ended after', lengths, null, (minutes) => alter(entry.id, (row, at) => withEnd(row, row.start + minutes * MINUTE, at))),
    h('div', { class: 'row' }, pill('Pick a time', () => app.edit(entry)), pill('Still going', () => { askAgain.set(entry.id, Date.now() + after); refresh(); })));
}

function tiles(log, present, feed, sleep) {
  const next = suggestedSide(log.entries, present);
  const tile = (words, pictures, onclick, said, more = '') => h('button', { class: words === 'Note' && (sleep || tracksSleep()) ? 'tile note' : `tile ${more}`.trim(), onclick, 'aria-label': said }, h('span', { class: 'icons' }, pictures.map(([name, tint]) => icon(name, tint))), words);
  const nappy = (words, wet, dirty) => tile(words, [wet && ['droplet', 'wet'], dirty && ['dirty', 'dirty']].filter(Boolean), () => perform({ type: 'logNappy', wet, dirty }), `${words} nappy`);
  /** Only once it is asked for. Then the ones beside it are narrower, and nothing else moves. */
  const pump = tracksPumping() && tile('Pump', [['pump', 'pump']], openPump);
  return h('div', { class: 'tiles' },
    h('div', { class: 'seamed' }, SIDES.map((side) => sideTile(side, feed, next))),
    !sleep && !tracksSleep() ? [
      h('div', { class: 'row', key: 'others' }, tile('Bottle', [['milk', 'bottle']], openBottle, null, pump ? '' : 'wide'), pump, tile('Note', [['notebook-pen', 'note']], openNote)),
      h('div', { class: 'seamed nappies large', key: 'nappies' }, nappy('Wet', true, false), nappy('Dirty', false, true), nappy('Mixed', true, true))]
    : [h('div', { class: 'row', key: 'first' },
      sleep ? tile('Awake', [['sun', 'sleep']], () => perform({ type: 'stopSleep' })) : tile('Sleep', [['moon', 'sleep']], () => perform({ type: 'startSleep' })),
      tile('Bottle', [['milk', 'bottle']], openBottle), pump),
    h('div', { class: 'row', key: 'second' }, h('div', { class: 'seamed nappies' }, nappy('Wet', true, false), nappy('Dirty', false, true), nappy('Mixed', true, true)), tile('Note', [['notebook-pen', 'note']], openNote))]);
}

/** Starts there, goes on there, or switches to it. */
export function sideTapped(side) {
  const { feed } = app.log.running;
  return perform(!feed ? { type: 'startFeed', side } : isPaused(feed) ? { type: 'resumeFeed', side } : { type: 'switchSide', to: side });
}

function sideTile(side, feed, next) {
  const here = feed && !isPaused(feed) && lastSide(feed) === side;
  const hint = here ? 'feeding' : feed && isPaused(feed) ? 'resume' : feed ? 'switch' : side === next ? 'next' : null;
  // While feeding, the solid colour belongs to Stop.
  return h('button', { class: !feed && side === next ? 'tile side next-side' : 'tile side', onclick: () => sideTapped(side), 'aria-label': [`Feed ${label(side).toLowerCase()}`, hint].filter(Boolean).join(', ') },
    h('span', null, 'Feed'), h('b', null, label(side)), hint && h('span', { class: 'hint' }, hint));
}
