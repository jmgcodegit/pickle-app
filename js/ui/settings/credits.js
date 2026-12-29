/** What the app is made with, and how it works inside, for whoever wants to know. Nobody needs it to use the app. */
import { h } from '../dom.js';
import { icon } from '../pictures.js';
import { pill } from '../bits.js';
import { openSheet } from '../shell.js';
import { isPhone, onThis } from '../device.js';

const PARTS = [
  ['Atkinson Hyperlegible Next', 'Lettering. SIL Open Font License 1.1', 'licences/licence_atkinson.txt'],
  ['Lucide', 'Icons. ISC License', 'licences/licence_lucide.txt'],
  ['jsQR', 'Reads the invite code. Apache License 2.0', 'licences/licence_jsqr.txt'],
  ['Tesseract', 'Reads the words on a box, on this phone. Apache License 2.0', 'licences/licence_tesseract.txt'],
];
const GOVERNMENT_LICENCE = 'https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/';
const SLEEP_STUDY = 'https://pmc.ncbi.nlm.nih.gov/articles/PMC12075199/';
const NOTES = [
  ['The log', 'It is kept in a database that belongs to this page, on this phone. There are no adverts and there is no tracking.'],
  ['Backups', 'A backup is a JSON file with the whole log, readable by anyone who has it.'],
  ['Sharing', 'The two phones pass the log to each other through a Firebase Realtime Database of your own, which Google runs. Everything is encrypted on the phone first (AES-256-GCM), and only your phones have the key. Google can see how much is sent and when, not what it is.'],
  [isPhone ? 'What the iPhone version can’t do' : 'What this version can’t do', 'It has no widgets and no timer on the lock screen. A timer goes on counting while Pickle is closed, but nothing will tell you so.'],
];

const outside = (title, about, address) => h('a', { class: 'away', href: address, target: '_blank', rel: 'noopener noreferrer' }, h('span', null, title, about && h('span', { class: 'muted small line' }, about)), icon('external-link', 'muted', 'small'));

export function openCredits() {
  openSheet('Licences and credits', (sheet) => [
    h('div', { class: 'body credits' }, h('h1', { class: 'large-title' }, 'Licences and credits'),
      h('section', { class: 'group' }, h('h2', null, 'Made with'), h('div', null, PARTS.map((it) => outside(...it)))),
      h('section', { class: 'group' }, h('h2', null, 'Guidance'),
        h('p', { class: 'muted small' }, 'The guidance is based on the NHS website (nhs.uk), used under the Open Government Licence. This app is not made, checked or endorsed by the NHS.'),
        outside('Open Government Licence v3.0', null, GOVERNMENT_LICENCE),
        h('p', { class: 'muted small' }, 'The figures for the longest stretch of sleep are from a review of 35 studies. Three of its four authors worked for Happiest Baby, a company that sells baby sleep products.'),
        outside('Maturation of infant sleep during the first 6 months of life', 'Gilchrist and others, 2025', SLEEP_STUDY)),
      h('section', { class: 'group' }, h('h2', null, 'How it works'), NOTES.map(([title, text]) => h('div', null, h('p', null, title), h('p', { class: 'muted small' }, onThis(text)))))),
    h('div', { class: 'foot' }, pill('Close', () => sheet.close(), { icon: 'x' })),
  ], { whole: true });
}
