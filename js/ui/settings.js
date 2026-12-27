import { h } from './dom.js';
import { icon } from './pictures.js';
import { choices, pill } from './bits.js';
import { app, ask, refresh, tell } from './shell.js';
import { markBadge, marks } from './marks.js';
import { sharingWords } from './sharing.js';
import { openGuide } from './guide.js';
import { openJoin } from './join.js';
import { hasKindWords, openComfort, setKindWords } from './comfort.js';
import { pageTitle } from '../comfort.js';
import { setTracksSleep, tracksSleep } from './prefs.js';
import { GAPS, gapMinutes, setGap } from './gap.js';
import { NotSaved } from '../log.js';
import { dateOf, dayOfLife } from '../domain.js';

const COLOURS = [['night', 'Night'], ['ember', 'Ember'], ['day', 'Day']];
const LICENCES = [['jsQR, which reads the code', 'licences/licence_jsqr.txt'], ['Atkinson Hyperlegible Next, the letters', 'licences/licence_atkinson.txt'], ['Lucide, the icons', 'licences/licence_lucide.txt']];

export const settings = { class: 'padded', view };

const trouble = (error, words) => tell(error instanceof NotSaved ? error.message : words, { trouble: true });
const store = (work) => work.then(refresh, (error) => trouble(error, 'That couldn’t be saved. Please try again.'));

function view() {
  const { log } = app;
  const { baby, me, sharing } = log;
  const now = Date.now();
  const day = dayOfLife(baby, dateOf(now));
  const [picture, state, about] = sharingWords(sharing);
  const { everyone } = marks(log);
  return [
    h('h1', { class: 'large-title' }, 'Settings'),
    h('section', { class: 'group', key: 'baby' }, h('h2', null, 'Baby'),
      field('Name', { value: baby.name, autocapitalize: 'words', autocomplete: 'off', onchange: (e) => store(log.setBaby({ name: e.target.value.trim() })) }),
      field('Born', { type: 'date', value: baby.born ?? '', max: dateOf(now), onchange: (e) => store(log.setBaby({ born: e.target.value || null })) }),
      day !== null && day < 28 && h('p', { class: 'muted small' }, `Today is day ${day}. The day of birth is day 0.`),
      pill('What to expect', () => openGuide(), { icon: 'baby' })),
    h('section', { class: 'group', key: 'feeds' }, h('h2', null, 'Feeds'), h('p', null, 'Expect a feed every'),
      choices('Expect a feed every', GAPS, gapMinutes(), (minutes) => { setGap(minutes); refresh(); }, { wrap: true }),
      h('p', { class: 'muted small' }, 'Only for the line on the first screen. This version can’t remind you.')),
    h('section', { class: 'group', key: 'sleep' }, h('h2', null, 'Sleep'), choices('Track sleep', [[false, 'Off'], [true, 'Track sleep']], tracksSleep(), (on) => { setTracksSleep(on); refresh(); }),
      h('p', { class: 'muted small' }, 'Off keeps the screens to feeds and nappies. Sleep that is already in the log stays there, and comes back when you turn this on.')),
    h('section', { class: 'group', key: 'kind' }, h('h2', null, 'Kind words'), choices('Kind words', [[false, 'Off'], [true, 'Kind words']], hasKindWords(), (on) => { setKindWords(on); refresh(); }),
      h('p', { class: 'muted small' }, 'A few words on the first screen, when there’s room for them. Nothing about them leaves this phone.'),
      pill(pageTitle, () => openComfort())),
    h('section', { class: 'group', key: 'sharing' }, h('h2', null, 'Sharing'),
      h('div', { class: 'state', role: 'status' }, icon(picture, sharing.state === 'live' ? 'wet' : 'muted'), h('div', null, h('p', { class: 'strong' }, state), h('p', { class: 'muted small' }, about))),
      sharing.on && everyone.length > 0 && h('p', { class: 'small' }, everyone.map((it, i) => [i > 0 && ' and ', markBadge(it, false), ` ${it.name}${it.isMe ? ' (this phone)' : ''}`])),
      field('What your baby will call you', { value: me?.name ?? '', autocapitalize: 'words', autocomplete: 'off', placeholder: 'Mum', onchange: (e) => e.target.value.trim() && store(log.setMyName(e.target.value.trim())) }),
      sharing.on ? pill('Stop sharing', stop, { quiet: true }) : [h('p', { class: 'muted small' }, 'One log on both your phones. Either of you can add to it, and a small letter shows who did.'), pill('Join your partner', () => openJoin(), { icon: 'users-round' })]),
    h('section', { class: 'group', key: 'colours' }, h('h2', null, 'Colours'),
      choices('Colours', COLOURS, document.documentElement.dataset.colours ?? 'night', paint),
      h('p', { class: 'muted small' }, 'Ember is the dimmest, for eyes that are used to the dark.')),
    h('section', { class: 'group', key: 'backup' }, h('h2', null, 'Your data'),
      h('p', { class: 'muted small' }, 'A copy of the whole log as a file, to keep in Files or send to yourself. The Android app can read it.'),
      pill('Save a backup', backUp, { icon: 'download' })),
    h('section', { class: 'group', key: 'missing' }, h('h2', null, 'What this version can’t do'),
      h('p', { class: 'muted small' }, 'No reminders, no widgets, and no timer on the lock screen. A timer goes on counting while Pickle is closed, but nothing will tell you so. The reminders come from the Android phone.')),
    h('section', { class: 'group', key: 'about' }, h('h2', null, 'About'),
      h('p', { class: 'muted small' }, 'Pickle keeps its log on this phone. If you share it, it is locked before it is sent, and only your phones have the key. Deleting Pickle from the Home Screen deletes the log on this phone.'),
      h('div', null, LICENCES.map(([words, file]) => h('a', { class: 'away', href: file, target: '_blank' }, h('span', { class: 'muted small' }, words), icon('external-link', 'muted', 'small'))))),
  ];
}

const field = (words, props) => h('label', { class: 'labelled', key: words }, h('span', null, words),
  h('input', { class: 'field', enterkeyhint: 'done', onkeydown: (e) => e.key === 'Enter' && e.target.blur(), ...props }));

function paint(colours) {
  if (colours === 'night') delete document.documentElement.dataset.colours;
  else document.documentElement.dataset.colours = colours;
  try { localStorage.setItem('pickle-colours', colours === 'night' ? '' : colours); } catch { /* Until the app is closed, then. */ }
  refresh();
}

const stop = () => ask('Stop sharing on this phone?', 'The whole log stays on this phone, and on your partner’s. From then on, neither sees what the other adds. To share again, you’ll need the invite.', 'Stop sharing', () => store(app.log.leave()));

async function backUp() {
  try {
    const { name, text } = await app.log.backup();
    const file = ['application/json', 'text/plain'].map((type) => new File([text], name, { type })).find((it) => navigator.canShare?.({ files: [it] }));
    if (file) return void (await navigator.share({ files: [file] }));
    const link = h('a', { href: URL.createObjectURL(new Blob([text], { type: 'application/json' })), download: name });
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
  } catch (error) {
    if (error.name !== 'AbortError') trouble(error, 'The backup couldn’t be saved. Please try again.');
  }
}
