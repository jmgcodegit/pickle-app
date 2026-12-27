/** "Ask an AI": a text from the log for whichever AI app she likes. It is shown whole before it goes anywhere, and this app sends nothing itself. */
import { h } from './dom.js';
import { choices, pill } from './bits.js';
import { app, openSheet, tell } from './shell.js';
import { tracksSleep } from './prefs.js';
import { ASK_DAYS, QUESTIONS, askText } from '../ask.js';

export function openAsk() {
  let question = '';
  let days = 7;
  let notes = true;
  let name = false;
  let known = null;
  let copied = false;

  /** Written again only when something in it can have changed. */
  function text() {
    const minute = Math.floor(Date.now() / 60_000);
    const about = [app.log.entries, app.log.baby.name, app.log.baby.born, tracksSleep(), question, days, notes, name, minute];
    if (!known?.about.every((it, i) => it === about[i])) known = { about, text: askText(app.log.entries, { now: Date.now(), baby: app.log.baby, sleep: tracksSleep(), question, days, notes, name }) };
    return known.text;
  }

  const redraw = (work) => (value) => { work(value); copied = false; sheet.draw(); };
  const yesNo = (words, about, on, change) => h('div', { class: 'stack' }, h('div', { class: 'asked' }, h('div', null, h('p', { class: 'strong' }, words), about && h('p', { class: 'muted small' }, about)),
    choices(words, [[true, 'Yes'], [false, 'No']], on, change)));

  async function share() {
    try { await navigator.share({ text: text() }); } catch (error) { if (error.name !== 'AbortError') tell('Sharing didn’t open. Try Copy instead.', { trouble: true }); }
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(text());
      copied = true;
      sheet.draw();
    } catch { tell('That couldn’t be copied. Try Share instead.', { trouble: true }); }
  }

  const sheet = openSheet('Ask an AI', () => [
    h('div', { class: 'body ask' },
      h('h1', { class: 'title head' }, 'Ask an AI'),
      h('p', { class: 'muted small' }, 'Makes a text from your log for Gemini, Claude or another AI app. Nothing is sent until you share it, and then it goes to the company behind that app.'),
      h('label', { class: 'labelled' }, h('span', null, 'Your question'),
        h('textarea', { class: 'field', rows: 2, autocapitalize: 'sentences', placeholder: 'How is feeding going compared with last week?', value: question, oninput: redraw((e) => { question = e.target.value; }) })),
      h('div', { class: 'wrap' }, QUESTIONS.map((it) => h('button', { class: 'choice', onclick: () => {
        question = it;
        copied = false;
        // What is being typed is hers, so a redraw leaves it alone: this is her asking for other words.
        document.activeElement?.blur?.();
        sheet.draw();
      } }, it))),
      h('div', { class: 'stack' }, h('p', { class: 'strong' }, 'Days to include'), choices('Days to include', ASK_DAYS.map((it) => [it, `${it} days`]), days, redraw((it) => { days = it; }))),
      yesNo('Include notes', null, notes, redraw((it) => { notes = it; })),
      yesNo('Include the baby’s name', name ? null : 'It says “the baby” instead, in notes as well.', name, redraw((it) => { name = it; })),
      h('div', { class: 'stack' }, h('p', { class: 'strong' }, 'What will be shared'), h('div', { class: 'card preview', tabindex: '0', role: 'group', 'aria-label': 'What will be shared' }, h('p', null, text()))),
      h('p', { class: 'muted small' }, 'An AI can be confidently wrong about babies. For anything that worries you, ask your midwife or call 111. In an emergency, call 999.')),
    h('div', { class: 'foot' }, h('p', { class: 'small copied', role: 'status' }, copied && 'Copied. Paste it into your AI app.'),
      h('div', { class: 'row' }, pill('Close', () => sheet.close()), pill('Copy', copy, { icon: 'copy', main: !navigator.share }), navigator.share && pill('Share', share, { icon: 'share-2', main: true, wide: true }))),
  ], { whole: true });
}
