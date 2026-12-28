/** Marked notes on the screens: their own small picture and name, and their words without the marker. */
import { capital, spoken } from '../domain.js';
import { markedOf, wordsOf } from '../marked.js';
import { pumpedLine } from '../pump.js';
import { nameOfMeaning, pictureOfMeaning, wholeNote } from './meaning.js';

const isPump = (it) => it.type === 'pumped' || it.type === 'pumpPlan';

export function pictureOfMarked(entry) {
  const it = markedOf(entry);
  return it ? (isPump(it) ? ['pump', 'pump'] : it.type === 'question' && it.answered ? ['circle-check', 'note'] : it.type === 'visit' ? ['stethoscope', 'sleep'] : ['circle-question-mark', 'accent']) : pictureOfMeaning(entry);
}
export function nameOfNote(entry) {
  const it = markedOf(entry);
  return !it ? nameOfMeaning(entry) : it.type === 'pumped' ? 'Pumped' : it.type === 'pumpPlan' ? 'Pumping plan' : it.type === 'visit' ? 'Visit' : it.answered ? 'Answered question' : 'Question';
}
/** What to show beside its picture or name. Nothing, if all there is to say is that she pumped. */
export function noteText(entry) {
  const it = markedOf(entry);
  return it ? (isPump(it) ? capital(it.type === 'pumped' && !pumpedLine(it) ? it.more ?? '' : wordsOf(it)) : wordsOf(it)) : wholeNote(entry);
}
/** For VoiceOver: "Question at 2:14 am, How often should she feed?" */
export const spokenEntry = (entry, now, by) => (entry.kind === 'NOTE' ? spoken({ ...entry, note: noteText(entry) }, now, by).replace(/^Note/, nameOfNote(entry)) : spoken(entry, now, by));
