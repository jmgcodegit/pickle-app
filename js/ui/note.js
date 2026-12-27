/** All of a note, however long: the timeline only has room for how it begins. As in the Android app (ui/timeline/NoteDialog.kt). */
import { h } from './dom.js';
import { pill } from './bits.js';
import { app, openSheet } from './shell.js';
import { openEditor } from './editor.js';
import { dayAndTime, title } from '../domain.js';

/** Long enough for a second tap, and short enough not to be noticed by whoever wants to edit. */
const DOUBLE_TAP = 300;
let waiting = null;

const find = (id) => app.log.entries.find((it) => it.id === id);

/** One tap edits. Two quick ones on something with a note read it. */
export function openEntry(entry) {
  const { id } = entry;
  const again = waiting?.id === id;
  clearTimeout(waiting?.timer);
  waiting = null;
  if (!entry.note?.trim()) openEditor(find(id) ?? entry);
  else if (again) openNote(id);
  else waiting = { id, timer: setTimeout(() => { waiting = null; openEditor(find(id) ?? entry); }, DOUBLE_TAP) };
}

function openNote(id) {
  const entry = find(id);
  if (!entry) return;
  const name = entry.kind === 'NOTE' ? 'Note' : title(entry);
  const sheet = openSheet(name, () => [
    h('div', { class: 'body reading' }, h('h1', { class: 'large-title' }, name), h('p', { class: 'muted' }, dayAndTime(entry.start)), h('p', { class: 'whole-note' }, entry.note.trim())),
    h('div', { class: 'foot' }, h('div', { class: 'row' }, pill('Edit', () => { sheet.close(); openEditor(find(id) ?? entry); }, { icon: 'pencil' }), pill('Close', () => sheet.close(), { icon: 'x' }))),
  ], { whole: true });
}
