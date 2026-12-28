import { h } from '../dom.js';
import { app } from '../shell.js';
import { capital, dateOf, dayOfLife } from '../../domain.js';
import { icon } from '../pictures.js';
import { openWeight, weigh } from '../weight.js';
import { weighingInWords, weights } from '../../weights.js';
import { category, field, line, quiet } from './category.js';
import { store } from './saving.js';
import { managers, mayManage } from '../may.js';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const inWords = (date) => { const [year, month, day] = date.split('-').map(Number); return `${day} ${MONTHS[month - 1]} ${year}`; };

export function babyLine({ name, born }) {
  if (!born) return line(name ? `${name}, no birth date yet` : 'No name or birth date yet', true);
  return line(capital([name, `born ${inWords(born)}`].filter(Boolean).join(', ')));
}

/** An ordinary note, so it is on every phone and in every backup. */
function birthWeight({ entries, baby }) {
  const { birth } = weights(entries, baby.born, Date.now());
  return h('button', { class: 'setting-row', key: 'birth-weight', onclick: () => openWeight('Birth weight', birth?.shown, (shown) => weigh(shown, true)) },
    h('span', null, h('b', { class: 'line' }, 'Birth weight'), h('span', { class: 'muted small line' }, birth ? weighingInWords(birth) : 'Tap to add. It’s kept as a note.')), icon('chevron-right', 'muted', 'small'));
}

export function babySettings() {
  const { log } = app;
  const { baby } = log;
  return category('baby', 'Baby', 'baby', babyLine(baby), () => {
    if (!mayManage()) return [h('p', null, babyLine(baby).text), quiet(`Only ${managers()} can change this.`)];
    const today = dateOf(Date.now());
    const day = dayOfLife(baby, today);
    return [
      field('Name', { value: baby.name, autocapitalize: 'words', autocomplete: 'off', onchange: (e) => store(log.setBaby({ name: e.target.value.trim() })) }),
      field('Born', { type: 'date', value: baby.born ?? '', max: today, onchange: (e) => store(log.setBaby({ born: e.target.value || null })) }),
      birthWeight(log),
      day !== null && day < 28 && quiet(`Today is day ${day}. The day of birth is day 0.`),
    ];
  });
}
