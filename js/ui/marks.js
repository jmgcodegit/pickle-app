/** Who added what: a small letter, and only where there is someone to tell apart. */
import { h } from './dom.js';
import { marksOf } from '../domain.js';

export function marks(log) {
  const byId = marksOf(log.people.values(), log.me?.id, log.sharing.on);
  const of = (entry) => byId.get(entry.addedBy) ?? null;
  // Not seen since the log moved.
  const away = new Set(log.away ?? []);
  const here = [...byId.keys()].filter((id) => !away.has(id));
  const everyone = [...new Set(here.map((id) => byId.get(id)))].sort((a, b) => b.isMe - a.isMe);
  return {
    of, byId, /** ids */ here, /** Whoever shares the log now, this phone first. */ everyone,
    /** Those who haven't scanned the new invite yet, as far as this phone can tell. */ awaited: [...new Set(byId.values())].filter((it) => !everyone.includes(it)),
    other: (entry) => { const mark = of(entry); return mark && !mark.isMe ? mark : null; },
  };
}

/** [said] is false where the row already says who in words. There are only four soft colours that can be told apart at night, so the next four people have a ring. */
export const markBadge = (mark, said = true) => mark && h('span', { class: `mark t${mark.tint % 4}${mark.tint % 8 > 3 ? ' ringed' : ''}`, ...(said ? { role: 'img', 'aria-label': `added by ${mark.name}` } : { 'aria-hidden': 'true' }) }, mark.letters);
