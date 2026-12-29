/** What was just ticked off stays in its place for a moment, ticked, before it goes: there is something to see, and nothing moves up under a thumb that is about to tick the next one. */
import { refresh } from './shell.js';

const STAYS = 1100;
const FOLDS = 180;
/** So soon after things have moved, a tap was meant for what was there before. */
const SETTLES = 300;

/** One for each list. What it shows has data-lingers. */
export class Lingering {
  #kept = new Map();
  #moved = -Infinity;
  #timer;
  get(key) { return this.#kept.get(key) ?? null; }
  get all() { return [...this.#kept.values()]; }
  /** Before it is done, as the list is drawn the moment it is. */
  keep(key, it) { this.#kept.set(key, it); }
  drop(key) { this.#kept.delete(key); }
  /** It is done. Whatever else lingers waits for it, so that they all go at once. */
  begin() {
    clearTimeout(this.#timer);
    this.#timer = setTimeout(() => this.#end(), STAYS);
  }
  get hasJustMoved() { return Date.now() - this.#moved < SETTLES; }

  async #end() {
    const going = [...this.#kept.keys()];
    this.#moved = Date.now();
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) await Promise.race([Promise.allSettled([...document.querySelectorAll('[data-lingers]')].map(fold)), new Promise((resolve) => setTimeout(resolve, 2 * FOLDS))]);
    for (const key of going) this.#kept.delete(key);
    this.#moved = Date.now();
    refresh();
  }
}

function fold(node) {
  const { height } = node.getBoundingClientRect();
  return node.animate([{ height: `${height}px`, overflow: 'clip' }, { opacity: 0, offset: 0.6 }, { height: 0, paddingBlock: 0, marginBottom: 0, opacity: 0, overflow: 'clip' }], { duration: FOLDS, easing: 'ease-in-out', fill: 'forwards' }).finished;
}
