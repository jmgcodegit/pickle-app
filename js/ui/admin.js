/** One person can be the admin, who alone decides on people. As in the Android app (ui/share/AdminParts.kt). */
import { h } from './dom.js';
import { pill } from './bits.js';
import { app, ask, isQuiet, openSheet, refresh, tell } from './shell.js';
import { adminName, adminNews, amAdmin, hasAdmin, heirs, isHelper, managers, mayStandIn, older, silentFor, step } from './may.js';
import { code, options, quiet, say } from './people.js';
import { listed } from '../people.js';
import { onThis } from './device.js';

/** Who decides, and for whom that doesn't count yet. In place of the buttons this phone hasn't got. */
export function whoDecides() {
  const who = adminName();
  const old = hasAdmin() ? older() : [];
  return [
    isHelper() && h('p', { class: 'small' }, `You can add anything, and change what you added. Only ${managers()} can change everything.`),
    hasAdmin() && h('p', { class: 'small' }, amAdmin() ? 'You are the admin. Only you can invite people, decide what each can change, and share the AI key.'
      : `${who} is the admin. Only ${who} can invite people, decide what each can change, and share the AI key.`),
    old.length > 0 && quiet(`${listed(old.map((it) => it.name), 6)} ${old.length === 1 ? 'seems' : 'seem'} to have an older app. Until it is version 1.2.11 or newer, it goes on as before.`),
  ];
}

let working = false;
let problem = null;
async function make(person) {
  if (working) return;
  working = true;
  problem = null;
  refresh();
  const answer = await app.log.makeAdmin(person);
  working = false;
  problem = answer.ok ? null : answer.message;
  refresh();
}
/** Whoever looks at this another time isn't told what went wrong the last time. */
export const forgetTrouble = () => { problem = null; };

/** What this phone can do about it, each after a clear question. */
export function adminButtons() {
  const who = adminName();
  const why = step();
  const button = (words, onclick) => pill(onThis(words), onclick, { disabled: working });
  const mine = () => make(app.log.me.id);
  return [
    why === 'NOBODY' && button('Become the admin', () => ask('Become the admin?', 'Then only you can invite people, decide what each can change, and share the AI key. The others can still add, change and delete entries as now. You can pass it on or give it up later.', 'Become the admin', mine)),
    why === 'MYSELF' && button('Be the admin on this phone', () => ask(`Are you ${who}?`, `${who} is the admin, on another phone. If that’s you, this phone takes over from it, and the others are told.`, `Yes, I’m ${who}`, mine)),
    why === 'SILENT' && [h('p', { class: 'small' }, `${who}’s phone hasn’t been heard of for ${silentFor()} days.`),
      button('Take over as the admin', () => ask(`Take over from ${who}?`, `Only do this if ${who} can’t be the admin any more. Then you alone decide who is in the log and what each can change, and the others are told.`, 'Take over', mine))],
    amAdmin() && button('Change the admin', openPassOn),
    mayStandIn() && why !== 'MYSELF' && button(`${who} has a new phone`, openNewPhone),
    working && h('p', { class: 'muted small', role: 'status' }, 'Telling the others'),
    problem && h('p', { class: 'problem', role: 'alert' }, onThis(problem)),
  ];
}

function openPassOn() {
  let picked = null;
  const sheet = openSheet('Who should be the admin?', () => [
    h('div', { class: 'body' }, h('h2', { class: 'title' }, 'Who should be the admin?'),
      options('Who should be the admin?', [...heirs().map(([{ name }, id]) => [id, name, `Then only ${name} decides on people.`]), ['', 'Nobody', 'Then everyone who can change everything decides, as before.']], picked, (it) => { picked = it; sheet.draw(); }),
      quiet('It can go to anyone who can change everything and has version 1.2.11 or newer.')),
    h('div', { class: 'foot' }, pill(picked === '' ? 'Give it up' : 'Pass it on', () => { sheet.close(); make(picked); }, { main: picked !== null, disabled: picked === null }), pill('Cancel', () => sheet.close(), { quiet: true })),
  ]);
}

/** The admin has lost their phone, and nobody else can invite anyone: the way back in for them, and only for them. */
function openNewPhone() {
  const who = adminName();
  let invite = null;
  let showing = false;
  const b = (words) => h('b', null, words);
  const li = (...words) => h('li', null, h('div', null, words));
  const steps = () => [
    h('div', { class: 'body' }, h('h1', { class: 'large-title' }, `${who}’s new phone`),
      say(`This code is only for ${who}. Whoever scans it can read, change and delete everything in the log.`),
      h('ol', { class: 'steps' }, li('On the new phone, open Pickle, tap ', b('Join a shared log'), ', and give the name ', b(who), ', spelled just like that.'),
        li(onThis('Scan the code from this phone.')), li('Then open ', b('Settings'), ', then ', b('Sharing'), ', and tap ', b('Be the admin on this phone'), '.'))),
    h('div', { class: 'foot' }, pill('Show the code', () => { showing = true; sheet.draw(); }, { icon: 'qr-code', main: true, disabled: !invite }), pill('Close', () => sheet.close())),
  ];
  const scanning = () => [
    h('div', { class: 'body', key: 'scan' }, h('h1', { class: 'large-title' }, 'Scan this code'), say(`On ${who}’s new phone, tap Join a shared log and scan this.`), code(invite)),
    h('div', { class: 'foot' }, h('div', { class: 'row' }, pill('Back', () => { showing = false; sheet.draw(); }), pill('Done', () => sheet.close(), { main: true, wide: true }))),
  ];
  const sheet = openSheet(`${who}’s new phone`, () => {
    // Someone else may have become it meanwhile, on this very phone's say-so.
    if (!mayStandIn() || adminName() !== who) return [h('div', { class: 'body' }, whoDecides()), h('div', { class: 'foot' }, pill('Close', () => sheet.close()))];
    return showing && invite ? scanning() : steps();
  }, { whole: true });
  app.log.inviteAdmin().then((text) => { invite = text; sheet.draw(); });
}

let said = null;
/** Once on each phone, quietly, when someone is looking and nothing else is being said. */
export function lookAtAdmin() {
  const news = adminNews();
  const { claim } = app.log.admin ?? {};
  if (!news || claim === said || !isQuiet()) return;
  said = claim;
  tell(news);
  app.log.toldAdmin().catch(() => {});
}
