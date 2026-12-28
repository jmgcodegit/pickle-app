/** Keeps the page to what can be seen: above the keyboard, and with letters no larger than still fit. */
const LARGEST = 1.55 * 17;

function letters() {
  const root = document.documentElement;
  root.style.fontSize = '';
  if (parseFloat(getComputedStyle(root).fontSize) > LARGEST) root.style.fontSize = `${LARGEST}px`;
}

/** The rail with the places, in css/wide.css. */
const RAIL = 88;

/**
 * How much room there is, for css/wide.css and whoever puts things beside each other: 'one' has the places at the side, 'two' and 'three' have room for so many columns.
 * Null is a phone, also lying down, and a small window: nothing there differs from what it was before there were larger ones. Large letters need more room.
 */
export const room = () => document.documentElement.dataset.room ?? null;

let onRoom = () => {};
function lookAtRoom() {
  const root = document.documentElement;
  const across = (innerWidth - RAIL) / parseFloat(getComputedStyle(root).fontSize);
  const next = innerWidth < 700 || innerHeight < 500 ? null : innerWidth >= 1080 && across >= 57 ? 'three' : across >= 40 ? 'two' : 'one';
  if (next === room()) return;
  if (next) root.dataset.room = next; else delete root.dataset.room;
  onRoom();
}

/** [then] is called whenever there is more or less room than before: a window made larger, an iPad turned round. */
export const whenRoomChanges = (then) => { onRoom = then; };

const isField = (node) => node?.matches?.('input, textarea');

function keyboard() {
  const seen = window.visualViewport;
  if (!seen || seen.scale > 1.01) return; // Zoomed in by hand: leave everything where it is.
  const root = document.documentElement;
  const typing = window.innerHeight - seen.height > 120 && isField(document.activeElement);
  root.style.setProperty('--top', typing ? `${seen.offsetTop}px` : '0px');
  root.style.setProperty('--height', typing ? `${seen.height}px` : '100%');
  root.classList.toggle('typing', typing);
  const page = document.body.style;
  page.top = typing ? `${seen.offsetTop}px` : '';
  page.bottom = typing ? 'auto' : '';
  page.height = typing ? `${seen.height}px` : '';
  if (typing) document.activeElement.scrollIntoView({ block: 'nearest' });
}

export function fitToScreen() {
  letters();
  lookAtRoom();
  addEventListener('resize', lookAtRoom);
  window.visualViewport?.addEventListener('resize', keyboard);
  window.visualViewport?.addEventListener('scroll', keyboard);
  document.addEventListener('focusin', (event) => isField(event.target) && setTimeout(keyboard, 350));
  document.addEventListener('focusout', () => setTimeout(() => {
    keyboard();
    // Safari can leave the page pushed up after the keyboard has gone.
    if (!isField(document.activeElement)) window.scrollTo(0, 0);
  }, 50));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { letters(); lookAtRoom(); } });
  // Two fingers, or two quick taps, shouldn't change the size of buttons used in the dark. The phone's own zoom still works.
  for (const type of ['gesturestart', 'dblclick']) document.addEventListener(type, (event) => event.preventDefault(), { passive: false });
}
