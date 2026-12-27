/** "What to expect" and "When to get help": the words and their order are the Android app's, checked against the NHS pages. Change none of them here. */
import { h } from './dom.js';
import { icon } from './pictures.js';
import { pill } from './bits.js';
import { app, openSheet } from './shell.js';
import { typicalRow } from './typical.js';
import { allGuides, alsoCallAmbulanceIf, askUrgentlyIf, callAmbulanceIf, dateOf, dayOfLife, guideFor, guideNotes, guideSources, guideWords, talkToSomeoneIf } from '../domain.js';

const ROWS = [['feeds', 'Feeds', 'baby', 'feed'], ['wet', 'Wet nappies', 'droplet', 'wet'], ['poos', 'Poos', 'dirty', 'dirty'], ['sleep', 'Sleep', 'moon', 'sleep']];

/** The short version of each, with the whole of it underneath if [inFull]. */
export const guideRows = (guide, day, inFull) => h('div', { class: 'stack loose' },
  ROWS.map(([name, words, picture, tint]) => h('div', { class: 'fact' }, icon(picture, tint), h('div', null, h('p', { class: 'muted small' }, words),
    guide[name].short.replace(/\.$/, '').split('. ').map((line) => h('p', { class: 'strong' }, line)), inFull && guide[name].short !== guide[name].full && h('p', { class: 'muted' }, guide[name].full)))),
  guideNotes(guide, day).map((it) => h('p', { class: 'small' }, it)));

/** [helpFirst] opens with the whole of "When to get help" showing. */
export function openGuide(helpFirst = false) {
  // Closed unless asked for, so whoever came to read about nappies isn't met by a list of emergencies.
  const open = new Set(helpFirst ? ['help'] : []);
  const fold = (key, title, about, inside) => h('section', { class: 'fold' },
    h('button', { 'aria-expanded': String(open.has(key)), onclick: () => { if (!open.delete(key)) open.add(key); sheet.draw(); } },
      h('span', null, h('span', { class: 'title line' }, title), about && !open.has(key) && h('span', { class: 'muted' }, about)), icon('chevron-right', 'muted', open.has(key) ? 'turned' : '')),
    open.has(key) && h('div', null, inside()));
  const sheet = openSheet('What to expect', () => {
    const { baby } = app.log;
    const today = dateOf(Date.now());
    const guide = guideFor(baby, today);
    const day = dayOfLife(baby, today);
    return [h('div', { class: 'body' },
      h('h1', { class: 'large-title' }, 'What to expect'),
      fold('help', 'When to get help', 'What to look for, and who to call.', help),
      typicalRow(),
      h('p', { class: 'muted' }, guideWords.rough),
      guide && [h('h2', { class: 'title' }, `${guide.age} (now)`), guideRows(guide, day, true)],
      h('h2', { class: 'title' }, guide ? 'Other ages' : 'Every age'),
      h('div', { class: 'stack' }, allGuides.filter((it) => it !== guide).map((it) => fold(it.age, it.age, null, () => guideRows(it, day, true)))),
      h('div', { class: 'stack' }, h('h2', { class: 'title' }, 'Read more on the NHS website'), h('p', { class: 'muted small' }, guideWords.checked),
        Object.values(guideSources).map((it) => away(it.title, it.url, `Page last reviewed ${it.reviewed}`)), h('p', { class: 'muted small' }, guideWords.licence), away('Open Government Licence v3.0', guideWords.licenceUrl))),
      h('div', { class: 'foot' }, pill('Close', () => sheet.close(), { icon: 'x' }))];
  }, { whole: true });
  // Its small print is only legible in Ember to eyes that are used to the dark, and it may matter.
  sheet.dialog.classList.add('legible');
}

export const away = (title, url, about) => h('a', { class: 'away', href: url, target: '_blank', rel: 'noopener noreferrer' }, h('span', null, title, about && h('small', { class: 'muted small' }, about)), icon('external-link', 'muted', 'small'));
const call = (number, name = number) => h('a', { class: 'pill', href: `tel:${number.replaceAll(' ', '')}` }, `Call ${name}`);
const reasons = (title, list) => h('div', { class: 'stack' }, h('h3', null, title), h('ul', { class: 'reasons' }, list.map((it) => h('li', null, it))));

const help = () => [
  h('p', null, guideWords.instincts),
  reasons(guideWords.ambulance, callAmbulanceIf), away(guideWords.credit, guideSources.URGENT.url), reasons(guideWords.alsoAmbulance, alsoCallAmbulanceIf), call('999'),
  reasons(guideWords.urgent, askUrgentlyIf), h('p', null, guideWords.worried), call('111', 'NHS 111'),
  reasons(guideWords.talk, talkToSomeoneIf), h('p', null, guideWords.helpline), call('0300 100 0212'),
];
