/** Keeps the page to what can be seen: above the keyboard, and with letters no larger than still fit. */
const LARGEST = 1.55 * 17;

function letters() {
  const root = document.documentElement;
  root.style.fontSize = '';
  if (parseFloat(getComputedStyle(root).fontSize) > LARGEST) root.style.fontSize = `${LARGEST}px`;
}

const isField = (node) => node?.matches?.('input, textarea');

function room() {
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
  window.visualViewport?.addEventListener('resize', room);
  window.visualViewport?.addEventListener('scroll', room);
  document.addEventListener('focusin', (event) => isField(event.target) && setTimeout(room, 350));
  document.addEventListener('focusout', () => setTimeout(() => {
    room();
    // Safari can leave the page pushed up after the keyboard has gone.
    if (!isField(document.activeElement)) window.scrollTo(0, 0);
  }, 50));
  document.addEventListener('visibilitychange', () => document.hidden || letters());
  // Two fingers, or two quick taps, shouldn't change the size of buttons used in the dark. The phone's own zoom still works.
  for (const type of ['gesturestart', 'dblclick']) document.addEventListener(type, (event) => event.preventDefault(), { passive: false });
}
