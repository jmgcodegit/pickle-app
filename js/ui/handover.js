/** Handing over: what's new since this phone last had the app open, and the card for whoever takes the next turn. The rules and words are in js/handover.js. */
import { h } from './dom.js';
import { icon } from './pictures.js';
import { sign } from './charts.js';
import { choices, pill } from './bits.js';
import { app, openSheet, refresh, tell } from './shell.js';
import { gapMinutes } from './gap.js';
import { tracksPumping, tracksSleep } from './prefs.js';
import { medicinesTitle, standings } from './medicines.js';
import { medicinesToHandOver } from '../medicinewords.js';
import { HAND_TO, ONLY_LOGGED, QUESTIONS_TO_ASK, awaySince, closed, handover, handoverText, opened, putAway, sinceFor, sinceLine, visitsFrom, visitsText } from '../handover.js';
import { MINUTE } from '../domain.js';
import { listed } from '../people.js';
import { tasksToHandOver, whoHandsOver } from '../tasks.js';
import { board } from './taskwork.js';
import { badges, endingWith, marks } from './marks.js';

const OPEN = 'pickle-open';
/** When the app was open here: three moments. Nothing else is remembered, and it never leaves the phone. */
let visits = null;
let written = 0;

function keep(next, now, always = false) {
  const changed = next.since !== visits?.since || next.shown !== visits?.shown;
  visits = next;
  if (!always && !changed && Math.abs(now - written) < MINUTE) return;
  written = now;
  try { localStorage.setItem(OPEN, visitsText(next)); } catch { /* It can't tell next time, then. */ }
}
function known() {
  if (!visits) try { visits = visitsFrom(localStorage.getItem(OPEN)); } catch { visits = visitsFrom(null); }
  return visits;
}
/** Safari may stop a page without a word, so it is noted all the while it can be seen, not only at the end. */
function look(now) {
  if (!document.hidden) keep(closed(opened(known(), now), now), now);
}
document.addEventListener('visibilitychange', () => { const now = Date.now(); if (document.hidden) { if (visits) keep(closed(visits, now), now, true); } else look(now); });

const done = () => { keep(putAway(known()), Date.now()); refresh(); };

export function sinceCard(log, now) {
  look(now);
  const since = awaySince(known(), now);
  const text = since !== null && sinceLine(log.entries, since, now, { sleep: tracksSleep() });
  return text ? h('section', { class: 'aside', key: 'since-last', 'aria-label': 'Since you were last here' },
    h('button', { class: 'words', onclick: () => openHandover(since) }, icon('clipboard-list', 'accent'), h('span', null, text), icon('chevron-right', 'muted', 'small')),
    h('button', { class: 'round', 'aria-label': 'Put this away', onclick: done }, icon('x', 'muted', 'small'))) : null;
}

const PICTURES = { 'Feeding now': ['baby', 'feed'], 'Asleep now': ['moon', 'sleep'], 'Last feed': ['baby', 'feed'], 'Next side': ['arrow-left-right', 'feed'], 'Next feed': ['clock', 'feed'], 'Last wet nappy': ['droplet', 'wet'], 'Last poo': ['dirty', 'dirty'], 'To do': ['circle-check', 'accent'], 'Last pump': ['pump', 'pump'], 'Next pump': ['clock', 'pump'] };
const NOTE = ['notebook-pen', 'note'];

const TO = 'pickle-hand-to';
/** Who takes over when it is asked for by hand: as this phone had it last, or a parent and the last two feeds. */
let to = null;
function handTo() {
  if (to === null) try { to = HAND_TO.find((it) => it.id === localStorage.getItem(TO))?.id ?? 'TWO_FEEDS'; } catch { to = 'TWO_FEEDS'; }
  return to;
}
function setHandTo(id) {
  to = id;
  try { localStorage.setItem(TO, id); } catch { /* Until the app is closed, then. */ }
}

/** Parents take turns by the feed, midwives by the shift. [parent] is what was chosen for one last. */
const takingOver = (parent, choose) => h('div', { class: 'stack', key: 'to' },
  choices('Who takes over', [[false, 'Parent'], [true, 'Midwife, 12 hours']], handTo() === 'MIDWIFE', (isMidwife) => choose(isMidwife ? 'MIDWIFE' : parent)),
  handTo() !== 'MIDWIFE' && choices('How far back', [['ONE_FEED', 'Last feed'], ['TWO_FEEDS', 'Last 2 feeds']], handTo(), choose));

