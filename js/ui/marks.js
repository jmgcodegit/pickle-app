/** Who added what: their little animal, and only where there is someone to tell apart. */
import { h } from './dom.js';
import { face } from './face.js';
import { marksOf } from '../domain.js';
import { FACE, FACES, facesOf } from '../faces.js';

export function marks(log) {
  const byId = marksOf(log.people.values(), log.me?.id, log.sharing.on);
  let faces = null;
  // Asked for where one is drawn, and then for everybody at once.
  for (const [id, mark] of byId) if (!('face' in mark)) Object.defineProperty(mark, 'face', { get: () => (faces ??= facesOf(log.people.values(), log.space(FACES).all(FACE))).get(id) });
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

/** [said] is false where the row already says who in words. */
export const markBadge = (mark, said = true, large = false) => mark && face(mark.face, { large, class: 'mark', ...(said && { role: 'img', 'aria-label': `added by ${mark.name}` }) });

/** The animals of [ids], each person once, beside words that name them. [who] is what [marks] gives. */
export function badges({ byId }, ids, most = 3) {
  const all = [...new Set((ids ?? []).map((id) => byId.get(id)).filter(Boolean))];
  return all.length > 0 && h('span', { class: 'marks', 'aria-hidden': 'true' }, all.slice(0, most).map((it) => markBadge(it, false)));
}

/** [words] with whose they are after them, never alone on a line of its own. */
export function endingWith(words, badge) {
  const at = words.lastIndexOf(' ') + 1;
  return badge ? [words.slice(0, at), h('span', { class: 'keep' }, words.slice(at), badge)] : words;
}
