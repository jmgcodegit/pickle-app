/** The private space, under Settings, Sharing: who sees it, new phones to be let in, and whether pumping is kept there. As in the Android app (ui/share/Private.kt). The rest is js/privately.js. */
import { h } from './dom.js';
import { icon } from './pictures.js';
import { pill, switchRow } from './bits.js';
import { app, ask, openSheet, refresh } from './shell.js';
import { onThis } from './device.js';
import { quiet, say } from './people.js';
import { markBadge, marks } from './marks.js';
import { listed } from '../people.js';
import { clock, dayAside } from '../domain.js';

export const PRIVATE_PART = 'The private space';
const EVERYONE = 'Everyone who shares the log can see each pump, how much it was, and this plan.';
export const EVERYONE_CAN = 'Everyone in the log can see this';
const LET_EVERYONE = 'Let everyone in the log see this';

/** "you and Mum": whoever holds this phone comes first. */
export const seenBy = ({ names }) => listed(['you', ...names.slice(1)], 6);
const question = ({ name, changed }) => `${name || 'Someone'}${changed ? '’s phone has a new key. Should it still see the private space?' : ' has a new phone. Should it see the private space?'}`;
/** What this phone is to be asked, for a row that is closed, or null. */
export const privateQuestion = () => { const [first] = app.log.privately?.state.waiting ?? []; return first ? question(first) : null; };

/** Who can see pumping, and where that can be changed. */
export function whoSeesPumps() {
  const { pumping, within, mayChoose, everyone, ...state } = app.log.privately.state;
  if (pumping && within === 'IN' && !everyone) return `Only ${seenBy(state)} can see each pump and this plan. Settings, Sharing, has more.`;
  return mayChoose ? `${EVERYONE} To keep it to a few of you, look under Settings, Sharing.` : EVERYONE;
}
/** For the sheet, where someone who isn't in is about to log one. */
export const whereItGoes = () => { const { pumping, within } = app.log.privately.state; return pumping && within === 'OUT' ? 'Pumping is only for some of those in the log. This goes to them, and then it is gone from here.' : null; };
/** For the page about moving the log. */
export const movesAlong = () => { const { within, mayChoose } = app.log.privately.state; return within === 'IN' && (mayChoose ? 'The private space moves along by itself. Those who are in it are in again once they have scanned the invite.' : 'The private space stays as it is. Only whoever decides about it can take someone out.'); };

function lineAbout({ within, pumping, mayChoose, everyone, ...state }) {
  if (within === 'IN') return `${everyone ? EVERYONE_CAN : `Only ${seenBy(state)}`}.${pumping ? ' Pumping is kept there too.' : ''}`;
  if (within === 'OUT') return onThis('This phone isn’t in it.');
  return mayChoose ? 'For Mum’s medicines: everyone in the log, or those you choose.' : null;
}

let working = false;
let problem = null;
async function attempt(work) {
  if (working) return;
  working = true;
  problem = null;
  refresh();
  try { problem = await work(); } catch { problem = 'Something went wrong. Please try again.'; }
  working = false;
  refresh();
}

const b = (words) => h('b', null, words);
/** "Mum has a new phone. Should it see the private space?" */
const asked = ({ waiting }) => waiting.map((phone) => h('section', { class: 'card asked-in', key: phone.id, 'aria-label': question(phone) },
  h('p', { class: 'strong' }, question(phone)),
  h('p', { class: 'muted small' }, `First heard of ${[dayAside(phone.since, Date.now(), Date.now()), 'at', clock(phone.since)].filter(Boolean).join(' ')}. Ask ${phone.name || 'them'}: under `, b('Settings'), ', ', b('Sharing'), ', ', b(PRIVATE_PART), ', that phone has to show ', h('b', { class: 'keep' }, phone.code), '. If it shows something else, it isn’t theirs.'),
  h('div', { class: 'row either' }, pill('Not this one', () => attempt(() => app.log.privately.answer(phone, false)), { disabled: working }), pill('Let it in', () => attempt(() => app.log.privately.answer(phone, true)), { main: true, disabled: working }))));

const troubles = (state) => [working && h('p', { class: 'muted small', role: 'status' }, 'Telling the others'), [problem, state.problem].filter(Boolean).map((it) => h('p', { class: 'problem', role: 'alert' }, onThis(it)))];

/** Among what there is about sharing: the row that leads to the page, and what this phone is to be asked. */
export function privateRow() {
  const { state } = app.log.privately;
  const about = lineAbout(state);
  return [asked(state), state.waiting.length > 0 && troubles(state),
    about && h('button', { class: 'setting-row', key: 'private', onclick: openPrivate }, h('span', null, h('span', { class: 'line' }, PRIVATE_PART), h('span', { class: 'muted small line' }, about)), icon('chevron-right', 'muted'))];
}

const heading = (words) => h('h2', { class: 'muted small part' }, words);

