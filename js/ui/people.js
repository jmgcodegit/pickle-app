/** Who is in the log: inviting someone, what they can change, and changing who can see it. As in the Android app (ui/share/Invite.kt, Move.kt, ShareScreen.kt). */
import { h } from './dom.js';
import { icon } from './pictures.js';
import { choices, pill } from './bits.js';
import { app, openSheet, tell } from './shell.js';
import { openFace, pictureRow } from './facepage.js';
import { markBadge, marks } from './marks.js';
import { decider, isAdmin, mayDecide, onlyOwn } from './may.js';
import { store } from './settings/saving.js';
import { isTaken, listed } from '../people.js';
import { board, book } from './taskwork.js';
import { qr, qrPath } from '../qr.js';
import { onThis } from './device.js';
import { movesAlong } from './private.js';

export const quiet = (...words) => h('p', { class: 'muted small' }, words.map(onThis));
export const say = (...words) => h('p', null, words.map(onThis));

/** One of a few, each with a line about it: [[value, words, about], ...]. */
export const options = (name, all, chosen, onChoose) => h('div', { class: 'stack', role: 'radiogroup', 'aria-label': name }, all.map(([value, words, about]) =>
  h('button', { class: 'choice option', key: words, role: 'radio', 'aria-checked': String(value === chosen), onclick: () => onChoose(value) }, h('b', null, words), h('span', null, about))));

export const whatTheyCan = (mark) => (isAdmin(mark) ? 'Admin' : onlyOwn(mark) ? (mark.isMe ? 'Only what you add' : 'Only what they add') : 'Everything');
export const waitingFor = (people) => `${listed(people.map((it) => it.name), 6)} ${people.length === 1 ? 'hasn’t' : 'haven’t'} scanned the new invite yet. Until then, what they add doesn’t reach you.`;

// ---- Inviting ----

const message = (invite) => `Here is the invite to our shared log. Copy this whole message. Then in Pickle, open Settings, then Sharing, tap the button to join, and paste it.\n\n${invite}`;
/** For an iPhone, an iPad or a computer: it can't know which. */
const link = () => `This is Pickle, our log of feeds and nappies. On an iPhone or iPad, open it in Safari. On a computer, open it in Chrome, Edge or Safari. It shows how to add it there. ${new URL('./', document.baseURI).href}`;

/** Through the phone's own share sheet; where there is none, to be pasted. */
async function send(text, copied) {
  try {
    if (navigator.share) return void (await navigator.share({ text }));
    await navigator.clipboard.writeText(text);
    tell(copied);
  } catch (error) {
    if (error.name !== 'AbortError') tell('That couldn’t be sent from here. Scanning the code works too.', { trouble: true });
  }
}

const drawn = new Map();
/** Always black on white, whatever the theme: some cameras can't read it any other way. */
export function code(text) {
  if (drawn.get('text') !== text) { const rows = qr(text); drawn.clear(); drawn.set('text', text); drawn.set('path', qrPath(rows)); drawn.set('size', rows.length + 8); }
  const size = drawn.get('size');
  return h('svg', { class: 'qr', viewBox: `0 0 ${size} ${size}`, role: 'img', 'aria-label': 'Invite code, for another phone’s camera', 'shape-rendering': 'crispEdges', key: 'code' }, h('path', { d: drawn.get('path') }));
}

