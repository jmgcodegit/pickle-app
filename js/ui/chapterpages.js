/**
 * "Pickle 2026 Wrapped", page by page: moving between them, the quiz before some of them, and the picture that is shared. js/firstchapter.js says what is on them, js/ui/chapterart.js draws,
 * js/ui/chaptermotion.js moves it. Fetched only when it is opened. What was guessed is forgotten when it is closed, and nothing is sent anywhere.
 */
import { h } from './dom.js';
import { icon } from './pictures.js';
import { choices, pill } from './bits.js';
import { face } from './face.js';
import { animals } from '../animals.js';
import { marks } from './marks.js';
import { app, openSheet, tell } from './shell.js';
import { confetti, drawn, hours, moon, paint, pile } from './chapterart.js';
import { cheer, countUp, enter, hop, isStill, partWay, wiggle } from './chaptermotion.js';
import { chapterNow } from './chapter.js';
import { capital } from '../domain.js';
import { NOT_SHARED, OUR_BABY, SHARE_PAGE, SKIP_QUIZ, START_STORY, TO_ANSWER, WHICH_NAME, WRAPPED, guessed as resultOf } from '../firstchapter.js';

const own = (animal) => ({ animal, colour: animals[animal].colour });
const BABY = own('pickle');
/** Held longer than this, a finger only wanted it to wait. */
const HELD = 350;
/** After a guess: long enough to read what was said about it. */
const AFTER_GUESS = 3200;
const LARGE = 20;

/** Slowly enough for a tired reader, and only after everything has moved. */
const timeFor = (page) => 4500 + [page.top, page.big, page.under, page.words, ...page.awards.flatMap((it) => [it.title, it.name])].filter(Boolean).join(' ').split(/\s+/).length * 420;

let sheetOfRules = null;
/** Its stylesheet, once. */
const styled = () => (sheetOfRules ??= new Promise((resolve, reject) => {
  const link = h('link', { rel: 'stylesheet', href: 'css/chapter.css' });
  link.onload = resolve;
  link.onerror = () => { sheetOfRules = null; link.remove(); reject(new Error('css/chapter.css isn’t there')); };
  document.head.append(link);
}));

export const ready = styled;

/** Which it is, as the stylesheet and the drawings call it. */
const idOf = (page) => page.leaf.toLowerCase();
/** These begin with a title. The others have a number, and a line under it. */
const isTitled = (page) => page.leaf === 'AWARDS' || page.leaf === 'POSTER';
/** What is on the picture, in the painter's terms. */
const pictured = (page, result) => ({ ...page, id: idOf(page), big: page.leaf === 'OPENING' ? page.big.replaceAll(' ', '\n') : isTitled(page) ? '' : page.big, under: isTitled(page) ? page.big : page.under, result });

