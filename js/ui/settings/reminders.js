import { h } from '../dom.js';
import { choices } from '../bits.js';
import { refresh } from '../shell.js';
import { GAPS, gapMinutes, setGap } from '../gap.js';
import { isReminding, reminders, remindersInBrief } from '../remind.js';
import { category, line, quiet } from './category.js';

const gapLine = () => line(`Expecting one every ${GAPS.find(([minutes]) => minutes === gapMinutes())[1]}`);

export const reminderSettings = () => category('reminders', 'Feed reminders', 'bell', remindersInBrief() ? line(...remindersInBrief()) : gapLine(), () => [
  reminders(),
  // While she is reminded, that time is the one to go by.
  !isReminding() && [h('p', null, 'Expect a feed every'),
  choices('Expect a feed every', GAPS, gapMinutes(), (minutes) => { setGap(minutes); refresh(); }, { wrap: true }),
  quiet('Only for the line on the first screen.')],
]);
