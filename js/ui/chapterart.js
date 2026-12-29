/**
 * What is drawn in "Pickle 2026 Wrapped": each drawing once, as a list of parts, for the page (SVG) and for the picture that is shared (canvas). Made only when it is opened.
 * A part is what moves by itself: { shapes: [colour, path, opacity], words: [text, x, y, size] }.
 */
import { h } from './dom.js';
import { animals, colours } from '../animals.js';

/** Behind each page, from its top left to its bottom right. css/chapter.css has the same. */
export const GROUNDS = {
  opening: ['#d8788f', '#8c3f55'], feeding: ['#5b7fc0', '#2f4678'], nappies: ['#3f9a92', '#1f5a58'], hour: ['#4b3f8f', '#1f1a45'],
  sleep: ['#3a5688', '#182642'], awards: ['#c77b45', '#7c4220'], style: ['#a9588f', '#5c2a55'], poster: ['#d8788f', '#6b2f63'],
};

const circle = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;
const box = (x, y, wide, tall, r) => `M${x + r} ${y}h${wide - 2 * r}q${r} 0 ${r} ${r}v${tall - 2 * r}q0 ${r} ${-r} ${r}h${2 * r - wide}q${-r} 0 ${-r} ${-r}v${2 * r - tall}q0 ${-r} ${r} ${-r}z`;

const NAPPIES = ['#9fd6d0', '#e6c98a', '#f3e9ea'];
/** Fifteen at most: more would be a wall. From the bottom up, as they land. */
export function pile(count) {
  const rows = [5, 4, 3, 2, 1].flatMap((many, row) => Array.from({ length: many }, (_, i) => [165 - many * 30 + i * 60 + 2, 190 - row * 38, NAPPIES[(row + i) % 3]]));
  return { wide: 330, tall: 230, parts: rows.slice(0, count).map(([x, y, colour]) => ({ shapes: [[colour, `M${x} ${y}h54c0 22-12 34-27 34s-27-12-27-34z`], ['#fff', circle(x + 8, y + 6, 3) + circle(x + 46, y + 6, 3)]] })) };
}

/** One bar for every hour, and the favourite one lit. */
export function hours(counts, favourite) {
  const most = Math.max(...counts, 1);
  return { wide: 320, tall: 200, parts: [...counts.map((count, i) => { const tall = Math.max((count / most) * 150, 8); return { isLit: i === favourite, shapes: [i === favourite ? ['#ffe08a', box(4 + i * 13, 160 - tall, 9, tall, 4)] : ['#fff', box(4 + i * 13, 160 - tall, 9, tall, 4), 0.4]] }; }),
    { shapes: [], words: [['midnight', 0, 186, 16], ['noon', 150, 186, 16], ['11 pm', 272, 186, 16]] }] };
}

export const moon = () => ({ wide: 300, tall: 230, parts: [{ shapes: [['#ffe9b0', 'M190 20a86 86 0 1 0 72 128 74 74 0 0 1-72-128z']] },
  ...[['z', 24, 108, 25], ['z', 40, 70, 34], ['z', 66, 44, 46]].map((it) => ({ shapes: [], words: [it] }))] });

const some = (i) => { const x = Math.sin(i * 127.1) * 43758.5; return x - Math.floor(x); };
const CONFETTI = { opening: [46, 3, ['#ffe08a', '#fff', '#9fd6d0', '#c9b2f0']], hour: [22, 9, ['#fff', '#ffe08a'], true], style: [26, 21, ['#ffe08a', '#fff', '#9fd6d0']], poster: [22, 5, ['#ffe08a', '#fff', '#9fd6d0', '#c9b2f0']], right: [34, 13, ['#ffe08a', '#fff', '#9fd6d0', '#c9b2f0']] };
/** The same pieces every time, faint where the words are. Null where a page has none. */
export function confetti(id) {
  if (!CONFETTI[id]) return null;
  const [count, seed, tones, onlyDots = false] = CONFETTI[id];
  const parts = Array.from({ length: count }, (_, i) => {
    const [x, y, turn] = [some(i + seed) * 380, some(i * 3 + seed) * 760, some(i * 7 + seed) * 360];
    if (onlyDots && i % 3) return null;
    const faint = x > 14 && x < 374 && y > 56 && y < 470 ? 0.2 : 0.58;
    return { shapes: [[tones[i % tones.length], i % 3 ? box(x, y, 9, 15, 2) : circle(x, y, 5), faint]], turn: i % 3 ? [turn, x, y] : null };
  });
  return { wide: 380, tall: 760, parts: parts.filter(Boolean) };
}

