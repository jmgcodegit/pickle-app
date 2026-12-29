/**
 * The one place on the first screen for something said unasked, in this order: a temperature that needs help, "worth a call", what's new since they last looked, "Pickle 2026 Wrapped", kind words.
 * No button ever moves for any of it. Without room to spare, "worth a call" stands in for a quieter line: "What to expect", or with a timer running the strip of the day.
 */
import { MINUTE } from '../domain.js';
import { callCard, callSeen, callToSay } from './call.js';
import { feverCard, feverToSay } from './fever.js';
import { kindCard } from './comfort.js';
import { pane, refresh } from './shell.js';
import { sinceCard } from './handover.js';
import { chapterCard } from './chapter.js';

/** Where there turned out to be room, and how tall it may be there, for one kind of screen. `less` leaves out all but the fact itself. */
let tried = { about: '', place: 'slot', least: 0, most: 0, less: false };

/** @returns {{ place: 'slot'|'expect'|'ribbon', card: Element }|null} */
export function slot(log, now) {
  const fever = feverToSay(now);
  if (fever) return firmly(feverCard(fever), log, now);
  const call = callToSay(now);
  if (call) return call.noBirthDate ? ifRoom(callCard(call), () => callSeen(call, now)) : firmly(callCard(call), log, now);
  const since = sinceCard(log, now);
  if (since) return ifRoom(since);
  const chapter = chapterCard(now);
  if (chapter) return ifRoom(chapter);
  const card = kindCard(log, now);
  return card && { place: 'slot', card };
}

const page = () => pane('now');
const fits = () => page().scrollHeight <= page().clientHeight;

/** What nothing on the page needs. */
function spare() {
  const [middle, tiles] = ['.now > .middle', '.now > .tiles'].map((it) => document.querySelector(it));
  const box = (it) => it.getBoundingClientRect();
  return fits() ? Math.max(Math.floor(box(tiles).top - box(middle).bottom + box(middle).top - box(middle.previousElementSibling).bottom), 0) : 0;
}

/** It shows whatever the screen. */
function firmly(card, { running: { feed, sleep } }, now) {
  const about = [card.textContent, feed?.id, sleep?.id, page().clientWidth, page().clientHeight, document.documentElement.style.fontSize, Math.floor(now / MINUTE)].join(' ');
  // Tried afresh whenever anything could have changed, and settled before anyone sees it.
  if (about !== tried.about) tried = { about, place: 'slot', least: 0, most: 0, less: false };
  const { place, least, most, less } = tried;
  if (less) card.classList.add('less');
  if (least) Object.assign(card.style, { minHeight: `${least}px`, maxHeight: `${most}px` });
  queueMicrotask(() => {
    const there = document.querySelector('.now .call');
    if (tried.about !== about || !there) return;
    if (tried.place === 'slot' && !fits()) {
      const [name, line] = [['expect', '.now > .link'], ['ribbon', '.now .ribbon']].map(([name, of]) => [name, document.querySelector(of)]).find((it) => it[1]) ?? [];
      if (!line) return;
      const tall = line.getBoundingClientRect().height;
      there.hidden = true;
      Object.assign(tried, { place: name, least: tall, most: tall + spare() });
      refresh();
    } else if (tried.most && !tried.less && there.querySelector('.words > span').offsetHeight > there.clientHeight) {
      tried.less = true;
      refresh();
    }
  });
  return { place, card };
}

/** It goes as soon as the page would have to scroll. */
let roomy = false;
/** Without its second line, where that is all there is room for. */
let brief = false;
function ifRoom(card, onSeen = () => {}) {
  card.hidden = !roomy;
  card.classList.toggle('brief', brief);
  queueMicrotask(() => {
    const there = document.querySelector('.now .aside');
    if (!there) return;
    there.hidden = false;
    there.classList.remove('brief');
    roomy = fits();
    brief = !roomy && Boolean(there.querySelector('.more'));
    if (brief) { there.classList.add('brief'); roomy = fits(); }
    there.hidden = !roomy;
    if (roomy) onSeen();
  });
  return { place: 'slot', card };
}
