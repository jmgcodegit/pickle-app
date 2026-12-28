/** "For the midwife": a white page to hold up, print or share as text, and questions to tick off while someone is here. The numbers and words are in js/midwife.js. */
import { h } from './dom.js';
import { icon } from './pictures.js';
import { choices, pill } from './bits.js';
import { app, openSheet } from './shell.js';
import { tracksSleep } from './prefs.js';
import { notices } from './notice.js';
import { openQuestionList, questionRows } from './questions.js';
import { device, isMac, onThis } from './device.js';
import { MINUTE, clock, perform } from '../domain.js';
import { VISITORS, newVisit, visitStart } from '../marked.js';
import { CAUTION, WHOLE_DAYS, firstPeriod, midwifePage, midwifeText, periodsFor } from '../midwife.js';

/** How long printing may take to begin. A Home Screen app on iOS 27.0 to 27.2 does nothing at all, without a word (bugs.webkit.org/show_bug.cgi?id=327504). */
const PRINTS_WITHIN = 1500;

export function openMidwife() {
  // The page stays about the same days while it is open, whoever is noted down meanwhile.
  const start = visitStart(app.log.entries, app.log.baby, Date.now());
  const periods = periodsFor(start);
  let period = firstPeriod(start);
  let known = null;
  const notice = notices(() => sheet.draw());
  const rows = questionRows(notice, () => sheet.draw());

  /** Counted again only when something in it can have changed. */
  function page() {
    const now = Date.now();
    const { entries, baby } = app.log;
    const about = [entries, baby.name, baby.born, tracksSleep(), period, Math.floor(now / MINUTE)];
    if (!known?.about.every((it, i) => it === about[i])) known = { about, page: midwifePage(entries, { now, baby, sleep: tracksSleep(), period, start }) };
    return known.page;
  }
  const text = () => midwifeText(page(), tracksSleep());

  async function share() {
    try { await navigator.share({ text: text() }); } catch (error) { if (error.name !== 'AbortError') notice.say('Sharing didn’t open.', { trouble: true, offer: ['Copy', copy] }); }
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(text());
      notice.say('Copied. Paste it into a message.');
    } catch { notice.say('That couldn’t be copied.', { trouble: true }); }
  }

  /** What is printed stands in the page itself, because only the first sheet of paper of something on top of it would come out. */
  function layOut() {
    document.getElementById('paper')?.remove();
    document.body.append(h('div', { id: 'paper', class: 'midwife' }, contents(page(), tracksSleep()), forPen(page().questions)));
  }
  let began = false;
  const onPrint = () => { began = true; layOut(); };
  function print() {
    rows.keepAll();
    began = false;
    layOut();
    try { window.print(); } catch { /* The same as when nothing happens. */ }
    setTimeout(() => began || notice.say(device === 'computer' ? `The window for printing didn’t open. Try ${isMac ? '⌘P' : 'Ctrl+P'}.`
      : onThis(`This phone can’t print from here.${navigator.share ? ' Share it as text instead.' : ''} An update to iOS may put this right.`), { trouble: true }), PRINTS_WITHIN);
  }

  const sheet = openSheet('For the midwife', () => {
    const it = page();
    const { now } = rows.split();
    return [
      h('div', { class: 'body midwife' },
        choices('Period', periods.map(({ id, label }) => [id, label]), period, (id) => { period = id; sheet.draw(); }, { wrap: true }),
        contents(it, tracksSleep()),
        h('section', { key: 'questions' }, h('h2', null, 'Questions to ask'), now.length ? rows.list(now) : h('p', { class: 'muted' }, 'None written down.'),
          h('button', { class: 'inline', onclick: () => { rows.keepAll(); openQuestionList(); } }, 'Add a question')),
        h('section', { key: 'here' }, pill('They were here', () => openVisit(notice), { icon: 'stethoscope' }), h('p', { class: 'muted small' }, 'Notes the visit down now. Next time, this page begins there.'))),
      h('div', { class: 'foot' }, notice.view(),
        h('div', { class: 'row' }, pill('Close', () => sheet.away()), pill('Print', print, { quiet: device !== 'computer' }),
          pill(navigator.share ? 'Share as text' : 'Copy as text', navigator.share ? share : copy, { main: true, wide: true }))),
    ];
  }, { whole: true, onAway: () => { rows.keepAll(); return true; }, onClosed: () => { rows.keepAll(); removeEventListener('beforeprint', onPrint); document.getElementById('paper')?.remove(); } });
  sheet.dialog.classList.add('paper');
  addEventListener('beforeprint', onPrint);
}

