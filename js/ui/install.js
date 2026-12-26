/** In Safari the page mainly says how to put Pickle on the Home Screen: only there does it keep its log for good. */
import { h } from './dom.js';
import { elephant, icon } from './pictures.js';
import { pill } from './bits.js';

const isPhone = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

export const onHomeScreen = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;

const key = (...inside) => h('span', { class: 'key' }, inside);

/** The two buttons as Safari draws them: three lines for the page menu, and an arrow leaving a box for Share. */
const menu = () => h('svg', { class: 'icon', viewBox: '0 0 24 24', role: 'img', 'aria-label': 'three lines' }, h('path', { d: 'M4 6h16M4 12h16M4 18h10' }));
const shareBox = () => h('svg', { class: 'icon', viewBox: '0 0 24 24', role: 'img', 'aria-label': 'a box with an arrow pointing up' }, h('path', { d: 'M12 15V3M8 6.5 12 3l4 3.5M8 10H6v11h12V10h-2' }));

export const installPage = (onHere) => [
  h('div', { class: 'middle-art' }, elephant('awake', 'large')),
  h('h1', { class: 'large-title centred' }, isPhone ? 'Put Pickle on your Home Screen' : 'Pickle'),
  h('p', { class: 'muted centred' }, isPhone ? 'From there it opens like any other app, works without a connection, and keeps your log safe. It takes half a minute.'
    : 'A calm log of a newborn’s feeds, sleep and nappies, made to be used from an iPhone’s Home Screen. Open this page in Safari on the iPhone.'),
  isPhone && h('ol', { class: 'steps card' },
    step('Tap ', key(menu()), ' beside the web address, then ', h('b', null, 'Share'), '.', h('span', { class: 'muted small line' }, 'If you can see ', key(shareBox()), ' at the bottom, tap that instead.')),
    step('Scroll down and tap ', h('b', null, 'Add to Home Screen'), '.', h('span', { class: 'muted small line' }, 'Not there? Tap Edit Actions at the very bottom of the list, and add it.')),
    step('Leave ', h('b', null, 'Open as Web App'), ' switched on, and tap ', h('b', null, 'Add'), '.'),
    step('Open Pickle from the Home Screen. ', h('span', { class: 'muted' }, 'If your partner sent you an invite, that’s where to paste it, or to scan the code.'))),
  isPhone && h('p', { class: 'muted small centred' }, 'No Share button? This may have opened inside another app. Open the link in Safari.'),
  h('div', { class: 'foot' }, h('a', { class: 'pill', href: './?pretend' }, 'Have a look round first'),
    pill(isPhone ? 'Use it here in the browser instead' : 'Use it in this browser', onHere, { quiet: true }),
    isPhone && h('p', { class: 'muted tiny centred' }, 'Safari may clear a page’s log after a week without a visit, and what you add here doesn’t move to the Home Screen by itself.')),
];

const step = (...inside) => h('li', null, h('div', null, inside));
