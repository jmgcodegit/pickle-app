/** Building the page from plain objects. Text always goes in as text: nothing here, or anywhere else in the app, reads HTML. */
const SVG = 'http://www.w3.org/2000/svg';
const SHAPES = new Set(['svg', 'path', 'g', 'rect', 'line', 'circle', 'text', 'symbol', 'use']);

/** h('button', { class: 'pill', onclick: save, key: 'a' }, 'Save') */
export function h(tag, props, ...children) {
  const node = SHAPES.has(tag) ? document.createElementNS(SVG, tag) : document.createElement(tag);
  for (const [name, value] of Object.entries(props ?? {})) {
    if (value === null || value === undefined || value === false) continue;
    if (name === 'key') node.pickleKey = String(value);
    else if (name.startsWith('on')) (node.pickleOn ??= {})[name.slice(2)] = value;
    else if (name === 'value') node.value = value;
    else node.setAttribute(name, value === true ? '' : value);
  }
  node.append(...children.flat(Infinity).filter((it) => it !== null && it !== undefined && it !== false && it !== '').map((it) => (it instanceof Node ? it : String(it))));
  return node;
}

/** Listens once for the whole page, so a redrawn button keeps working, even under a finger that is already on it. */
export function listen(root = document) {
  for (const type of ['click', 'input', 'change', 'submit', 'keydown', 'focusin']) {
    root.addEventListener(type, (event) => {
      for (let node = event.target; node && node !== root; node = node.parentNode) {
        const handler = node.pickleOn?.[type];
        if (handler) return void handler(event);
      }
    });
  }
  // Without a listener for touches, Safari never shows a button as pressed.
  root.addEventListener('touchstart', () => {}, { passive: true });
}

/** Makes [from] look like [to], keeping every element that can stay: the focus, VoiceOver's place and the scrolling survive. */
export function morph(from, to) {
  if (from.nodeName !== to.nodeName || from.pickleKey !== to.pickleKey) return void from.replaceWith(to);
  if (from.nodeType === Node.TEXT_NODE) return void (from.data !== to.data && (from.data = to.data));
  from.pickleOn = to.pickleOn;
  for (const { name } of [...from.attributes]) if (!to.hasAttribute(name)) from.removeAttribute(name);
  for (const { name, value } of to.attributes) {
    if (from.getAttribute(name) === value) continue;
    if (name === 'style') from.style.cssText = value; // The page's own rules forbid it as an attribute.
    else from.setAttribute(name, value);
  }
  // What is being typed is hers until she is done.
  if ('value' in from && from.nodeName !== 'BUTTON' && from !== document.activeElement && from.value !== to.value) from.value = to.value;
  morphChildren(from, [...to.childNodes]);
}

export function morphChildren(parent, wanted) {
  wanted.forEach((next, i) => {
    let now = parent.childNodes[i];
    if (next.pickleKey !== undefined && now?.pickleKey !== next.pickleKey) {
      const kept = [...parent.childNodes].slice(i + 1).find((it) => it.pickleKey === next.pickleKey && it.nodeName === next.nodeName);
      if (kept) parent.insertBefore(kept, now), (now = kept);
      else if (now) return void parent.insertBefore(next, now);
    }
    if (now) morph(now, next);
    else parent.append(next);
  });
  while (parent.childNodes.length > wanted.length) parent.lastChild.remove();
}

export function draw(parent, ...children) {
  morphChildren(parent, [...h('div', null, ...children).childNodes]);
}
