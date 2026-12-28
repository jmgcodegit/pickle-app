/** "Worth a call": the card on the first screen when the log shows a long gap or a low number for her age, and the page behind it. The rules and words are in js/call.js. */
import { h } from './dom.js';
import { icon } from './pictures.js';
import { pill } from './bits.js';
import { app, go, openSheet, refresh } from './shell.js';
import { openGuide } from './guide.js';
import { openAdd, openEditor } from './editor.js';
import { IS_EVERYTHING_LOGGED, beingSure, callNow, countOf, detailOf, firstOf, lineOf, memoryFrom, memoryText, othersOf, page as words, paleCall, puttingAway, quietWords, rules, seen, shown, sources } from '../call.js';
import { weightCall, weights } from '../weights.js';
import { weightSources } from '../targetwords.js';
import { MINUTE, dateOf, dayOfLife, newEntry } from '../domain.js';

const OFF = 'pickle-call-off';
const PUT_AWAY = 'pickle-call-away';
const MIDWIFE = 'pickle-midwife';

/** What this phone keeps for itself. In a private window it lasts until the app is closed. */
const kept = new Map();
function read(name) {
  if (!kept.has(name)) try { kept.set(name, localStorage.getItem(name)); } catch { kept.set(name, null); }
  return kept.get(name);
}
function write(name, value) {
  if (value === read(name)) return;
  kept.set(name, value);
  try { if (value) localStorage.setItem(name, value); else localStorage.removeItem(name); } catch { /* Until the app is closed, then. */ }
}

export const saysWorthACall = () => read(OFF) !== '1';
export const setWorthACall = (on) => write(OFF, on ? null : '1');

export const memory = () => memoryFrom(read(PUT_AWAY));
export const remember = (next) => write(PUT_AWAY, memoryText(next) || null);
/** A timer redraws the screen every second, but none of this changes within a minute. */
let known = { about: [], call: null };
/** What was written down, and stands however little is logged. */
const certainOf = (entries, born, _, __, now) => [weightCall(weights(entries, born, now), born, now), paleCall(entries, now)].filter(Boolean);
function current(now) {
  const about = [app.log.entries, app.log.baby.born, read(PUT_AWAY), Math.floor(now / MINUTE)];
  if (!about.every((it, i) => it === known.about[i])) known = { about, call: callNow(rules, quietWords, about[0], about[1], memory(), now, certainOf(...about, now)) };
  return known.call;
}
/** [how] makes what this phone remembers out of what it did, what the log shows and the time. */
function answer(how) {
  const now = Date.now();
  const call = current(now);
  if (call) remember(how(memory(), call, now));
  refresh();
}

/** What to say on the first screen, or null. */
export const callToSay = (now) => (saysWorthACall() ? shown(memory(), current(now), now) : null);
/** Said once a day, so it counts only once it has been there to be seen. */
export const callSeen = (call, now) => remember(seen(memory(), call, now));

export function callCard(call) {
  const asks = !call.noBirthDate && firstOf(call)?.question;
  const detail = detailOf(call);
  return h('section', { class: asks ? 'aside call asks' : 'aside call', key: 'call', 'aria-label': asks ? IS_EVERYTHING_LOGGED : words.title },
    h('button', { class: 'words', onclick: () => (call.noBirthDate ? go('settings', 'baby') : openCall()) }, asks || call.noBirthDate ? icon('list', 'accent') : icon('circle-alert', 'overdue'),
      h('span', null, asks ? lineOf(call) : h('b', null, lineOf(call)), detail && h('span', { class: 'more' }, detail))),
    h('button', { class: 'round', 'aria-label': 'Put this away for now', onclick: () => answer(puttingAway) }, icon('x', 'muted', 'small')));
}

/** The midwife's number, if this phone has one. */
export const midwife = () => (/\d/.test(read(MIDWIFE)) ? read(MIDWIFE) : null);
export const ring = (name, number) => h('a', { class: 'pill', href: `tel:${number.replace(/[^\d+*#]/g, '')}` }, icon('phone', 'accent'), name);

