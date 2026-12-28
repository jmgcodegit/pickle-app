/** Reads a QR code with the camera. Nothing is kept or sent: each picture is looked at on the phone, and forgotten. */
import { h } from './dom.js';
import { device } from './device.js';

const EVERY = 180;
const SIZE = 640;
let decoder = null;

/** Another quarter of a megabyte, so only fetched by whoever scans. */
const loadDecoder = () => (decoder ??= new Promise((resolve, reject) => {
  const script = h('script', { src: new URL('../vendor/jsqr.js', import.meta.url).href });
  script.addEventListener('load', () => resolve(window.jsQR));
  script.addEventListener('error', () => { decoder = null; reject(new Error('no decoder')); });
  document.head.append(script);
}));

/** [onCode] gets each text found, and answers true once it is the right one. */
export function watchForCode({ onCode, onChange }) {
  const video = h('video', { playsinline: true, muted: true, autoplay: true, 'aria-label': 'What the camera sees' });
  video.muted = true;
  const canvas = document.createElement('canvas');
  const watch = { video, problem: null, stop };
  let stream = null;
  let stopped = false;

  function stop() {
    stopped = true;
    stream?.getTracks().forEach((it) => it.stop());
    video.srcObject = null;
    document.removeEventListener('visibilitychange', hidden);
  }
  const fail = (words) => { stop(); watch.problem = words; onChange(); };
  const hidden = () => document.hidden && fail('The camera was turned off. Go back, then scan again.');

  async function look(jsQR) {
    if (stopped) return;
    if (video.readyState >= 2 && video.videoWidth) {
      const side = Math.min(video.videoWidth, video.videoHeight);
      canvas.width = canvas.height = Math.min(side, SIZE);
      const context = canvas.getContext('2d', { willReadFrequently: true });
      context.drawImage(video, (video.videoWidth - side) / 2, (video.videoHeight - side) / 2, side, side, 0, 0, canvas.width, canvas.height);
      const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
      const found = jsQR(data, canvas.width, canvas.height, { inversionAttempts: 'attemptBoth' });
      if (found?.data && (await onCode(found.data))) return;
    }
    setTimeout(() => look(jsQR), EVERY);
  }

  (async () => {
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error(), { name: 'NotFoundError' });
      const ready = loadDecoder();
      ready.catch(() => {});
      stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 1280 } } });
      if (stopped) return void stream.getTracks().forEach((it) => it.stop());
      video.srcObject = stream;
      // Facing whoever sits there, it is easier to aim as in a mirror. The picture that is read stays as it is.
      if (device === 'computer') video.classList.add('mirrored');
      document.addEventListener('visibilitychange', hidden);
      await video.play().catch(() => {});
      look(await ready);
    } catch (error) {
      if (stopped) return;
      fail(error.name === 'NotAllowedError' ? 'The camera isn’t allowed. You can ask for the invite as text, and paste it instead.'
        : 'The camera couldn’t be opened. Go back and try again, or paste the invite instead.');
    }
  })();
  return watch;
}
