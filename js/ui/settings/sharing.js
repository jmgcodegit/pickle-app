import { h } from '../dom.js';
import { icon } from '../pictures.js';
import { pill } from '../bits.js';
import { app, ask } from '../shell.js';
import { markBadge, marks } from '../marks.js';
import { listed } from '../../people.js';
import { sharingWords } from '../sharing.js';
import { openJoin } from '../join.js';
import { askName, openInvite, openMove, personRow, waitingFor } from '../people.js';
import { category, field, line, quiet } from './category.js';
import { store } from './saving.js';
import { stopSharing } from '../../push.js';
import { managers, mayManage } from '../may.js';

/** [names] are the others'. */
export function sharingLine({ on, state, message, waiting }, names) {
  if (!on) return line('Not shared');
  if (state === 'trouble' || message) return line('Sharing needs a look', true);
  const how = state === 'offline' ? 'offline just now' : state !== 'live' ? 'connecting' : waiting ? 'sending' : 'up to date';
  return line(names.length ? `With ${listed(names)}, ${how}` : `Nobody else has joined yet, ${how}`);
}

const stop = () => ask('Stop sharing on this phone?', 'The whole log stays on this phone, and on the others. From then on you don’t see what they add, and they don’t see what you add. To share again, you’ll need the invite.', 'Stop sharing', () => store(stopSharing(app.log)));

export function sharingSettings() {
  const { log } = app;
  const { me, sharing } = log;
  const { everyone, awaited } = marks(log);
  const others = everyone.filter((it) => !it.isMe).map((it) => it.name);
  return category('sharing', 'Sharing', 'users-round', sharingLine(sharing, others), () => {
    const name = field('What your baby will call you', { value: me?.name ?? '', autocapitalize: 'words', autocomplete: 'off', placeholder: 'Mum', onchange: (e) => e.target.value.trim() && store(log.setMyName(e.target.value.trim()).then(askName)) });
    if (!sharing.on) return [name, quiet('One log on all your phones. Everyone in it sees what anyone adds.'), pill('Join a shared log', () => openJoin(), { icon: 'users-round' })];
    const [picture, state, about] = sharingWords(sharing, others.length);
    return [
      h('div', { class: 'state', role: 'status' }, icon(picture, sharing.state === 'live' ? 'wet' : 'muted'), h('div', null, h('p', { class: 'strong' }, state), quiet(about),
        sharing.state === 'live' && sharing.message && h('p', { class: 'small' }, sharing.message))),
      !mayManage() && h('p', { class: 'small' }, `You can add anything, and change what you added. Only ${managers()} can change everything.`),
      everyone.length > 0 && h('div', { class: 'people' }, everyone.map((it) => personRow(it, markBadge(it, false), mayManage()))),
      awaited.length > 0 && h('p', { class: 'small' }, waitingFor(awaited)),
      mayManage() && pill('Invite someone', openInvite, { icon: 'qr-code' }),
      name,
      h('div', { class: 'quietly' }, pill('Scan a new invite', () => openJoin(undefined, true), { quiet: true }), mayManage() && pill('Change who can see the log', openMove, { quiet: true }), pill('Stop sharing', stop, { quiet: true })),
    ];
  });
}