/** First what the invite gives and how to get the app, then the code itself, then a word when someone has joined. */
export function openInvite() {
  const { log } = app;
  // With two parents already, whoever comes next is likely to be helping.
  let helper = marks(log).everyone.some((it) => !it.isMe);
  let showing = false;
  let onWeb = false;
  let warning = false;
  let before = new Set(marks(log).here);
  const invites = {};
  const fetched = (forHelper) => log.invite(forHelper).then((text) => { invites[forHelper] = text; sheet.draw(); });

  const choosing = () => {
    const { awaited } = marks(log);
    return [
      h('div', { class: 'body' }, h('h1', { class: 'large-title' }, awaited.length ? 'The new invite' : 'Invite someone'),
        say('What can they change?'),
        options('What can they change?', [
          [false, 'Everything', 'They can read, change and delete everything in the log, notes included.'],
          [true, 'Only what they add', 'They can read everything, notes included, and add to it.']], helper, (it) => { helper = it; sheet.draw(); }),
        quiet(helper ? 'This is against mistakes. It can’t stop someone who sets out to get round it. You can change it later, under Sharing.' : 'They could also pass the invite on.'),
        awaited.length > 0 && [say(waitingFor(awaited)), quiet('On each phone that should stay, open Settings, then Sharing, and tap Scan a new invite. If that isn’t there, tap Stop sharing first and then join again.')],
        h('div', { class: 'section', key: 'app' }, say('If they don’t have Pickle yet:'),
          choices('What they have', [[false, 'Android'], [true, 'iPhone or computer']], onWeb, (it) => { onWeb = it; sheet.draw(); }),
          onWeb ? [pill('Send the link', () => send(link(), 'Copied. Paste it into a message.'), { icon: 'share-2' }), quiet('On an iPhone, an iPad or a computer, Pickle is a web page that opens like an app. The page shows how to add it.')]
            : quiet('It comes from an Android phone that has it already. There, open Settings, then Sharing, tap Invite someone, then Send the app.'))),
      h('div', { class: 'foot' }, pill('Show the code', () => { showing = true; sheet.draw(); }, { icon: 'qr-code', main: true }), pill('Close', () => sheet.close())),
    ];
  };

  const scanning = () => [
    h('div', { class: 'body', key: 'scan' }, h('h1', { class: 'large-title' }, 'Scan this code'),
      say('On the other phone, open Pickle, tap Join a shared log and scan this.', helper && ' An Android phone needs version 1.2.8 or newer for it.'),
      invites[helper] && code(invites[helper]),
      warning && h('div', { class: 'problem', role: 'alert' }, h('p', { class: 'strong' }, 'Only to someone you trust'),
        h('p', null, `Anyone who has this invite can ${helper ? 'read everything in the log and add to it' : 'read, change and delete everything in the log'}. Delete the message once they have joined.`))),
    h('div', { class: 'foot' },
      warning ? h('div', { class: 'row' }, pill('Cancel', () => { warning = false; sheet.draw(); }), pill('Choose how to send', () => { warning = false; sheet.draw(); send(message(invites[helper]), 'Copied. Paste it into a message to them.'); }, { icon: 'share-2', main: true, wide: true }))
        : h('div', { class: 'row' }, pill('Back', () => { showing = false; sheet.draw(); }), pill('Send as text instead', () => { warning = true; sheet.draw(); }, { icon: 'share-2', wide: true, disabled: !invites[helper] }))),
  ];

  const joined = (who) => [
    h('div', { class: 'body', key: 'joined' }, h('h1', { class: 'large-title' }, `${listed(who.map((it) => it.name))} ${who.length === 1 ? 'has' : 'have'} joined`), h('p', null, who.map((it) => markBadge(it, false, true))), say('Everything is now in one log. What anyone adds shows on every phone.')),
    h('div', { class: 'foot' }, h('div', { class: 'row' }, pill('Invite someone else', () => { before = new Set(marks(log).here); showing = false; sheet.draw(); }), pill('Done', () => sheet.close(), { main: true }))),
  ];

  const sheet = openSheet('Invite someone', () => {
    if (!log.sharing.on || !mayDecide()) return [h('div', { class: 'body' }, say(`Only ${decider()} can invite someone.`)), h('div', { class: 'foot' }, pill('Close', () => sheet.close()))];
    const { byId, here } = marks(log);
    const who = [...new Set(here.filter((id) => !before.has(id)).map((id) => byId.get(id)))].filter((it) => !it.isMe && ![...before].some((id) => byId.get(id)?.tint === it.tint));
    return who.length ? joined(who) : showing ? scanning() : choosing();
  }, { whole: true });
  fetched(true);
  fetched(false);
}

// ---- What someone can change ----

export function openCan(person) {
  const ids = () => [...marks(app.log).byId].filter(([, it]) => it.name === person.name).map(([id]) => id);
  const sheet = openSheet(`What can ${person.name} change?`, () => !mayDecide() ? [
    h('div', { class: 'body' }, say(`Only ${decider()} can decide what each can change.`)), h('div', { class: 'foot' }, pill('Close', () => sheet.close())),
  ] : [
    h('div', { class: 'body' }, h('h2', { class: 'title' }, `What can ${person.name} change?`),
      options('What they can change', [['everything', 'Everything', 'Also what others added.'], ['own', 'Only what they add', 'They read everything and add to it.']], onlyOwn(marks(app.log).byId.get(ids()[0]) ?? person) ? 'own' : 'everything', (can) => store(app.log.allow(ids(), can))),
      // Whoever can change everything sees all of them.
      ids().length > 0 && onlyOwn(marks(app.log).byId.get(ids()[0]) ?? person) && h('div', { class: 'stack', key: 'tasks' }, say(`Which tasks does ${person.name} see?`),
        options('Which tasks they see', [[false, 'Only theirs', 'Those for them and for anyone.'], [true, 'All tasks', 'But not those marked for only some.']], board().seesAll(ids()[0]), (all) => store(book().letSee(ids()[0], all))),
        quiet('The others are only hidden on the screen.')),
      pictureRow(marks(app.log).byId.get(ids()[0])),
      quiet('It counts once their phone has heard of it. An Android phone needs version 1.2.8 or newer for it.')),
    h('div', { class: 'foot' }, pill('Close', () => sheet.close())),
  ], { tells: true });
}