const PICTURES = { feed: 'baby', wet: 'droplet', dirty: 'dirty' };

/** The same on the screen and on paper. */
const contents = (it, sleep) => [
  h('header', { key: 'top' }, h('h1', null, it.heading), it.born && h('p', null, it.born), h('p', { class: 'strong' }, it.period), h('p', { class: 'muted small' }, CAUTION)),
  h('dl', { class: 'latest', key: 'latest' }, it.latest.map(({ id, label, time, detail }) => h('div', { key: id }, h('dt', null, label), h('dd', null, [time, detail].filter(Boolean).join(' · '))))),
  it.isEmpty ? h('p', { key: 'nothing' }, 'Nothing logged in this time.') : [
    h('div', { class: 'big', key: 'big' }, it.big.map(({ id, value, label, basis }) => h('p', { key: id }, h('b', null, value), h('span', { class: 'label' }, icon(PICTURES[id], id, 'small'), basis ? label.replace(/ a day$/, '') : label), basis && h('span', { class: 'muted small' }, `a day, ${basis}`)))),
    it.parts.map(({ title, lines }) => h('section', { key: title }, h('h2', null, title), h('dl', null, lines.map(([name, value]) => h('div', { key: name }, h('dt', null, name), h('dd', null, value)))))),
    h('section', { key: 'days' }, h('h2', null, 'Day by day'), dayTable(it.days, sleep), h('p', { class: 'muted small' }, WHOLE_DAYS)),
  ],
  it.notes.length > 0 && h('section', { key: 'notes' }, h('h2', null, 'Notes'), h('dl', { class: 'notes' }, it.notes.map(({ id, heading, text }) => h('div', { key: id }, h('dt', null, heading), h('dd', null, text))))),
].flat();

function dayTable(days, sleep) {
  const columns = [['Feeds', 'feeds'], days.some((it) => it.summary.bottleParts > 0) && ['Bottle, ml', 'ml'], ['Wet', 'wet'], ['Dirty', 'dirty'], sleep && ['Sleep', 'sleep']].filter(Boolean);
  return h('table', null,
    h('thead', null, h('tr', null, h('th', { scope: 'col' }, 'Day'), columns.map(([name]) => h('th', { scope: 'col', key: name }, name)))),
    h('tbody', null, days.map((it) => h('tr', { key: it.date }, h('th', { scope: 'row' }, it.name, it.age && h('small', null, it.age)),
      columns.map(([name, value]) => h('td', { key: name }, it[value], value === 'dirty' && it.colours && h('small', null, it.colours)))))));
}

/** On paper: a box to tick and a line to write on. */
const forPen = (questions) => questions.length > 0 && h('section', null, h('h2', null, 'Questions to ask'),
  h('ul', { class: 'for-pen' }, questions.map((it) => h('li', null, h('span', { class: 'box' }), h('div', null, h('p', null, it.text), it.answer ? h('p', { class: 'muted' }, it.answer) : h('p', { class: 'rule' }))))));

/** Who it was. One tap writes it down. */
function openVisit(notice) {
  let typed = '';
  let done = false;
  const save = async (who) => {
    if (done) return;
    done = true;
    sheet.close();
    const now = Date.now();
    const change = perform(app.log.entries, [{ type: 'logNote', text: newVisit(who) }], now, { me: app.log.me?.id ?? null });
    await notice.commit(change, `${who.trim()}, ${clock(now)}. Noted`, ['Add words', () => app.edit(app.log.entries.find((it) => it.id === change.focus.id) ?? change.focus)]);
  };
  const sheet = openSheet('They were here', () => [
    h('div', { class: 'body' }, h('h2', { class: 'title head' }, 'Who was here?'),
      h('div', { class: 'stack' }, VISITORS.map((it) => pill(it, () => save(it)))),
      h('label', { class: 'labelled' }, h('span', null, 'Someone else'), h('input', { class: 'field', type: 'text', autocapitalize: 'words', autocomplete: 'off', enterkeyhint: 'done', value: typed,
        oninput: (e) => { typed = e.target.value; sheet.draw(); }, onkeydown: (e) => { if (e.key === 'Enter' && typed.trim()) { e.preventDefault(); save(typed); } } }))),
    h('div', { class: 'foot' }, h('div', { class: 'row' }, pill('Cancel', () => sheet.close()), typed.trim() && pill('Save', () => save(typed), { main: true, wide: true }))),
  ]);
}
