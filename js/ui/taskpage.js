/** One task: how to do it, written for someone who never has, and under it what to say about it. As in the Android app (ui/tasks/TaskPage.kt). */
import { h } from './dom.js';
import { icon } from './pictures.js';
import { choices, foldRow, pill } from './bits.js';
import { fill, tickCircle } from './celebrate.js';
import { clockFields } from './clock.js';
import { badges, marks } from './marks.js';
import { app } from './shell.js';
import { away } from './guide.js';
import { onThis } from './device.js';
import { comment, finish, goOn, handBack, letGo, notNow, onItWords, removeTask, tick, tomorrowMorning, whenShort, whenWithin, whom } from './taskwork.js';
import { HOUR, MINUTE, capital, clock } from '../domain.js';
import { againWords, dayOf, momentOn, taskLog, turnWords } from '../tasks.js';

const ADDRESS = /https:\/\/\S+/g;
/** "nhs.uk" */
const siteOf = (address) => address.replace('https://', '').replace(/^www\./, '').split('/')[0];

/** Whatever pages it names are to be tapped, not typed. */
const howText = (how) => h('div', { class: 'stack how' }, how.split('\n\n').map((part) => [
  h('p', { class: 'as-typed' }, part.replace(ADDRESS, '').trim().replace(/:$/, '')), (part.match(ADDRESS) ?? []).map((page) => away(siteOf(page), page))]));