/** The page behind the card: what the log shows, what the guidance says, and whom to ring. */
function openCall() {
  const open = new Set();
  let last = null;
  const fold = (key, title, inside) => h('section', { class: 'fold', key },
    h('button', { 'aria-expanded': String(open.has(key)), onclick: () => { if (!open.delete(key)) open.add(key); sheet.draw(); } }, h('span', { class: 'strong' }, title), icon('chevron-right', 'muted', open.has(key) ? 'turned' : '')),
    open.has(key) && h('div', null, inside()));

  const nappy = (wet, dirty) => { const now = Date.now(); return { ...newEntry(app.log.entries, 'NAPPY', now, now), wet, dirty }; };
  const adding = (name, picture, open) => pill(name, () => { sheet.close(); open(); }, { icon: picture });
  /** Whatever is missing, for when it was only forgotten. */
  function logIt(title, { held, quiet }) {
    const missing = (about) => quiet || held.some((it) => it.rule.about === about);
    return h('div', { class: 'stack' }, h('p', { class: 'strong' }, title), h('div', { class: 'row' },
      missing('wet') && adding('Wet', 'droplet', () => openEditor(nappy(true, false), true)), missing('feed') && adding('Feed', 'baby', () => openAdd(Date.now())), missing('poo') && adding('Poo', 'dirty', () => openEditor(nappy(false, true), true))));
  }
  /** The weight or the nappy that it is about, to be put right if it was only a slip. */
  const isItRight = ({ rule, noted }) => noted && pill(rule.about === 'weight' ? 'Is the weight right? Look at the note' : 'Is the colour right? Look at the nappy', () => {
    const entry = app.log.entries.find((it) => it.id === noted.entry);
    sheet.close();
    if (entry) openEditor(entry);
  }, { icon: rule.about === 'weight' ? 'weight' : 'dirty' });
  const help = () => pill('When to get help', () => openGuide(true));
  const about = (title, text, key) => h('div', { class: 'card', key }, title && h('h2', { class: 'title' }, title), h('p', null, text));
  const sourcesOf = (said) => fold('sources', 'Sources', () => [...sources, ...weightSources].filter(({ url }, i, all) => all.findIndex((it) => it.url === url) === i).filter((it) => said.some(({ source }) => source === it.url)).map((it) => h('a', { class: 'source', href: it.url, target: '_blank', rel: 'noopener noreferrer' }, it.title)));

  /** One forgotten nappy is the likeliest reason, so it asks first. What to do if it isn't stands there all the same. */
  const question = (call) => [
    h('div', { class: 'body calling', key: 'asks' },
      h('div', null, h('h1', { class: 'large-title' }, IS_EVERYTHING_LOGGED), call.held.map((it) => h('p', { class: 'strong' }, countOf(it)))),
      logIt('Log what’s missing', call),
      pill('That’s all of them', () => { answer(beingSure); sheet.dialog.querySelector('.body').scrollTop = 0; }, { icon: 'check' }),
      call.held.map(({ rule }) => about(rule.title, rule.text, rule.id)),
      help(), h('p', { class: 'muted small' }, words.intro), h('p', { class: 'muted small' }, words.never), sourcesOf(call.held.map((it) => it.rule))),
    h('div', { class: 'foot' }, pill('Close', () => sheet.close(), { icon: 'x' })),
  ];

  const sheet = openSheet(words.title, () => {
    const now = Date.now();
    const found = current(now);
    // Logged meanwhile, perhaps on the other phone. The numbers to ring stay under her finger all the same.
    const isOver = !found || found.noBirthDate;
    const call = isOver ? last : (last = found);
    if (firstOf(call)?.question && !isOver) return question(call);
    const day = dayOfLife(app.log.baby, dateOf(now)) ?? 0;
    // Silence comes last, unless it is what the card is about.
    const said = [...(firstOf(call) ? [] : [call.quiet?.words]), ...call.held.map((it) => it.rule), ...(firstOf(call) ? [call.quiet?.words] : [])].filter(Boolean);
    const number = midwife();
    const buttons = { midwife: number && ring('Call your midwife', number), 111: ring('Call NHS 111', '111'), 999: ring('Call 999', '999') };
    const first = firstOf(call)?.rule.ring ?? '111';
    // 999 comes before anything there is to read.
    const [now999, others] = first === '999' ? [buttons[999], ['midwife', '111']] : [null, [first, 'midwife', '111', '999'].filter((it, i, all) => all.indexOf(it) === i)];
    return [
      h('div', { class: 'body calling', key: 'call' },
        h('div', null, h('p', { class: 'muted' }, words.title), h('h1', { class: 'large-title' }, lineOf(call)), othersOf(call).map((it) => h('p', { class: 'strong' }, it))),
        isOver && h('p', { class: 'strong', role: 'status' }, 'Something has been logged since, so this may no longer be true.'),
        now999, said.map((it) => about(it.id && it.title !== lineOf(call) && it.title, it.text, it.id ?? 'quiet')), call.held.map(isItRight),
        (call.quiet || call.held.some((it) => !it.noted)) && logIt(words.logIt, call),
        h('div', { class: 'stack' }, others.map((it) => buttons[it]), help(), day <= 2 && h('p', { class: 'small' }, words.emergencyPeeNote)),
        h('p', { class: 'muted small' }, words.intro),
        h('div', { class: 'stack' }, h('p', { class: 'strong' }, words.neverTitle), h('p', { class: 'muted small' }, words.never), h('p', { class: 'muted small' }, words.notDoctor)),
        h('div', { class: 'stack' },
          fold('ready', words.readyTitle, () => [h('ul', { class: 'reasons' }, words.ready.map((it) => h('li', null, it))), h('p', { class: 'muted small' }, words.ringText)]),
          fold('midwife', number ? 'Your midwife’s number' : 'Add your midwife’s number', () => [h('input', { class: 'field', type: 'tel', autocomplete: 'off', enterkeyhint: 'done', 'aria-label': 'Your midwife’s number', value: number ?? '',
            onkeydown: (e) => e.key === 'Enter' && e.target.blur(), onchange: (e) => { write(MIDWIFE, e.target.value.trim() || null); sheet.draw(); } }), h('p', { class: 'muted small' }, 'Not shared with the other phone.')]),
          sourcesOf(said)),
        h('p', { class: 'muted small' }, now999 ? words.spokenNote.replace('12 hours', '2 hours')
          : call.held.length && call.held.every((it) => it.rule.about === 'weight') ? words.spokenNote.replace('for 12 hours', 'until there is a new weight') : words.spokenNote)),
      h('div', { class: 'foot' }, h('div', { class: 'row' }, pill('Close', () => sheet.close(), { icon: 'x' }), pill(words.spoken, () => { sheet.close(); answer((...it) => puttingAway(...it, true)); }, { icon: 'check', wide: true }))),
    ];
  }, { whole: true });
  // It has numbers to call: they have to be legible in Ember too.
  sheet.dialog.classList.add('legible');
}
