/** Who added what: a small letter, and only where there is someone to tell apart. */
import { h } from './dom.js';
import { marksOf } from '../domain.js';

export function marks(log) {
  const byId = marksOf(log.people.values(), log.me?.id, log.sharing.on);
  const of = (entry) => byId.get(entry.addedBy) ?? null;
  return { of, other: (entry) => { const mark = of(entry); return mark && !mark.isMe ? mark : null; }, everyone: [...new Set(byId.values())].sort((a, b) => b.isMe - a.isMe) };
}

/** [said] is false where the row already says who in words. */
export const markBadge = (mark, said = true) => mark && h('span', { class: `mark t${mark.tint % 4}`, ...(said ? { role: 'img', 'aria-label': `added by ${mark.name}` } : { 'aria-hidden': 'true' }) }, mark.letters);