/** Once [ready]. */
export function openChapter(now) {
  const { log } = app;
  const pages = chapterNow(now);
  if (!pages.length) return;
  const who = marks(log);
  const faceOf = (id) => who.byId.get(id)?.face ?? own('mummy-elephant');
  const herd = pages.flatMap((it) => it.awards);
  // Whoever has the most of the feeds among their own things has this prize, so nothing new is said by their face.
  const milk = herd.find((it) => it.title.startsWith('Milk')) ?? herd[0];
  /** Those beside the baby's on a page. */
  const facesOn = ({ leaf }) => (leaf === 'AWARDS' ? herd : leaf === 'POSTER' ? herd.slice(0, 4) : leaf === 'FEEDING' && milk ? [milk] : []).map((it) => faceOf(it.person));

  // Where they are: a page, or the question before it.
  const steps = (skips) => pages.flatMap((page) => [page.quiz && !skips && { page, asks: true }, { page, asks: false }].filter(Boolean));
  let skipsQuiz = false;
  let all = steps(false);
  let at = 0;
  let count = 1;
  const guesses = new Map();
  /** Whoever uses keys, or has the page read to them, goes on when they are ready. */
  let byHand = false;
  let clock = null;
  let downAt = 0;
  let wasDown = false;

  const here = () => all[at];
  const leaf = () => sheet.dialog.querySelector('.leaf');
  const goes = () => !byHand && !isStill() && parseFloat(getComputedStyle(document.documentElement).fontSize) < LARGE;

  function go(step) {
    const next = at + step;
    if (next < 0) return;
    if (next >= all.length) return void sheet.close();
    show(next, step);
  }
  function show(next, step) {
    at = next;
    count = 1;
    const { page, asks } = here();
    const counts = !asks && ['FEEDING', 'NAPPIES', 'SLEEP'].includes(page.leaf) && !isStill();
    if (counts) count = 0;
    sheet.draw();
    enter(leaf(), asks ? 'question' : idOf(page), step);
    const mine = leaf();
    if (counts) countUp((part) => { count = part; mine.querySelector('.big').textContent = partWay(page.big, part); }, () => leaf() !== mine);
    mine.querySelector('h2').focus({ preventScroll: true });
    wait();
  }
  /** Goes on by itself, as the line at the top fills. Never from the first page, the last one or a question. */
  function wait() {
    clock?.cancel();
    clock = null;
    const { page, asks } = here();
    const guessed = asks && guesses.has(page);
    const words = leaf().querySelector('.scrolls');
    if (!goes() || (asks ? !guessed : at === 0 || at === all.length - 1 || words.scrollHeight > words.clientHeight + 4)) return;
    clock = sheet.dialog.querySelector('.progress .here i').animate([{ transform: 'scaleX(0)' }, { transform: 'none' }], { duration: asks ? AFTER_GUESS : timeFor(page), fill: 'backwards' });
    clock.onfinish = () => go(1);
  }
  const stop = () => { byHand = true; clock?.cancel(); clock = null; };
  const hold = () => clock?.pause();
  /** Not while the picture lies on top of it. */
  const goOn = () => { if (clock?.playState === 'paused' && !document.hidden && [...document.querySelectorAll('dialog[open]')].at(-1) === sheet.dialog) clock.play(); };

  function guess(page, choice) {
    if (guesses.has(page)) return void go(1);
    guesses.set(page, choice);
    sheet.draw();
    leaf().querySelector('.reply').scrollIntoView({ block: 'nearest' });
    if (choice === page.quiz.right) cheer(leaf());
    wait();
  }
  function skip() {
    const { page } = here();
    skipsQuiz = true;
    all = steps(true);
    show(all.findIndex((it) => it.page === page), 1);
  }

  /** On the empty parts of a page: its left third goes back, the rest goes on. */
  function tapped(event) {
    if (performance.now() - downAt > HELD && wasDown) return;
    const { left, width } = sheet.dialog.querySelector('.story').getBoundingClientRect();
    const { page, asks } = here();
    const back = event.clientX - left < width / 3;
    if (back) go(-1);
    else if (!asks || guesses.has(page)) go(1);
  }

  const guessed = () => resultOf([...guesses].filter(([page, choice]) => choice === page.quiz.right).length, guesses.size);
  const animal = (it, className) => h('span', { class: `face-of ${className}`, onclick: (event) => wiggle(event.target.closest('.face-of').firstChild) }, face(it, { large: true }));

  const ART = {
    OPENING: () => h('div', { class: 'art faces' }, animal(BABY, 'one')),
    FEEDING: (page) => h('div', { class: 'art faces' }, facesOn(page).map((it) => animal(it, 'first')), animal(BABY, 'second')),
    NAPPIES: (page) => h('div', { class: 'art' }, drawn(pile(numberIn(page.big)), {}, (part) => hop(part.firstChild))),
    HOUR: (page) => h('div', { class: 'art' }, drawn(hours(page.hours, page.best), { class: 'bars' })),
    SLEEP: () => h('div', { class: 'art' }, drawn(moon(), { class: 'moon' })),
    STYLE: () => h('div', { class: 'art turning' }, h('span', { class: 'reverse', 'aria-hidden': 'true' }, '?'), h('div', { class: 'faces' }, animal(BABY, 'one'))),
    POSTER: (page) => {
      const all = facesOn(page).map((it) => animal(it, 'beside'));
      const half = Math.ceil(all.length / 2);
      return h('div', { class: `art faces${all.length > 2 ? ' herd' : ''}` }, all.slice(0, half), animal(BABY, 'between'), all.slice(half));
    },
  };

  const numberIn = (words) => Number(words.replaceAll(',', ''));
  function pageView(page) {
    const id = idOf(page);
    const pieces = confetti(id);
    const result = id === 'poster' && guessed();
    const big = !isTitled(page) && (id === 'opening' ? page.big.replaceAll(' ', '\n') : page.big);
    const under = isTitled(page) ? page.big : page.under;
    return [
      pieces && drawn(pieces, { key: 'confetti', class: 'confetti', preserveAspectRatio: 'xMidYMid slice' }),
      h('div', { class: 'scrolls' },
        h('h2', { tabindex: '-1' }, h('span', { class: 'top' }, page.top), ' ',
          big && [h('span', { class: 'said' }, page.big), h('span', { class: `big${big.length > 5 ? ' medium' : ''}`, 'aria-hidden': 'true' }, partWay(big, count)), ' '],
          under && h('span', { class: 'under' }, under)),
        page.awards.length > 0 && h('ul', { class: page.awards.length > 4 ? 'awards many' : 'awards' }, page.awards.map((it, i) => h('li', { class: 'award', key: it.person }, animal(facesOn(page)[i], 'beside-award'), h('div', null, h('b', null, it.title), ' ', h('span', null, it.name))))),
        page.words && h('p', { class: id === 'awards' ? 'print' : 'words' }, page.words),
        page.tiles.length > 0 && h('ul', { class: 'sums' }, page.tiles.map(({ number, label }) => h('li', { class: 'sum', key: label }, h('b', null, number), ' ', label))),
        result && h('p', { class: 'result' }, h('b', null, result.title), ' ', h('span', null, result.text)),
        ART[page.leaf]?.(page)),
      h('div', { class: 'foot' }, id === 'opening' ? h('button', { class: 'go main', onclick: () => go(1) }, START_STORY) : h('button', { class: 'go', onclick: () => share(page) }, SHARE_PAGE)),
    ];
  }

  function questionView(page) {
    const { quiz } = page;
    const chosen = guesses.get(page);
    const isOver = chosen !== undefined;
    const isRight = chosen === quiz.right;
    return [
      isOver && isRight && drawn(confetti('right'), { key: 'confetti', class: 'confetti', preserveAspectRatio: 'xMidYMid slice' }),
      h('div', { class: 'scrolls' },
        h('h2', { tabindex: '-1' }, h('span', { class: 'top' }, quiz.top), ' ', h('span', { class: 'asked' }, quiz.question)),
        h('div', { class: 'answers' }, quiz.answers.map((answer, i) => {
          // What it was is said on the next page.
          const mark = i === chosen && (isRight ? ['check', 'your guess, right'] : ['x', 'your guess, not right']);
          return h('button', { class: `answer${isOver ? (i !== chosen ? ' other' : isRight ? ' right' : ' wrong') : ''}`, key: i, 'aria-disabled': isOver && 'true', onclick: () => guess(page, i) },
            h('kbd', { 'aria-hidden': 'true' }, String(i + 1)), h('span', null, answer), mark && [icon(mark[0]), h('span', { class: 'said' }, `, ${mark[1]}`)]);
        })),
        h('p', { class: 'reply', role: 'status', 'aria-live': 'polite' }, isOver && (isRight ? quiz.yes : quiz.no))),
      h('div', { class: 'foot' }, isOver ? h('button', { class: 'go main', onclick: () => go(1) }, TO_ANSWER) : h('button', { class: 'go quiet', onclick: skip }, SKIP_QUIZ)),
    ];
  }

  /** What the next page slides over. */
  let before = 'opening';
  function view() {
    const { page, asks } = here();
    const now = pages.indexOf(page);
    return [h('div', { class: `story on-${before}`, 'data-leaf': idOf(page), onclick: tapped },
      h('div', { class: `leaf on-${idOf(page)}${asks ? ' asks' : ` page-${idOf(page)}`}`, key: `${at} ${asks} ${skipsQuiz}` }, asks ? questionView(page) : pageView(page)),
      h('div', { class: 'progress', 'aria-hidden': 'true' }, pages.map((it, i) => h('span', { class: i < now ? 'been' : i === now ? 'here' : null }, h('i', null)))),
      h('p', { class: 'said' }, `Page ${now + 1} of ${pages.length}`),
      h('button', { class: 'round leave', 'aria-label': 'Close', onclick: () => sheet.close() }, icon('x'))),
    h('button', { class: 'round turn back', 'aria-label': 'Back', disabled: at === 0, onclick: () => go(-1) }, icon('chevron-left')),
    h('button', { class: 'round turn next', 'aria-label': 'Next', disabled: at === all.length - 1 || (asks && !guesses.has(page)), onclick: () => go(1) }, icon('chevron-right'))];
  }

  const share = (page) => { hold(); openPicture(page, facesOn(page), page.leaf === 'POSTER' ? guessed() : null, now, goOn); };

  const away = new AbortController();
  const sheet = openSheet(WRAPPED, view, { whole: true, onClosed: () => { clock?.cancel(); away.abort(); } });
  const { dialog } = sheet;
  dialog.classList.add('chapter');
  const on = (type, does, target = dialog) => target.addEventListener(type, does, { signal: away.signal });
  on('pointerdown', () => { downAt = performance.now(); wasDown = {}; hold(); }, document);
  on('pointerup', goOn);
  on('pointercancel', goOn);
  on('visibilitychange', () => (document.hidden ? hold() : goOn()), document);
  // A press that no finger or mouse made comes from a screen reader.
  // The next press may come before this one is forgotten, and must not be forgotten with it.
  document.addEventListener('click', () => { if (!wasDown) stop(); const press = wasDown; setTimeout(() => { if (wasDown === press) wasDown = false; }); }, { capture: true, signal: away.signal });
  on('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    stop();
    const { page, asks } = here();
    const isOpen = asks && !guesses.has(page);
    const answer = isOpen && Number(event.key) >= 1 && Number(event.key) <= page.quiz.answers.length ? Number(event.key) - 1 : null;
    if (event.key === 'ArrowLeft') go(-1);
    else if (event.key === 'ArrowRight') { if (!isOpen && at < all.length - 1) go(1); }
    else if (answer !== null && !event.repeat) guess(page, answer);
    else return;
    event.preventDefault();
  });
  show(0, 0);

  const { draw } = sheet;
  sheet.draw = () => { draw(); before = idOf(here().page); };
}

