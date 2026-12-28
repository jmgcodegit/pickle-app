/** In a browser the page mainly says how to make it an app: on Apple's devices only that keeps its log for good. */
import { h } from './dom.js';
import { elephant, icon } from './pictures.js';
import { pill } from './bits.js';
import { browser, device, isMac } from './device.js';

const isPhone = device === 'iPhone';

export const onHomeScreen = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;

const key = (...inside) => h('span', { class: 'key' }, inside);

/** The two buttons as Safari draws them: three lines for the page menu, and an arrow leaving a box for Share. */
const menu = () => h('svg', { class: 'icon', viewBox: '0 0 24 24', role: 'img', 'aria-label': 'three lines' }, h('path', { d: 'M4 6h16M4 12h16M4 18h10' }));
const shareBox = () => h('svg', { class: 'icon', viewBox: '0 0 24 24', role: 'img', 'aria-label': 'a box with an arrow pointing up' }, h('path', { d: 'M12 15V3M8 6.5 12 3l4 3.5M8 10H6v11h12V10h-2' }));

export const installPage = (onHere) => (isPhone ? onPhone : elsewhere)(onHere);

/** As it always was, on an iPhone. */
const onPhone = (onHere) => [
  h('div', { class: 'middle-art' }, elephant('awake', 'large')),
  h('h1', { class: 'large-title centred' }, 'Put Pickle on your Home Screen'),
  h('p', { class: 'muted centred' }, 'From there it opens like any other app, works without a connection, and keeps your log safe. It takes half a minute.'),
  h('ol', { class: 'steps card' },
    step('Tap ', key(menu()), ' beside the web address, then ', h('b', null, 'Share'), '.', h('span', { class: 'muted small line' }, 'If you can see ', key(shareBox()), ' at the bottom, tap that instead.')),
    step('Scroll down and tap ', h('b', null, 'Add to Home Screen'), '.', h('span', { class: 'muted small line' }, 'Not there? Tap Edit Actions at the very bottom of the list, and add it.')),
    step('Leave ', h('b', null, 'Open as Web App'), ' switched on, and tap ', h('b', null, 'Add'), '.'),
    step('Open Pickle from the Home Screen. ', h('span', { class: 'muted' }, 'If you were sent an invite, that’s where to paste it, or to scan the code.'))),
  h('p', { class: 'muted small centred' }, 'No Share button? This may have opened inside another app. Open the link in Safari.'),
  h('div', { class: 'foot' }, h('a', { class: 'pill', href: './?pretend' }, 'Have a look round first'),
    pill('Use it here in the browser instead', onHere, { quiet: true }),
    h('p', { class: 'muted tiny centred' }, 'Safari may clear a page’s log after a week without a visit, and what you add here doesn’t move to the Home Screen by itself.')),
];

/** What Chrome and Edge offer to do themselves, once they have found that this can be an app. */
let offered = null;
export function listenForInstall(redraw) {
  addEventListener('beforeinstallprompt', (event) => { event.preventDefault(); offered = event; redraw(); });
  addEventListener('appinstalled', () => { offered = null; redraw(); });
}
const install = () => { const it = offered; offered = null; it.prompt(); };

const WHY = 'Then it has a window and an icon of its own, and opens without a connection.';
const kept = (words) => h('p', { class: 'muted tiny centred' }, words);
const b = (words) => h('b', null, words);
const small = (...words) => h('span', { class: 'muted small line' }, words);
const INVITED = 'If you were sent an invite, that’s where to paste it.';

/** For each: { title, steps, below }. The names of the menus are those of Apple's and Google's help pages in December 2026; for Edge its icon is from Microsoft's, and the way through the menu from others' guides. */
function how() {
  if (device === 'iPad') return {
    title: 'Put Pickle on your Home Screen',
    steps: [step('In Safari, tap ', key(shareBox()), ' at the top.'), step('Tap ', b('View More'), ', then ', b('Add to Home Screen'), '.'),
      step('Leave ', b('Open as Web App'), ' switched on, and tap ', b('Add'), '.'), step('Open Pickle from the Home Screen. ', h('span', { class: 'muted' }, 'If you were sent an invite, that’s where to paste it, or to scan the code.'))],
    below: 'Safari may clear a page’s log after a week without a visit, and what you add here doesn’t move to the Home Screen by itself.',
  };
  if (device === 'Android') return {
    title: 'Put Pickle on your Home screen',
    steps: [step('Tap the three dots beside the web address.'), step('Tap ', b('Add to Home screen'), ' or ', b('Install app'), ', then ', b('Install'), '.'), step('Open Pickle from the Home screen.')],
    below: 'On Android there’s also an app of its own, with widgets and reminders. It comes from a phone that has it: there, open Settings, then Sharing, tap Invite someone, then Send the app.',
  };
  if (isMac && browser === 'safari') return {
    title: 'Put Pickle in your Dock',
    steps: [step('In the menu bar at the top, choose ', b('File'), ', then ', b('Add to Dock'), '.', small('Not there? It needs macOS Sonoma 14 or later. Chrome and Edge can install it too.')), step('Click ', b('Add'), '.'),
      step('Open Pickle from the Dock. ', h('span', { class: 'muted' }, INVITED))],
    below: 'Safari may clear a page’s log after a week without a visit, and what you add here doesn’t move to the Dock by itself.',
  };
  if (browser === 'chrome') return {
    title: 'Install Pickle',
    steps: [step('Click ', b('Install'), ' at the right of the address bar.', small('Not there? Click the three dots at the top right, then ', b('Cast, save and share'), ', then ', b('Install page as app'), '.')), step('Click ', b('Install'), ' once more. Pickle opens in its own window.')],
  };
  if (browser === 'edge') return {
    title: 'Install Pickle',
    steps: [step('Click ', b('App available'), ' at the right of the address bar.', small('Not there? Click the three dots at the top right, then ', b('More tools'), ', ', b('Apps'), ', and ', b('Install this site as an app'), '.')), step('Click ', b('Install'), '. Pickle opens in its own window.')],
  };
  return { title: 'Pickle', steps: [], below: `This browser may not be able to install it. ${isMac ? 'Safari, Chrome or Edge' : 'Chrome or Edge'} can. You can also use it here: the log stays in this browser until you clear its data.` };
}

/** An iPad, a computer, or an Android browser. */
function elsewhere(onHere) {
  const { title, steps, below } = how();
  return [
    h('div', { class: 'middle-art' }, elephant('awake', 'large')),
    h('h1', { class: 'large-title centred' }, title),
    h('p', { class: 'muted centred' }, `A calm log of a newborn’s feeds, sleep and nappies. ${steps.length ? WHY : ''}`),
    offered ? pill(device === 'Android' ? 'Install Pickle' : 'Install Pickle on this computer', install, { icon: 'download', main: true }) : steps.length > 0 && h('ol', { class: 'steps card' }, steps),
    h('div', { class: 'foot' }, h('a', { class: 'pill', href: './?pretend' }, 'Have a look round first'), pill('Use it here in the browser instead', onHere, { quiet: true }), below && kept(below)),
  ];
}

const step = (...inside) => h('li', null, h('div', null, inside));
