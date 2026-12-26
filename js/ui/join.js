/** Joining the partner's log: from Settings, or as the first thing ever done. */
import { h } from './dom.js';
import { elephant } from './pictures.js';
import { pill } from './bits.js';
import { app, openSheet, tell } from './shell.js';
import { watchForCode } from './camera.js';

/** The first opening from the Home Screen. */
export function firstOpening(onDone) {
  const begin = () => openJoin(onDone);
  return [
    h('div', { class: 'middle-art' }, elephant('awake', 'large')),
    h('h1', { class: 'large-title centred' }, 'Hello'),
    h('p', { class: 'muted centred' }, 'A calm log of feeds, sleep and nappies. If your partner already has one, join it, and you’ll both see everything as it happens.'),
    h('div', { class: 'foot' }, pill('Join your partner', begin, { icon: 'users-round', main: true }), pill('Start without sharing', onDone), h('p', { class: 'muted small centred' }, 'You can join later, under Settings. Nothing is lost.')),
  ];
}

export function openJoin(onJoined = () => {}) {
  let name = app.log.me?.name ?? '';
  let invite = '';
  let problem = null;
  let working = false;
  let camera = null;

  const stopCamera = () => { camera?.stop(); camera = null; };
  const redraw = () => sheet.dialog.open && sheet.draw();

  async function paste() {
    try {
      invite = await navigator.clipboard.readText();
      problem = null;
    } catch {
      problem = 'Hold your finger on the box above, then tap Paste.';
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
      const answer = await app.log.join(invite, name.trim()).catch(() => ({ ok: false, message: 'Something went wrong while joining. Try again.' }));
      working = false;
      if (answer.ok) {
        sheet.close();
        onJoined();
        return void tell('You’ve joined. What either of you adds now shows on both phones.');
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
      h('p', { class: 'muted' }, 'On your partner’s phone, open Settings, then Sharing, and tap Show the invite. Point this phone at it.'),
      camera.problem ? h('p', { class: 'problem', role: 'alert' }, camera.problem) : h('div', { class: 'camera', key: 'camera' }, camera.video),
      problem && h('p', { class: 'problem', role: 'alert' }, problem)),
    h('div', { class: 'foot' }, pill('Back', () => { stopCamera(); problem = null; redraw(); })),
  ];

  const sheet = openSheet('Join your partner', () => (camera ? scanning() : [
    h('div', { class: 'body' }, h('h1', { class: 'large-title' }, 'Join your partner'),
      h('label', { class: 'labelled', key: 'name' }, h('span', null, 'What will your baby call you?'),
        h('input', { class: 'field', value: name, placeholder: 'Mum', autocapitalize: 'words', autocomplete: 'off', enterkeyhint: 'next', oninput: (e) => { name = e.target.value; redraw(); }, onkeydown: (e) => e.key === 'Enter' && e.target.blur() })),
      h('label', { class: 'labelled', key: 'invite' }, h('span', null, 'The invite: copy the whole message your partner sent'),
        h('textarea', { class: 'field', rows: 3, autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', placeholder: 'Paste it here', value: invite, oninput: (e) => { invite = e.target.value; problem = null; redraw(); } })),
      h('div', { class: 'row' }, pill('Paste', paste, { icon: 'clipboard-paste' }), pill('Scan the code', scan, { icon: 'qr-code' })),
      problem && h('p', { class: 'problem', role: 'alert' }, problem),
      h('p', { class: 'muted small' }, 'Anything already logged on this phone is added to it. Nothing is lost.')),
    h('div', { class: 'foot' }, h('div', { class: 'row' }, pill('Close', () => sheet.close()), pill(working ? 'Joining' : 'Join', join, { main: true, wide: true, disabled: working || !invite.trim() }))),
  ]), { whole: true, onAway: () => !working, onClosed: stopCamera });
}