/** The picture as it will be sent, and whose name is on it. It is drawn before anyone taps: an iPhone only shares straight from the tap. */
function openPicture(page, faces, result, now, onClosed) {
  const { name } = app.log.baby;
  // Only a page that says the name asks whether it should.
  const withoutName = chapterNow(now, { nameless: true }).find((it) => it.leaf === page.leaf) ?? page;
  const hasName = Boolean(name.trim()) && JSON.stringify(withoutName) !== JSON.stringify(page);
  let ours = !hasName;
  let file = null;
  let turn = 0;
  const canShare = () => Boolean(file && navigator.canShare?.({ files: [file] }));

  const sheet = openSheet('Share this picture', () => [
    h('div', { class: 'body' }, h('h2', { class: 'title' }, 'Share this picture'),
      h('canvas', { width: 540, height: 960, class: 'shown', role: 'img', 'aria-label': hasName ? `The picture of this page, ${ours ? 'without the baby’s name' : `with ${name}’s name`}` : 'The picture of this page' }),
      hasName && h('p', null, WHICH_NAME),
      hasName && choices(WHICH_NAME, [[false, name], [true, capital(OUR_BABY)]], ours, (it) => { ours = it; draw(); }, { wrap: true }),
      h('p', { class: 'muted small' }, page.awards.length ? 'It shows the names above, and nothing else about anyone. It only goes where you send it.' : 'It only goes where you send it.')),
    h('div', { class: 'foot' }, h('div', { class: 'row' }, pill('Close', () => sheet.close()), pill(file && !canShare() ? 'Save the picture' : 'Share', send, { main: true, disabled: !file, icon: file && !canShare() ? 'download' : 'share-2' }))),
  ], { tells: true, onClosed });
  sheet.dialog.classList.add('chapter-picture');
  draw();

  async function draw() {
    const mine = ++turn;
    file = null;
    sheet.draw();
    const canvas = document.createElement('canvas');
    await paint(canvas, pictured(ours ? withoutName : page, result), faces);
    if (mine !== turn || !sheet.dialog.isConnected) return;
    const shown = sheet.dialog.querySelector('canvas');
    shown.getContext('2d').drawImage(canvas, 0, 0, shown.width, shown.height);
    // Shown first. Not by toBlob, for which some browsers wait until they have nothing else to do.
    await new Promise((resolve) => setTimeout(resolve, 30));
    if (mine !== turn) return;
    const bytes = canvas.toDataURL('image/png').split(',')[1];
    if (!bytes) return void tell(NOT_SHARED, { trouble: true });
    file = new File([Uint8Array.from(atob(bytes), (it) => it.charCodeAt(0))], `pickle-2026-wrapped-${idOf(page)}.png`, { type: 'image/png' });
    sheet.draw();
  }

  function send() {
    if (canShare()) return void navigator.share({ files: [file] }).catch((error) => error.name === 'AbortError' || tell('Sharing didn’t open. Please try again.', { trouble: true }));
    const link = h('a', { href: URL.createObjectURL(file), download: file.name });
    sheet.dialog.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
  }
}