/** On the page. [onPart] is told which part was tapped. */
export const drawn = ({ wide, tall, parts }, attributes = {}, onPart = null) => h('svg', { viewBox: `0 0 ${wide} ${tall}`, 'aria-hidden': 'true', ...attributes }, parts.map(({ shapes, words = [], turn, isLit }) =>
  h('g', { transform: turn && `rotate(${turn.map((it) => it.toFixed(1)).join(' ')})`, class: isLit ? 'part lit' : 'part', onclick: onPart && ((event) => onPart(event.target.closest('.part'))) },
    // What moves is inside, because moving would undo the turning.
    h('g', { class: 'moves' }, shapes.map(([fill, d, opacity]) => h('path', { fill, d, opacity })), words.map(([text, x, y, size]) => h('text', { x, y, 'font-size': size, fill: '#fff' }, text))))));

// ---- The picture that is shared ----

/** 1080 by 1920, drawn as if it were 380 wide. */
const [WIDE, TALL, UNIT] = [1080, 1920, 1080 / 380];
const EDGE = 30;
const ACROSS = 380 - 2 * EDGE;

function painter(canvas) {
  const at = canvas.getContext('2d');
  const set = (size, weight) => { at.font = `${weight} ${size}px Atkinson, system-ui, sans-serif`; };
  const lines = (words, width) => words.split('\n').flatMap((part) => part.split(' ').reduce((all, word) => {
    const next = all.length ? `${all.at(-1)} ${word}` : word;
    if (all.length && at.measureText(next).width <= width) return [...all.slice(0, -1), next];
    return [...all, word];
  }, []));
  const self = {
    at,
    /** Words from [y] down, wrapped, and smaller if one of them alone is too wide or they need more than [most] lines. Gives where they end. */
    write(words, y, { x = EDGE, width = ACROSS, size, weight = 400, line = 1.35, opacity = 1, most = 9, centred = false }) {
      if (!words) return y;
      let all;
      for (;; size -= 1) {
        set(size, weight);
        all = lines(words, width);
        if (size < 12 || (all.length <= most && all.every((it) => at.measureText(it).width <= width))) break;
      }
      at.globalAlpha = opacity;
      at.fillStyle = '#fff';
      at.textAlign = centred ? 'center' : 'left';
      all.forEach((it, i) => at.fillText(it, centred ? x + width / 2 : x, y + size * line * (i + 0.5) + size * 0.34));
      at.textAlign = 'left';
      at.globalAlpha = 1;
      return y + size * line * all.length;
    },
    height: (words, options) => { at.save(); at.beginPath(); at.rect(0, 0, 0, 0); at.clip(); const end = self.write(words, 0, options); at.restore(); return end; },
    /** A drawing, or a part of it, as wide as [width]. */
    draw({ wide, parts }, x, y, width) {
      at.save();
      at.translate(x, y);
      at.scale(width / wide, width / wide);
      for (const { shapes, words = [], turn } of parts) {
        at.save();
        if (turn) { at.translate(turn[1], turn[2]); at.rotate((turn[0] * Math.PI) / 180); at.translate(-turn[1], -turn[2]); }
        for (const [fill, d, opacity = 1] of shapes) { at.globalAlpha = opacity; at.fillStyle = fill; at.fill(new Path2D(d)); }
        at.globalAlpha = 1;
        at.fillStyle = '#fff';
        for (const [text, left, down, size] of words) { set(size, wide === 300 ? 800 : 400); at.fillText(text, left, down); }
        at.restore();
      }
      at.restore();
    },
    face({ animal, colour }, x, y, size) {
      at.save();
      at.translate(x, y);
      at.scale(size / 100, size / 100);
      at.beginPath();
      at.arc(50, 50, 50, 0, 2 * Math.PI);
      at.clip();
      at.fillStyle = colours[colour];
      at.fillRect(0, 0, 100, 100);
      at.lineCap = 'round';
      for (const [tone, d, line, opacity] of animals[animal].large) {
        at.globalAlpha = opacity;
        at.fillStyle = at.strokeStyle = tone;
        at.lineWidth = line;
        if (line) at.stroke(new Path2D(d)); else at.fill(new Path2D(d));
      }
      at.restore();
    },
    card(x, y, width, tall, r, opacity) { at.globalAlpha = opacity; at.fillStyle = '#fff'; at.fill(new Path2D(box(x, y, width, tall, r))); at.globalAlpha = 1; },
  };
  return self;
}

const BABY = { animal: 'pickle', colour: animals.pickle.colour };

