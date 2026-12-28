/** In a feed's editor: whether it is another part of the feed before, and the way out if that was guessed wrong. As in the Android app (ui/editor/PartOfFeed.kt). */
import { h } from './dom.js';
import { pill } from './bits.js';
import { app } from './shell.js';
import { DAY, clock, feedsAround, isFeed } from '../domain.js';
import { SITTINGS_LOOK_BACK, countedApart, partOf, totalOf } from '../sittings.js';

/** Nothing for a feed far from any other. [set] is given the draft with its marker. */
export function partOfFeed(draft, now, set) {
  if (!isFeed(draft)) return null;
  const near = [...app.log.entries.filter((it) => it.id !== draft.id && it.start > draft.start - SITTINGS_LOOK_BACK && it.start < draft.start + DAY), draft];
  const feeds = feedsAround(near, { from: draft.start, to: draft.start }, now).flatMap((it) => it.parts);
  const place = partOf(feeds, draft.id);
  if (!place) return null;
  const { whole, before, canSeparate } = place;
  const counted = (title, detail, button, apart) => h('div', { class: 'part-of', key: 'part-of' }, h('div', { role: 'status' }, h('p', { class: 'strong' }, title), h('p', { class: 'muted small' }, detail)),
    pill(button, () => { document.activeElement?.blur(); set(countedApart(feeds, draft, apart)); }));
  if (canSeparate) return counted(`Part of the feed at ${clock(whole.parts.find((it) => it.id !== draft.id).start)}`, `${totalOf(whole, now)} in all`, 'Count separately', true);
  return before && counted('Counted as a feed of its own', `The one before was at ${clock(before.start)}`, 'Join to the feed before', false);
}