export function taskPage(id, { draw, onEdit, onBack }) {
  // Only instructions are nobody's to finish, so what is ticked there is only for whoever reads it, this once.
  const read = new Set();
  /** 'later', 'back' or 'who': what is being asked. */
  let asking = null;
  let happened = false;
  let words = '';
  let why = '';
  /** Who did it, null for this person, and when: so many minutes ago, or a moment. */
  let who = null;
  let ago = 0;
  let picked = null;
  const question = (text, ...inside) => h('section', { class: 'card ask-one', key: 'ask-one' }, h('p', null, onThis(text)), inside, pill('Cancel', () => { asking = null; draw(); }, { quiet: true }));
  const askFor = (what) => () => { asking = what; [who, ago, picked, why] = [null, 0, null, '']; draw(); };

  const later = (it, now) => question('Until then this phone leaves you in peace. Others still see it.',
    choices('Not now', [[now + 30 * MINUTE, 'In 30 min'], [now + 2 * HOUR, 'In 2 hours'], [tomorrowMorning(now), 'Tomorrow']], null, (until) => { notNow(it, until); onBack(); }, { wrap: true }));

  const someoneElse = (it) => question('This once it will be for anyone.',
    h('input', { class: 'field', 'aria-label': 'A word about it', placeholder: 'A word, if you like', autocapitalize: 'sentences', autocomplete: 'off', value: why, oninput: (e) => { why = e.target.value; } }),
    pill('Ask', () => { handBack(it, why); asking = null; draw(); }, { main: true }));

  function whoDid(all, it, now) {
    const others = [...new Map([...all.names].filter(([id]) => !all.me.has(id)).map(([id, name]) => [name.toLowerCase(), [id, name]]))].map(([, one]) => one);
    const at = picked ?? now - (ago ?? 0) * MINUTE;
    const type = (time) => {
      const [hour, minute] = time.split(':').map(Number);
      // The last time the clock showed that.
      const today = momentOn(dayOf(Date.now()), hour * 60 + minute);
      picked = today <= Date.now() ? today : momentOn(dayOf(Date.now()) - 1, hour * 60 + minute);
      draw();
    };
    return question('Who did it, and when?',
      others.length > 0 && choices('Who did it', [[null, h('span', { class: 'with-icon' }, face([all.id]), 'Me')], ...others.map(([id, name]) => [id, h('span', { class: 'with-icon' }, face([id]), name)])], who, (it) => { who = it; draw(); }, { wrap: true }),
      choices('When', [[0, 'Just now'], [60, '1 hour ago'], [null, picked === null ? 'Another time' : whenShort(picked, now)]], ago, (it) => { ago = it; picked = it === null ? now : null; draw(); }, { wrap: true }),
      ago === null && clockFields(at, 'When it was', type),
      pill('Done', () => { finish(it, who, at); onBack(); }, { icon: 'check', main: true }));
  }

  const face = (ids) => badges(marks(app.log), ids);

  /** Notes and comments, and one line to add another. */
  function said(all, it, now) {
    const list = taskLog(it).filter((deed) => deed.did === 'said' || (deed.did === 'back' && deed.text.trim())).reverse();
    const add = (field) => { if (!words.trim()) return; comment(it, words); words = ''; if (field) field.value = ''; draw(); };
    return h('section', { class: 'stack', key: 'said' },
      list.map((deed) => h('div', { key: deed.id }, h('p', { class: 'muted small by' }, face([deed.who]), [all.name(deed.who) && capital(all.name(deed.who)), all.name(deed.who) ? whenWithin(deed.at, now) : whenShort(deed.at, now)].filter(Boolean).join(', ')), h('p', { class: 'as-typed' }, deed.text))),
      all.rights.mayDo(it) && h('div', { class: 'new-task' }, h('input', { class: 'field', 'aria-label': 'Comment', placeholder: 'Add a note or a question', autocapitalize: 'sentences', autocomplete: 'off', enterkeyhint: 'done', value: words,
        oninput: (e) => { words = e.target.value; draw(); }, onkeydown: (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); add(e.target); } } }),
      words.trim() && h('button', { class: 'round add', 'aria-label': 'Add the comment', onclick: (e) => add(e.target.closest('.new-task').querySelector('input')) }, icon('plus'))));
  }

  /** Who did what, newest first. */
  function log(all, it, now) {
    const by = (person) => (all.name(person) ? ` by ${all.name(person)}` : '');
    const tell = (deed) => ({
      done: () => `Done${by(deed.who)}${deed.by !== deed.who && !all.idsOf(deed.who).has(deed.by) ? `, written down${by(deed.by)}` : ''}`, back: () => `Handed back${by(deed.who)}, for anyone`,
      given: () => `Given to ${whom(all, deed.people)}${by(deed.who)}`, changed: () => `Changed${by(deed.who)}: ${deed.text}`,
    })[deed.did]();
    const rows = [...taskLog(it).filter((deed) => deed.did !== 'said').map((deed) => [deed.id, deed.at, tell(deed), deed.who]), ['added', it.task.at, `Added${by(it.task.by)}`, it.task.by]];
    return h('div', { class: 'stack' }, rows.map(([key, at, text, who]) => h('div', { key }, h('p', null, text), h('p', { class: 'muted small by' }, face([who]), whenShort(at, now)))));
  }

  return {
    id,
    /** @param {import('../taskbook.js').Board} all @param {import('../tasks.js').TaskNow} it @param {number} now */
    view(all, it, now) {
      const { task, turn, last, onIt } = it;
      const may = all.rights.mayDo(it);
      const open = turn !== null;
      const lastBy = last && (all.name(last.who) ? ` by ${all.name(last.who)}` : '');
      const step = ({ id: key, text }) => {
        const ticked = (task.guide ? read : it.ticked).has(key);
        const onclick = () => { if (task.guide) { if (!read.delete(key)) { read.add(key); fill(key); } draw(); } else tick(it, key, !ticked); };
        return h('button', { class: ticked ? 'step-row was-done' : 'step-row', key, role: 'checkbox', 'aria-checked': String(ticked), disabled: !(task.guide || (may && open)), onclick },
          tickCircle(ticked, key), h('span', null, text));
      };
      const mine = onIt && all.me.has(onIt.who);
      return [
        h('div', { class: 'body one-task', key: `task ${id}` },
          h('div', { class: 'about' }, [turn && turnWords(turn, now), task.guide && 'Only instructions', !open && last && `Done ${whenWithin(last.at, now)}${lastBy}`].filter(Boolean).map((line) => h('p', { class: 'strong accent' }, line)),
            all.isShared && !task.guide && h('p', { class: 'muted by' }, face(it.people), `For ${whom(all, it.people)}${task.onlyThem ? ', and only they see it' : ''}`),
            task.plan?.again && h('p', { class: 'muted' }, againWords(task.plan)),
            open && last && h('p', { class: 'muted by' }, face([last.who]), `Last done ${whenWithin(last.at, now)}${lastBy}`),
            onIt && h('p', { class: 'strong by' }, face([onIt.who]), `${capital(onItWords(all, it))}, since ${clock(onIt.at)}`)),
          (task.steps.length > 0 || task.how.trim()) && h('section', { class: 'card how-to', key: 'how' }, h('h2', { class: 'accent' }, 'How to do it'), task.steps.length > 0 && h('div', null, task.steps.map(step)), task.how.trim() && howText(task.how)),
          open && may && (asking === 'later' ? later(it, now) : asking === 'back' ? someoneElse(it) : asking === 'who' ? whoDid(all, it, now)
            : h('div', { class: 'row either', key: 'more' }, pill('Not now', askFor('later')), all.isShared && it.people !== null && pill('Can someone else?', askFor('back')), pill(all.isShared ? 'Done earlier, or by someone else' : 'Done earlier', askFor('who')))),
          said(all, it, now),
          h('section', { class: 'tasks-fold', key: 'log' }, foldRow(happened, () => { happened = !happened; draw(); }, h('span', { class: 'muted strong' }, 'What happened')), happened && log(all, it, now)),
          all.rights.mayChange(task) && h('div', { class: 'row either', key: 'change' }, pill('Change', () => onEdit(task), { icon: 'pencil' }), pill('Delete', () => { removeTask(task); onBack(); }, { icon: 'trash-2' }))),
        open && may && h('div', { class: 'foot', key: 'foot' }, h('div', { class: 'row' }, all.isShared && (!onIt || mine) && pill(mine ? 'Not on it' : 'I’m on it', () => (mine ? letGo(it) : goOn(it))), pill('Done', () => { finish(it); onBack(); }, { icon: 'check', main: true }))),
      ];
    },
  };
}
