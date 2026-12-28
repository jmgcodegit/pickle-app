/** Typing a time, wherever one can be: in the editor, and for pumping. */
import { h } from './dom.js';
import { timeOf } from '../domain.js';

/** Hours and minutes to type, and am or pm to tap: always by the 12-hour clock, whatever the phone is set to. */
export function clockFields(at, name, onTime) {
  const [hours, minutes] = timeOf(at).split(':').map(Number);
  const read = (row) => { const [hour, minute] = [...row.querySelectorAll('input')].map((it) => parseInt(it.value, 10)); return hour >= 1 && hour <= 12 && minute >= 0 && minute <= 59 ? [hour, minute] : null; };
  const choose = (row, pm) => { const time = read(row); if (time) onTime(`${String((time[0] % 12) + (pm ? 12 : 0)).padStart(2, '0')}:${String(time[1]).padStart(2, '0')}`); };
  const field = (words, value) => h('input', { class: 'field', inputmode: 'numeric', autocomplete: 'off', maxlength: 2, enterkeyhint: 'done', 'aria-label': `${name}, ${words}`, value,
    onfocusin: (e) => e.target.select(), onchange: (e) => choose(e.target.parentNode, hours >= 12), onkeydown: (e) => e.key === 'Enter' && e.target.blur() });
  const half = (words, pm) => h('button', { class: 'choice', role: 'radio', 'aria-checked': String(hours >= 12 === pm), onclick: (e) => { const row = e.target.parentNode; document.activeElement?.blur(); choose(row, pm); } }, words);
  return h('div', { class: 'clock', role: 'group', 'aria-label': `${name}, typed`, key: 'clock' }, field('hour', String(hours % 12 || 12)), field('minutes', String(minutes).padStart(2, '0')), half('am', false), half('pm', true));
}