/** Draws one finished page. [faces]: those beside the baby's. Resolves once it is there, in the app's own letters. */
export async function paint(canvas, page, faces) {
  await Promise.all([400, 600, 800].map((it) => document.fonts.load(`${it} 40px Atkinson`)));
  canvas.width = WIDE;
  canvas.height = TALL;
  const p = painter(canvas);
  const { at } = p;
  const tall = TALL / UNIT;
  const [from, to] = GROUNDS[page.id];
  const ground = at.createLinearGradient(WIDE * 0.25, 0, WIDE * 0.75, TALL);
  ground.addColorStop(0, from);
  ground.addColorStop(1, to);
  at.fillStyle = ground;
  at.fillRect(0, 0, WIDE, TALL);
  at.scale(UNIT, UNIT);
  const pieces = confetti(page.id);
  if (pieces) p.draw(pieces, 0, 0, 380);

  let y = p.write(page.top, 44, { size: 23, weight: 600, line: 1.3, opacity: 0.92, most: 1 });
  const isTitle = page.id === 'opening' || page.id === 'style';
  if (page.big) y = p.write(page.big, y + 8, isTitle ? { size: page.id === 'opening' ? 66 : 53, weight: 800, line: page.id === 'opening' ? 1.02 : 1.15, most: 4 } : { size: 118, weight: 800, line: 1, most: 1 });
  y = p.write(page.under, y + 4, { size: 35, weight: 700, line: 1.15, most: 1 });
  if (page.id === 'awards') awards(p, page, faces, y + 6, tall - 40);
  else if (page.id === 'poster') poster(p, page, faces, y + 16, tall - 40);
  else {
    y = p.write(page.words, y + 14, { size: 23, line: 1.4, opacity: 0.95 });
    const foot = tall - 58;
    const room = foot - y - 18;
    const place = (art, most) => { const width = Math.min(most, (room * art.wide) / art.tall); p.draw(art, 190 - width / 2, foot - (width * art.tall) / art.wide, width); };
    if (page.id === 'nappies') place(pile(Number(page.big.replaceAll(',', ''))), 320);
    else if (page.id === 'hour') place(hours(page.hours, page.best), 320);
    else if (page.id === 'sleep') place(moon(), 280);
    else if (page.id === 'feeding') { const big = faces.length ? Math.min(205, room) : 0; const small = big ? big * 0.68 : Math.min(200, room); const left = 190 - (big + small * (big ? 0.7 : 1.3)) / 2; if (big) p.face(faces[0], left, foot - big, big); p.face(BABY, left + big - small * 0.3, foot - small, small); }
    else { const size = Math.min(250, room); p.face(BABY, 190 - size / 2, foot - size, size); }
  }
  if (page.id !== 'opening' && page.id !== 'poster') p.write('Pickle 2026 Wrapped', tall - 40, { size: 15, weight: 600, opacity: 0.8, centred: true });
}

function awards(p, { awards: all, words: small }, faces, top, foot) {
  const print = p.height(small, { size: 17, opacity: 0.9 });
  const gap = all.length > 5 ? 7 : 11;
  const each = Math.min((foot - top - print - 12) / all.length - gap, 86);
  const letters = Math.min(22, each * 0.3);
  let y = top;
  all.forEach((it, i) => {
    p.card(EDGE, y, ACROSS, each, Math.min(22, each / 2.6), 0.13);
    const face = each - 14;
    p.face(faces[i], EDGE + 12, y + 7, face);
    const about = { x: EDGE + face + 26, width: ACROSS - face - 38 };
    const [title, name] = [{ ...about, size: letters, weight: 600, line: 1.12, most: 2 }, { ...about, size: letters * 0.84, opacity: 0.95, line: 1.25, most: 1 }];
    const start = y + (each - p.height(it.title, title) - p.height(it.name, name)) / 2;
    p.write(it.name, p.write(it.title, start, title), name);
    y += each + gap;
  });
  p.write(small, y + 4, { size: 17, opacity: 0.9 });
}

function poster(p, { tiles, result }, faces, top, foot) {
  const wide = (ACROSS - 12) / 2;
  let y = top;
  for (let i = 0; i < tiles.length; i += 2) {
    const pair = tiles.slice(i, i + 2);
    const tall = 28 + 34 + Math.max(...pair.map(({ label }) => p.height(label, { size: 18, width: wide - 32, line: 1.3 })));
    pair.forEach(({ number, label }, j) => {
      const x = EDGE + j * (wide + 12);
      p.card(x, y, wide, tall, 20, 0.15);
      p.write(label, p.write(number, y + 13, { x: x + 16, width: wide - 28, size: 31, weight: 800, line: 1.1, most: 1 }), { x: x + 16, width: wide - 32, size: 18, line: 1.3 });
    });
    y += tall + 12;
  }
  if (result) {
    const [title, text] = [{ x: EDGE + 16, width: ACROSS - 32, size: 22, weight: 700, line: 1.2 }, { x: EDGE + 16, width: ACROSS - 32, size: 18, line: 1.3 }];
    const high = p.height(result.title, title) + p.height(result.text, text) + 20;
    p.card(EDGE, y, ACROSS, high, 20, 0.15);
    p.write(result.text, p.write(result.title, y + 10, title), text);
    y += high + 12;
  }
  // The baby in the middle, a little smaller and in front.
  const size = Math.min(118, foot - y, (ACROSS + faces.length * 14) / (faces.length + 0.88));
  if (size < 40) return;
  const half = Math.ceil(faces.length / 2);
  let x = 190 - (faces.length * (size - 14) + size * 0.88) / 2;
  let middle = 0;
  [...faces.slice(0, half), null, ...faces.slice(half)].forEach((face) => { if (face) p.face(face, x, foot - size, size); else middle = x; x += (face ? size : size * 0.88) - 14; });
  p.face(BABY, middle, foot - size * 0.88, size * 0.88);
}