export function openPrivate() {
  const space = app.log.privately;
  problem = null;
  /** Names, as someone may have a new phone, and so a new id, while this is open. Null until something is changed. */
  let picked = null;
  /** Everyone, also whoever joins later. Null until it is changed here. */
  let all = null;
  const choose = (everyone) => {
    const names = picked ?? [];
    const ids = space.people.filter((it) => names.includes(it.name)).flatMap((it) => [...it.ids]);
    [picked, all] = [null, null];
    attempt(() => (everyone ? space.chooseEveryone() : space.choose(ids)));
  };
  const others = () => space.people.filter((it) => !it.isMe);

  const who = (chosen, everyone) => {
    const { byId } = marks(app.log);
    return others().map((one) => switchRow(one.name, one.phones === 0 ? `Needs version 1.2.14 or newer on their phone first. ${everyone ? 'They are let in once it has.' : 'You are asked once it has.'}` : one.phones > 1 && `On ${one.phones} phones`, chosen.includes(one.name),
    (yes) => { problem = null; all = false; picked = yes ? [...chosen, one.name] : chosen.filter((it) => it !== one.name); sheet.draw(); }, working, markBadge(byId.get([...one.ids][0]), false, true)));
  };

  /** Before it is there that is only what is switched on. After that it is done at once, as nobody loses anything by it. */
  function letEveryone(isIn) {
    problem = null;
    if (!isIn) { [picked, all] = [null, true]; sheet.draw(); } else choose(true);
  }

  function pumps(state) {
    // Chosen, but without a phone that is in, as far as this one can tell: what goes from the log would go from theirs too.
    const missing = others().filter((one) => one.isIn && (one.phones === 0 || state.waiting.filter((it) => it.name === one.name && !it.changed).length === one.phones)).map((it) => it.name);
    const turn = (yes) => attempt(() => space.keepPumping(yes));
    return switchRow(state.everyone ? 'Pumping only for those in here' : `Pumping only for ${seenBy(state)}`, state.pumping ? 'Every pump and the plan are gone from everyone else’s log. Switched off, they go back there.' : 'Every pump and the plan then go from everyone else’s log, also with an older version of the app.', state.pumping,
      (yes) => (yes && missing.length ? ask(`${listed(missing, 6)} can’t see it yet`, `No phone of ${listed(missing, 6)} is in the private space. Every pump and the plan would go from there too, until one is. It takes version 1.2.14 or newer.`, 'Do it anyway', () => turn(true)) : turn(yes)), working);
  }

  const takeOut = (out) => ask(`Take ${listed(out, 6)} out?`, `The private space moves to a new place with a new key, and everyone who stays goes along by themselves. ${listed(out, 6)} ${out.length === 1 ? 'hears' : 'hear'} nothing more of it. What they have seen so far can’t be taken back, and stays on their phone.`, 'Take out', () => choose(false));

  const sheet = openSheet(PRIVATE_PART, () => {
    const { state } = space;
    const isIn = state.within === 'IN';
    const inside = others().filter((it) => it.isIn).map((it) => it.name);
    const names = others().map((it) => it.name);
    // One of their own, beside a private space that others have, starts with nobody: whoever waits for that one would be drawn into this.
    const everyone = all ?? (isIn ? state.everyone : state.within === 'ALONE');
    const chosen = everyone ? names : picked ?? (state.everyone ? names : inside);
    const out = isIn ? (state.everyone ? names : inside).filter((it) => !chosen.includes(it)) : [];
    const isNew = !isIn || everyone !== state.everyone || out.length > 0 || chosen.some((it) => !inside.includes(it));
    return [
      h('div', { class: 'body private' }, h('h1', { class: 'large-title' }, PRIVATE_PART),
        say('Mum’s medicines are kept apart from the log, and pumping too if you like. Only the phones of those who are in get them. Nobody else’s can open them, whatever version of the app they have.'),
        asked(state),
        isIn && !state.mayChoose && say(`${state.everyone ? `${EVERYONE_CAN}.` : `Only ${seenBy(state)} see it.`} Who is in is decided on another phone.`),
        state.within === 'OUT' && [say('This phone isn’t in it. If it should be, someone who decides about it can let it in: on their phone, under ', b('Settings'), ', ', b('Sharing'), '.'),
          state.mayChoose && quiet('Or start one of your own. It has nothing to do with theirs.')],
        state.within === 'ALONE' && (state.mayChoose ? quiet('What is already on this phone comes along.') : !app.log.sharing.on ? quiet('The log isn’t shared yet. That comes first, under Settings, Sharing.') : quiet('Only the admin can start it.')),
        state.mayChoose && h('section', { class: 'stack', key: 'who' }, heading('Who sees it'), others().length > 0 && say(everyone ? `${EVERYONE_CAN}. Whoever joins later is let in too.` : `Everyone you choose can see this: ${listed(['you', ...chosen], 6)}.`), who(chosen, everyone),
          !everyone && state.within !== 'OUT' && others().length > 0 && pill(LET_EVERYONE, () => (isIn && state.pumping ? ask('Pumping too?', 'Pumping is kept in here, so everyone in the log would see every pump and the plan as well.', 'Let everyone in', () => letEveryone(true)) : letEveryone(isIn)), { disabled: working }),
          !others().length && quiet('Nobody else has joined the log yet.')),
        isIn && state.mayChoose ? h('section', { class: 'stack', key: 'pumps' }, heading('What others see'), pumps(state))
          : state.pumping && quiet(isIn ? 'Pumping is kept here too.' : 'Pumping is kept there too. If you log a pump, it goes to those who are in.'),
        troubles(state),
        quiet('Whoever unlocks one of those phones sees it too, and what was shared before stays on the phones that have it.'),
        state.code && h('p', { class: 'muted small' }, onThis('This phone’s code: '), h('b', { class: 'keep' }, state.code), onThis('. Someone may ask you for it when this phone is new.'))),
      h('div', { class: 'foot' }, h('div', { class: 'row' }, pill('Back', () => sheet.close(), { disabled: working }),
        state.mayChoose && pill(isIn ? 'Save' : 'Start', () => { if (out.length) takeOut(out); else { picked = chosen; choose(everyone); } }, { main: true, wide: true, disabled: working || !isNew }))),
    ];
  }, { whole: true, onAway: () => !working, onClosed: () => { problem = null; } });
}
