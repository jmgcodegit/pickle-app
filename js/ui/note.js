/** All of a note, however long: the timeline only has room for how it begins. As in the Android app (ui/timeline/NoteDialog.kt). */
import { h } from './dom.js';
import { badge, pill } from './bits.js';
import { app, openSheet } from './shell.js';
import { room } from './size.js';
import { openEditor } from './editor.js';
import { mayChange } from './may.js';
import { markBadge, marks } from './marks.js';
import { nameOfNote, noteText } from './marked.js';
import { dayAndTime, title } from '../domain.js';
import { noteWords } from '../counting.js';
import { isPumping } from '../pumping.js';

/** Long enough for a second tap, and short enough not to be noticed by whoever wants to edit. */
const DOUBLE_TAP = 300;
let waiting = null;

const find = (id) => app.log.entries.find((it) => it.id === id);

/** One tap edits. Two quick ones on something with a note read it. Where there is room nothing takes two: a note opens to be read, with Edit under it, and the rest to be edited. */
export function openEntry(entry) {
  const { id } = entry;
  if (room()) return entry.kind === 'NOTE' && noteWords(entry)?.trim() ? openNote(id) : openEditor(find(id) ?? entry);
  const again = waiting?.id === id;
  clearTimeout(waiting?.timer);
  waiting = null;
  if (!noteWords(entry)?.trim()) openEditor(find(id) ?? entry);
  else if (again) openNote(id);
  else waiting = { id, timer: setTimeout(() => { waiting = null; openEditor(find(id) ?? entry); }, DOUBLE_TAP) };
}

/** Alone, nobody has to be told. */
function writtenBy(entry) {
  const { of, everyone, awaited } = marks(app.log);
  const by = everyone.length + awaited.length > 1 && of(entry);
  return by && h('p', { class: 'muted written' }, markBadge(by, false), by.isMe ? 'Written by you' : `Written by ${by.name}`);
}

function openNote(id) {
  const entry = find(id);
  if (!entry) return;
  const name = entry.kind === 'NOTE' ? nameOfNote(entry) : title(entry);
  const sheet = openSheet(name, () => [
    h('div', { class: 'body reading' }, isPumping(entry) ? h('div', { class: 'head' }, badge(entry), h('h1', { class: 'large-title' }, name)) : h('h1', { class: 'large-title' }, name), h('p', { class: 'muted' }, dayAndTime(entry.start)), writtenBy(entry), noteText(entry) && h('p', { class: 'whole-note' }, noteText(entry))),
    h('div', { class: 'foot' }, h('div', { class: 'row' }, mayChange(entry) && pill('Edit', () => { sheet.close(); openEditor(find(id) ?? entry); }, { icon: 'pencil' }), pill('Close', () => sheet.close(), { icon: 'x' }))),
  ], { whole: true });
}
