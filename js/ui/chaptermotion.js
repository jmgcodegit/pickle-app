/** What moves in "Pickle 2026 Wrapped", each once and briefly, only with transform and opacity. For whoever wants less motion nothing moves: every page is finished from the start. */
const SPRING = 'cubic-bezier(.3, 1.4, .5, 1)';
const SOFT = 'cubic-bezier(.2, .7, .3, 1)';

export const isStill = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

const move = (node, frames, duration, delay = 0, more = {}) => node?.animate(frames, { duration, delay, easing: SOFT, fill: 'backwards', ...more });
const bob = (nodes) => nodes.forEach((node, i) => move(node, [{ transform: 'none' }, { transform: 'translateY(-5px) rotate(-1.5deg)' }, { transform: 'none' }, { transform: 'translateY(3px) rotate(1.5deg)' }, { transform: 'none' }], 5200 + i * 700, 900 + i * 300, { iterations: Infinity, easing: 'ease-in-out' }));
const fall = (pieces, wait = 0) => pieces.forEach((node, i) => move(node, [{ transform: `translateY(-${260 + (i % 7) * 60}px) rotate(${(i % 2 ? 1 : -1) * 200}deg)`, opacity: 0 }, { opacity: 1, offset: 0.25 }, { transform: 'none', opacity: 1 }], 1100 + (i % 5) * 180, wait + (i % 9) * 60));

/** [step]: 1 for the next page, -1 for the one before, 0 for the first. */
export function enter(leaf, id, step) {
  if (isStill()) return;
  const all = (selector) => [...leaf.querySelectorAll(selector)];
  if (step) move(leaf, [{ transform: `translateX(${step * 26}%)`, opacity: 0 }, { transform: 'none', opacity: 1 }], 340);
  bob(all('.faces > *'));
  const parts = all('.art .moves');
  if (id === 'opening' || id === 'poster') fall(all('.confetti .moves'), 150);
  if (id === 'nappies') {
    parts.forEach((node, i) => move(node, [{ transform: 'translateY(-240px)', opacity: 0 }, { transform: 'translateY(0)', opacity: 1, offset: 0.55 }, { transform: 'rotate(7deg)', offset: 0.7 }, { transform: 'rotate(-5deg)', offset: 0.85 }, { transform: 'none' }], 620, 250 + i * 85));
  } else if (id === 'hour') {
    parts.forEach((node, i) => {
      if (node.querySelector('text')) return;
      move(node, [{ transform: 'scaleY(0)' }, { transform: 'none' }], 500, 200 + i * 28, { easing: SPRING });
    });
    move(leaf.querySelector('.lit'), [{ opacity: 0.4 }, { opacity: 1 }], 500, 1250);
  } else if (id === 'sleep') {
    move(parts[0], [{ transform: 'translateY(110px)', opacity: 0 }, { transform: 'none', opacity: 1 }], 1300, 100);
    parts.slice(1).forEach((node, i) => move(node, [{ transform: 'translate(14px, 14px)', opacity: 0 }, { transform: 'none', opacity: 1, offset: 0.35 }, { transform: 'translate(-5px, -9px)', opacity: 0.75 }], 2600, 900 + i * 450, { iterations: Infinity, direction: 'alternate', easing: 'ease-in-out' }));
  } else if (id === 'awards') all('.award').forEach((node, i) => move(node, [{ transform: 'translateY(26px) scale(.94)', opacity: 0 }, { transform: 'none', opacity: 1 }], 420, 250 + i * 260, { easing: SPRING }));
  else if (id === 'style') {
    move(leaf.querySelector('.reverse'), [{ transform: 'rotateY(0)', opacity: 1 }, { transform: 'rotateY(0)', opacity: 1, offset: 0.6 }, { transform: 'rotateY(90deg)', opacity: 1 }], 900, 0, { easing: 'ease-in' });
    move(leaf.querySelector('.faces'), [{ transform: 'rotateY(-90deg)' }, { transform: 'none' }], 460, 900, { easing: SPRING });
    for (const node of all('.big, .words')) move(node, [{ opacity: 0 }, { opacity: 1 }], 400, 950);
  } else if (id === 'poster') all('.sum').forEach((node, i) => move(node, [{ transform: 'scale(.9)', opacity: 0 }, { transform: 'none', opacity: 1 }], 320, 120 + i * 70));
}

/** After a right guess. */
export const cheer = (leaf) => { if (!isStill()) fall([...leaf.querySelectorAll('.confetti .moves')]); };

export const wiggle = (node) => { if (!isStill()) node?.animate([{ transform: 'none' }, { transform: 'rotate(-9deg)' }, { transform: 'rotate(8deg)' }, { transform: 'rotate(-5deg)' }, { transform: 'none' }], { duration: 520, easing: 'ease-in-out' }); };
export const hop = (node) => { if (!isStill()) node?.animate([{ transform: 'none' }, { transform: 'translateY(-34px) rotate(-10deg)' }, { transform: 'none' }, { transform: 'translateY(-8px) rotate(4deg)' }, { transform: 'none' }], { duration: 620, easing: 'ease-in-out' }); };

/** The numbers in [words] on the way to what they are, [part] of 1: "1,284", "3h 52m". */
export const partWay = (words, part) => (part >= 1 ? words : words.replace(/\d[\d,]*/g, (it) => {
  const now = Math.round(Number(it.replaceAll(',', '')) * part);
  return it.includes(',') ? now.toLocaleString('en-GB') : String(now).padStart(it.startsWith('0') ? it.length : 1, '0');
}));

/** Calls [show] with how far it has come, until it is there or [isOver]. */
export function countUp(show, isOver) {
  const from = performance.now();
  const step = (now) => {
    if (isOver()) return;
    const gone = Math.min(Math.max(now - from, 0) / 1100, 1);
    show(1 - (1 - gone) ** 3);
    if (gone < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