// ---- Changing who can see the log ----

export function openMove() {
  let working = false;
  let problem = null;
  async function move() {
    if (working) return;
    working = true;
    problem = null;
    sheet.draw();
    const answer = await app.log.move();
    working = false;
    if (answer.ok) { sheet.close(); return openInvite(); }
    problem = answer.message;
    sheet.draw();
  }
  const step = (...words) => h('li', null, h('div', null, words));
  const sheet = openSheet('Change who can see the log', () => [
    h('div', { class: 'body' }, h('h1', { class: 'large-title' }, 'Change who can see the log'),
      say('This moves the log to a new place, with a new invite. Everything in it comes along.'),
      h('ol', { class: 'steps' }, step('Tap Make a new invite.'),
        step('Everyone who should stay scans it on their own phone. Until they do, what they add doesn’t reach you. Then it comes along.'),
        step('Whoever you don’t show it to sees nothing you add from now on.')),
      say('They keep the log as it is on their phone now. What they could read so far can’t be taken back.'),
      movesAlong() && say(movesAlong()),
      quiet('A reminder on another iPhone stops too, until that iPhone has joined again. If a key for AI help is shared with the log, it doesn’t come along. Whoever leaves may still have it, so make a new one and delete the old one.'),
      problem && h('div', { class: 'problem', role: 'alert' }, h('p', null, problem), h('p', null, 'Nothing has changed.'))),
    h('div', { class: 'foot' }, h('div', { class: 'row' }, pill('Back', () => sheet.close(), { disabled: working }), pill(working ? 'Making it' : 'Make a new invite', move, { main: true, wide: true, disabled: working }))),
  ], { whole: true, onAway: () => !working });
}

// ---- Two people with one name ----

const JOINED = 'pickle-joined';
let joinedAt = (() => { try { return Boolean(localStorage.getItem(JOINED)); } catch { return false; } })();
/** The others' names only arrive a moment after joining. Remembered, should the app be closed before. */
export function justJoined(yes = true) {
  joinedAt = yes;
  if (app.pretending) return;
  try { if (yes) localStorage.setItem(JOINED, 'yes'); else localStorage.removeItem(JOINED); } catch { /* Then it isn't asked. */ }
}

const clashes = (name) => isTaken(app.log.people.values(), name, app.log.me?.id ?? null);

/** After joining, once this phone has heard from the others. */
export function lookAtNames(busy) {
  if (!joinedAt || app.log.sharing.state !== 'live' || busy()) return;
  justJoined(false);
  askName();
}

/** To whoever goes by a name that is already taken: only they know whether that is themselves. */
export function askName() {
  const taken = app.log.me?.name.trim();
  if (!taken || !clashes(taken)) return;
  let isOther = false;
  let name = taken;
  const isFree = () => name.trim() && !clashes(name);
  const save = () => { if (!isFree()) return; sheet.close(); store(app.log.setMyName(name.trim())); };
  const sheet = openSheet(`There’s already a ${taken}`, () => [
    h('div', { class: 'body' }, h('h2', { class: 'title' }, `There’s already a ${taken}. Is that you, on another phone?`),
      isOther && [say(`Then add something to your name, so that you can be told apart. For example: ${taken} Sue.`),
        h('input', { class: 'field', key: 'name', 'aria-label': 'What your baby will call you', value: name, autocapitalize: 'words', autocomplete: 'off', enterkeyhint: 'done', oninput: (e) => { name = e.target.value; sheet.draw(); }, onkeydown: (e) => e.key === 'Enter' && save() })]),
    h('div', { class: 'foot' }, isOther ? pill('Save', save, { main: isFree(), disabled: !isFree() })
      : h('div', { class: 'row' }, pill('Yes', () => sheet.close(), { icon: 'check' }), pill('No', () => { isOther = true; sheet.draw(); sheet.dialog.querySelector('input').focus(); }, { icon: 'x' }))),
  ], { saves: true });
}

/** The people in the settings, this phone first. */
export const personRow = (mark, badge, canChange) => {
  const inside = [badge, h('span', { class: 'about' }, h('span', { class: 'who' }, `${mark.name}${mark.isMe ? ' (you)' : ''}`), h('span', { class: 'muted small' }, whatTheyCan(mark)))];
  if (mark.isMe) return h('button', { class: 'person', key: mark.name, 'aria-label': `${mark.name} (you): ${whatTheyCan(mark)}. Choose your animal`, onclick: () => openFace(mark) }, inside, icon('chevron-right', 'muted', 'small'));
  return canChange
    ? h('button', { class: 'person', key: mark.name, 'aria-label': `${mark.name}: ${whatTheyCan(mark)}. Change`, onclick: () => openCan(mark) }, inside, icon('chevron-right', 'muted', 'small'))
    : h('div', { class: 'person', key: mark.name }, inside);
};
