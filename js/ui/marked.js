/** Marked notes on the screens: their own small picture and name, and their words without the marker. */
import { spoken } from '../domain.js';
import { markedOf, wordsOf } from '../marked.js';
import { nameOfMeaning, pictureOfMeaning, wholeNote } from './meaning.js';

export function pictureOfMarked(entry) {
  const it = markedOf(entry);
  return it ? (it.type === 'question' && it.answered ? ['circle-check', 'note'] : it.type === 'visit' ? ['stethoscope', 'sleep'] : ['circle-question-mark', 'accent']) : pictureOfMeaning(entry);
}
export function nameOfNote(entry) {
  const it = markedOf(entry);
  return !it ? nameOfMeaning(entry) : it.type === 'visit' ? 'Visit' : it.answered ? 'Answered question' : 'Question';
}
/** What to show beside its picture or name. */
export function noteText(entry) {
  const it = markedOf(entry);
  return it ? wordsOf(it) : wholeNote(entry);
}
/** For VoiceOver: "Question at 2:14 am, How often should she feed?" */
export const spokenEntry = (entry, now, by) => (entry.kind === 'NOTE' ? spoken({ ...entry, note: noteText(entry) }, now, by).replace(/^Note/, nameOfNote(entry)) : spoken(entry, now, by));