/** The card for whoever takes over. [since] is when this phone was last here, if that was why it opened; else as far back as whoever takes over needs, which can be chosen. */
export function openHandover(since = null) {
  let parent = handTo() === 'MIDWIFE' ? 'TWO_FEEDS' : handTo();
  const facts = (now = Date.now()) => handover(app.log.entries, { now, since: since ?? sinceFor(handTo(), app.log.entries, now), baby: app.log.baby, sleep: tracksSleep(), gapMinutes: gapMinutes(), pumping: tracksPumping(), tasks: tasks(now) });
  const tasks = (now) => { const all = board(); return tasksToHandOver(all.list(now), (ids) => listed([...new Set(ids.map((it) => all.names.get(it)).filter(Boolean))]), now); };
  async function share() {
    const text = handoverText(facts());
    if (navigator.share) return void navigator.share({ text }).catch((error) => error.name === 'AbortError' || tell('Sharing didn’t open. Please try again.', { trouble: true }));
    try { await navigator.clipboard.writeText(text); tell('Copied'); } catch { tell('That couldn’t be copied.', { trouble: true }); }
  }
  const row = ({ label, value }, picture) => h('div', null, sign(...picture), h('div', null, h('dt', null, label), h('dd', null, h('b', null, value.split(' · ')[0]), ...value.split(' · ').slice(1).map((it, i) => ` ${i ? '· ' : ''}${it}`))));
  /** A line for each task, with whose it is. */
  const toDo = ({ label, value }, picture) => { const [ids, who] = [whoHandsOver(board().list(Date.now()), Date.now()), marks(app.log)]; return h('div', null, sign(...picture), h('div', null, h('dt', null, label), h('dd', null, value.split('\n').map((it, i) => h('b', { class: 'line' }, endingWith(it, badges(who, ids[i]))))))); };
  const sheet = openSheet('Handing over', () => {
    const card = facts();
    return [
      h('div', { class: 'body' },
        h('div', null, h('h1', { class: 'large-title' }, 'Handing over'), h('p', { class: 'muted' }, `${card.title} · ${card.written}`)),
        since === null && takingOver(parent, (id) => { if (id !== 'MIDWIFE') parent = id; setHandTo(id); sheet.draw(); }),
        h('p', { class: 'strong' }, card.since),
        h('dl', { class: 'told' }, card.rows.map((it) => (it.label === 'To do' ? toDo : row)(it, PICTURES[it.label])),
          card.questions.length > 0 && h('div', { key: 'questions' }, icon('circle-question-mark', 'accent'), h('div', null, h('dt', null, QUESTIONS_TO_ASK), h('dd', null, h('ul', { class: 'asked' }, card.questions.map((it) => h('li', null, it))))))),
        card.feeds && h('div', { class: 'stack' }, h('h2', { class: 'title' }, card.feeds.heading), h('p', null, card.feeds.total),
          h('dl', { class: 'told lines' }, card.feeds.list.map((it) => h('div', null, h('dt', null, it.label), h('dd', null, it.value)))), card.feeds.earlier && h('p', { class: 'muted small' }, card.feeds.earlier)),
        card.notes.length > 0 && h('div', { class: 'stack' }, h('h2', { class: 'title' }, 'Notes'), h('dl', { class: 'told notes' }, card.notes.map((it) => h('div', null, icon(...NOTE), h('div', null, h('dt', null, it.label), h('dd', null, it.value)))))),
        // For a parent only, and never in the text that is sent.
        (since !== null || handTo() !== 'MIDWIFE') && (() => { const lines = medicinesToHandOver(standings(), Date.now()); return lines.length > 0 && h('div', { class: 'stack', key: 'medicines' }, h('h2', { class: 'title' }, medicinesTitle()), lines.map((it) => h('p', { key: it }, it)), h('p', { class: 'muted small' }, 'Not in the text that is shared.')); })(),
        h('p', { class: 'muted small' }, ONLY_LOGGED)),
      h('div', { class: 'foot' }, h('div', { class: 'row' }, pill('Close', () => sheet.close(), { icon: 'x' }), pill(navigator.share ? 'Share as text' : 'Copy as text', share, { icon: navigator.share ? 'share-2' : 'copy', main: true, wide: true }))),
    ];
  }, { whole: true });
}
