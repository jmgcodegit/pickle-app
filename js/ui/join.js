/** Joining a shared log: from Settings, or as the first thing ever done. */
import { h } from './dom.js';
import { elephant } from './pictures.js';
import { pill } from './bits.js';
import { app, openSheet, tell } from './shell.js';
import { watchForCode } from './camera.js';
import { justJoined } from './people.js';
import { device, isMac, onThis } from './device.js';

/** Its camera looks at whoever sits there, so a code has to be held up to it: possible, but pasting is easier. */
const isComputer = device === 'computer';

/** The first opening from the Home Screen. */
export function firstOpening(onDone) {
  const begin = () => openJoin(onDone);
  return [
    h('div', { class: 'middle-art' }, elephant('awake', 'large')),
    h('h1', { class: 'large-title centred' }, 'Hello'),
    h('p', { class: 'muted centred' }, 'A calm log of feeds, sleep and nappies. If someone in the family already has one, join it, and you’ll all see everything as it happens.'),
    h('div', { class: 'foot' }, pill('Join a shared log', begin, { icon: 'users-round', main: true }), pill('Start without sharing', onDone), h('p', { class: 'muted small centred' }, 'You can join later, under Settings, then Sharing. Nothing is lost.')),
  ];
}

/** [again]: while sharing already, for a log that has moved to a new place. */
export function openJoin(onJoined = () => {}, again = false) {
  let name = app.log.me?.name ?? '';
  let invite = '';
  let problem = null;
  let working = false;
  let camera = null;
  const title = again ? 'Scan a new invite' : 'Join a shared log';

  const stopCamera = () => { camera?.stop(); camera = null; };
  const redraw = () => sheet.dialog.open && sheet.draw();

  async function paste() {
    try {
      invite = await navigator.clipboard.readText();
      problem = null;
    } catch {
      problem = isComputer ? `Click in the box above, then press ${isMac ? '⌘V' : 'Ctrl+V'}.` : 'Hold your finger on the box above, then tap Paste.';
    }
    redraw();
  }

  async function join() {
    if (working) return;
    document.activeElement?.blur();
    problem = null;
    if (!name.trim()) problem = 'First, what will your baby call you? A small letter will show who added what.';
    else {
      working = true;
      redraw();
      const { helper } = await app.log.readInvite(invite);
      const answer = await app.log.join(invite, name.trim()).catch(() => ({ ok: false, message: 'Something went wrong while joining. Try again.' }));
      working = false;
      if (answer.ok) {
        sheet.close();
        justJoined();
        onJoined();
        return void tell(helper ? 'You’ve joined. You can add anything, and change what you added yourself.' : 'You’ve joined. What anyone adds now shows on every phone.'.replace('every phone', onThis('every phone')));
      }
      problem = answer.message;
    }
    redraw();
  }

  function scan() {
    document.activeElement?.blur();
    problem = null;
    camera = watchForCode({
      onChange: redraw,
      async onCode(text) {
        const answer = await app.log.readInvite(text);
        if (!camera) return true;
        if (!answer.ok) { problem = answer.message; redraw(); return false; }
        stopCamera();
        invite = text;
        redraw();
        if (name.trim()) join();
        return true;
      },
    });
    redraw();
  }

  const scanning = () => [
    h('div', { class: 'body' }, h('h1', { class: 'large-title' }, 'Scan the code'),
      h('p', { class: 'muted' }, 'On a phone that already has the log, open Settings, then Sharing, and tap Invite someone. ', isComputer ? 'Hold it up to this computer’s camera, with the code towards it.' : onThis('Point this phone at the code.')),
      camera.problem ? h('p', { class: 'problem', role: 'alert' }, camera.problem) : h('div', { class: 'camera', key: 'camera' }, camera.video),
      problem && h('p', { class: 'problem', role: 'alert' }, problem)),
    h('div', { class: 'foot' }, pill('Back', () => { stopCamera(); problem = null; redraw(); })),
  ];

  const sheet = openSheet(title, () => (camera ? scanning() : [
    h('div', { class: 'body' }, h('h1', { class: 'large-title' }, title),
      again && h('p', { class: 'muted' }, 'This is for when someone has changed who can see the log.'),
      h('label', { class: 'labelled', key: 'name' }, h('span', null, 'What will your baby call you?'),
        h('input', { class: 'field', value: name, placeholder: 'Mum', autocapitalize: 'words', autocomplete: 'off', enterkeyhint: 'next', oninput: (e) => { name = e.target.value; redraw(); }, onkeydown: (e) => e.key === 'Enter' && e.target.blur() })),
      h('label', { class: 'labelled', key: 'invite' }, h('span', null, 'The invite: copy the whole message you were sent'),
        h('textarea', { class: 'field', rows: 3, autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', placeholder: 'Paste it here', value: invite, oninput: (e) => { invite = e.target.value; problem = null; redraw(); } })),
      isComputer ? h('div', { class: 'stack' }, pill('Paste the invite', paste, { icon: 'clipboard-paste', main: !invite.trim() }), pill('Scan the code with the camera', scan, { icon: 'qr-code', quiet: true }),
        h('p', { class: 'muted small' }, 'On the phone that has the log, open Settings, then Sharing. Tap Invite someone, Show the code, then Send as text instead, and send it to yourself.'))
        : h('div', { class: 'row' }, pill('Paste', paste, { icon: 'clipboard-paste' }), pill('Scan the code', scan, { icon: 'qr-code' })),
      problem && h('p', { class: 'problem', role: 'alert' }, problem),
      h('p', { class: 'muted small' }, onThis(again ? 'Everything on this phone comes along. Nothing is lost.' : 'Anything already logged on this phone is added to it. Nothing is lost.'))),
    h('div', { class: 'foot' }, h('div', { class: 'row' }, pill('Close', () => sheet.close()), pill(working ? 'Joining' : 'Join', join, { main: true, wide: true, disabled: working || !invite.trim() }))),
  ]), { whole: true, saves: true, onAway: () => !working, onClosed: stopCamera });
}
