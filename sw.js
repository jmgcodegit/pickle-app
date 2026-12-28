/**
 * Keeps the whole app on the phone, so it opens without a connection.
 *
 * FILES is every file with a fingerprint of its contents, written by stamp.mjs before publishing. A new version is fetched whole, each file is
 * checked against its fingerprint, and only then is it kept: a half-published or half-fetched one never counts. It waits until the page says that
 * nothing is being typed (js/ui/update.js), and then the page starts afresh, so old and new files never meet.
 */
const FILES = {
  "css/app.css": "bxcDm0Mw5r4IyEUt",
  "css/ask.css": "vP6pKb63zuP2edQ0",
  "css/comfort.css": "NAR9TKxXo6y6KBCs",
  "css/feeds.css": "Z+xyq8f2mG+s1SsZ",
  "css/midwife.css": "spJooB8i5fIx2JUl",
  "css/notes.css": "0ZDwCkOfTl6aBhMT",
  "css/settings.css": "SrDvHpcWkZUOGD9R",
  "css/slot.css": "w/hEh27wlLIf3frB",
  "css/stats.css": "2qJxId5VmM3qqwLh",
  "css/typical.css": "SlahMgY+bhejDTuD",
  "css/wide.css": "R3XiSuSsAQ5sLVI9",
  "fonts/atkinson.woff2": "CqGc5JPY/QZUMuS9",
  "icons/icon-180.png": "1JE+TKuhvdjcVL2c",
  "icons/icon-192.png": "DfTEnSMr/IvKARIl",
  "icons/icon-512.png": "fXvftE7zN+B58cVL",
  "icons/icon-maskable-512.png": "0I5JexYoiLIZdg0V",
  "index.html": "fk713B+Z48yoh8HX",
  "js/ago.js": "qMYBe60yHjTqNpDd",
  "js/app.js": "qdVzL3SIT4O5TsE6",
  "js/ask.js": "dZTashnuXIueg7Z1",
  "js/call.js": "ZJwJ8mtMzEObAnAY",
  "js/comfort.js": "N/Paul/D+dJrYf7b",
  "js/counting.js": "MdNDLp4IdrNnw2lx",
  "js/domain.js": "XSzE4YyQ8TckdkPd",
  "js/feedlane.js": "0NQU7yCbHkAJQ1RT",
  "js/format.js": "xEcp+QxaMu7J6izk",
  "js/guide.js": "gDbwHtPDrjFQ0j8p",
  "js/handover.js": "TZgAZDbfTUqwZ7Vw",
  "js/latest.js": "4QAozBT1wYTcCgEc",
  "js/log.js": "ntTk4uazg/rUCiBA",
  "js/marked.js": "8cJtInE7UdIegYzT",
  "js/meaning.js": "b1fNAICHs6L2b49C",
  "js/midwife.js": "o13CH7XAn1d+V5Q7",
  "js/parser/parser.js": "CYei/QzFE8tA99jT",
  "js/people.js": "rYP9xoz9msTYU7QF",
  "js/push.js": "RCmWFPhOk+m8mdmD",
  "js/qr.js": "CDt5sGghIfySnrh2",
  "js/rights.js": "O/HTwWtE8WLm/lix",
  "js/share/bytes.js": "tCkpX8XtwgvGT/yY",
  "js/share/engine.js": "uCMj/VFaq4kGo5tw",
  "js/share/family.js": "eT8yFST/FHbCPi4r",
  "js/share/firebase.js": "QkBsNp8f6AZzAn5O",
  "js/share/item.js": "NcRnKbqPOLip/y/V",
  "js/share/ledger.js": "117tmKIBSBjtDJBB",
  "js/share/settle.js": "aBGy8U1DYVfj5tqf",
  "js/share/vault.js": "g/n5V7d98rul/UBh",
  "js/sittings.js": "OGHbjO6mF1ZDxMuE",
  "js/stats.js": "995rFu16HrXeimzx",
  "js/store.js": "71vy4TOAFMB+ynZA",
  "js/targets.js": "DbUMFYcKD1yQgAlr",
  "js/targetwords.js": "PuOumlCvgWl8veqi",
  "js/trends.js": "cg5acB+JvWoe0L7N",
  "js/typical.js": "T5u9aXkb6TEKToCr",
  "js/ui/admin.js": "jv71+hMaBVBOsDPy",
  "js/ui/ask.js": "ps4bt4t5GZ5qlu6L",
  "js/ui/bits.js": "BnE+xuo3+2OzLPsk",
  "js/ui/call.js": "SYmyH2OHPU2wMZoy",
  "js/ui/camera.js": "TZ0m1jqyb6YXrqqL",
  "js/ui/charts.js": "m43ky1gpICtcLKQq",
  "js/ui/comfort.js": "5lslqU+sZ5QDSAI9",
  "js/ui/device.js": "nwBhA5EpwPjP7vQ5",
  "js/ui/dom.js": "zCuvcatr9zSkbh/L",
  "js/ui/drag.js": "2rUngGU3Wyygg5WE",
  "js/ui/early.js": "I5e+MWLaWfnpFrBj",
  "js/ui/editor.js": "+9qE38+nNAV9fu1z",
  "js/ui/fever.js": "krOzAA2EFmdRie3Q",
  "js/ui/gap.js": "U1to1ArBt3j+x8E9",
  "js/ui/grid.js": "cP7gXdUgwa7+xfnP",
  "js/ui/guide.js": "drMbKSq+K6UlXohn",
  "js/ui/handover.js": "SLqbl8vDihZ/7Qeh",
  "js/ui/install.js": "cfe7zj8zWmGy50Rj",
  "js/ui/join.js": "S8qeBAsAzaT1VuCP",
  "js/ui/keys.js": "0Wgahzx3ssTjFs17",
  "js/ui/marked.js": "25jE7ktLSoPh2o3Z",
  "js/ui/marks.js": "O2DKAGPxGhz/Lnf5",
  "js/ui/may.js": "Sid794YUo0g4MPvB",
  "js/ui/meaning.js": "fROhJDdZ1PQC5AdI",
  "js/ui/midwife.js": "uZlq0GbMxeZnbKVu",
  "js/ui/milk.js": "Q57N/KoLma0KufOq",
  "js/ui/note.js": "G4xTjYCYAC/6uI04",
  "js/ui/notice.js": "wYSEPY2d2qDWbndA",
  "js/ui/now.js": "CiXuAr1I3vpn0SIw",
  "js/ui/partof.js": "dX77gkvIQs9D2VG5",
  "js/ui/people.js": "E/CiA4ckh+m7/u/q",
  "js/ui/pictures.js": "gzfQB9leY+d8ULa0",
  "js/ui/prefs.js": "hdA2KEj2jiDEvkUJ",
  "js/ui/pretend.js": "QRfZh24qWDcZmxqt",
  "js/ui/questions.js": "ZoMT/8xVEtqxk4yU",
  "js/ui/quick.js": "DvXZNdgGD9yqz1hI",
  "js/ui/remind.js": "BwcKfosqYgIsdqCh",
  "js/ui/ribbon.js": "tFpaiJQaWlGWB68F",
  "js/ui/say.js": "OTfeiPYyNObdUiAU",
  "js/ui/settings.js": "UVzxdOgoABQVwed3",
  "js/ui/settings/about.js": "vUgqBSRowNReVvc5",
  "js/ui/settings/baby.js": "lKDbjai6dWbZR91a",
  "js/ui/settings/backups.js": "QW/kYEvIv2q7vIh/",
  "js/ui/settings/category.js": "07Af2B8P21kKwpoW",
  "js/ui/settings/credits.js": "KZwQfTE1zayjTj2y",
  "js/ui/settings/help.js": "mPVVTl9FJg/zCPQG",
  "js/ui/settings/look.js": "w/iUkxEIXtk/HJe8",
  "js/ui/settings/reminders.js": "bpuPtrYezVdndm5k",
  "js/ui/settings/saving.js": "zuDaxGEPaQWK1gI6",
  "js/ui/settings/sharing.js": "/hKfpNsJMKvlo4kM",
  "js/ui/settings/tracking.js": "uBnA+hl/8aNag3UP",
  "js/ui/sharing.js": "CszPCqIo8PysLcyr",
  "js/ui/shell.js": "TYAid1y/htiuPzvg",
  "js/ui/size.js": "1h8eBnk4qpbrZYoT",
  "js/ui/slot.js": "FlffUpTslraRc+u3",
  "js/ui/sources.js": "1WyPtNC9ik93ynlz",
  "js/ui/summary.js": "YG2vOtiyqhrVDTG7",
  "js/ui/timeline.js": "9UND8wCadHib68Im",
  "js/ui/typical.js": "vAkW0PsUVWOXGuBd",
  "js/ui/update.js": "dwdIrgJg8WE6aSM+",
  "js/ui/weight.js": "DBCB2CswJpv7v79b",
  "js/vendor/jsqr.js": "vEDIoVGWI2sjFNsI",
  "js/version.js": "kJtKyjehG1iTxEPJ",
  "js/weights.js": "C5/hsfXA8qZ5NOoj",
  "js/words.js": "pmDeeZ/pCNOgrppl",
  "licences/licence_atkinson.txt": "rKakKFgJZdIpfRtx",
  "licences/licence_jsqr.txt": "xllut76FgcGL5zbI",
  "licences/licence_lucide.txt": "tJUEe9k6mwaRNREH",
  "manifest.webmanifest": "fR4i2TozSWdl8NUV"
};

const HERE = new URL('./', self.location).pathname;
const VERSION = `pickle ${HERE} ${hash(JSON.stringify(FILES))}`;

/** Short, and only to tell versions apart. */
function hash(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(36);
}

const base64 = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes)));

async function fetched(name) {
  const response = await fetch(new URL(name, self.registration.scope), { cache: 'no-cache', credentials: 'omit' });
  if (!response.ok || response.redirected) throw new Error(`${name} isn't there`);
  const print = base64(await crypto.subtle.digest('SHA-256', await response.clone().arrayBuffer())).slice(0, 16);
  if (print !== FILES[name]) throw new Error(`${name} is from another version`);
  return response;
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const names = Object.keys(FILES);
    const responses = await Promise.all(names.map(fetched));
    const cache = await caches.open(VERSION);
    await Promise.all(names.map((name, i) => cache.put(new URL(name, self.registration.scope), responses[i])));
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const old = (await caches.keys()).filter((name) => name.startsWith(`pickle ${HERE} `) && name !== VERSION);
    await Promise.all(old.map((name) => caches.delete(name)));
  })());
});

self.addEventListener('message', (event) => {
  if (event.data === 'take over') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin || !url.pathname.startsWith(HERE)) return;
  const name = event.request.mode === 'navigate' && ['', 'index.html'].includes(url.pathname.slice(HERE.length)) ? 'index.html' : url.pathname.slice(HERE.length);
  if (!(name in FILES)) return;
  event.respondWith((async () => {
    const cache = await caches.open(VERSION);
    return (await cache.match(new URL(name, self.registration.scope))) ?? fetch(event.request);
  })());
});

/**
 * Reminders, sent by the Android phone (js/push.js). The message is in Apple's own form (webkit.org/blog/16535), so that iOS can show it even without
 * this worker. Then `event.notification` is what it is about to show, and showNotification only changes that: there's never a second one.
 * iOS cancels the reminders of an app that keeps showing nothing, so there's always something to show.
 */
self.addEventListener('push', (event) => event.waitUntil(remind(event)));

function said(event) {
  if (event.notification) return event.notification;
  try { return event.data.json().notification ?? {}; } catch { return {}; }
}

async function remind(event) {
  const { title, body, tag: kind } = said(event);
  const words = (value, usual) => (typeof value === 'string' && value ? value : usual);
  const tag = words(kind, 'feed');
  const text = words(body, 'Open Pickle to see when the last one was.');
  const there = () => self.registration.getNotifications({ tag }).catch(() => []);
  const old = await there();
  // Two Android phones say the same thing: once is loud enough.
  const again = old.some((it) => it.body === text);
  await self.registration.showNotification(words(title, 'Time for a feed?'), {
    body: text, tag, lang: 'en-GB', icon: 'icons/icon-192.png', silent: again, renotify: !again,
    // Needed when iOS shows it by itself. Otherwise the tap comes to us, and an app that is already open isn't started afresh.
    ...(event.notification ? { navigate: new URL('#feed', self.registration.scope).href } : {}),
  });
  // The tag should make the new one take the old one's place. iOS doesn't do that yet (webkit.org/b/258922), so there the old one is taken away.
  if (event.notification || (await there()).length > old.length) for (const it of old) it.close();
  await tellPages(`reminded: ${tag}`);
}

const pages = async () => (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).filter((it) => it.url.startsWith(self.registration.scope));
const tellPages = async (what) => { for (const page of await pages()) page.postMessage(what); };

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil((async () => {
    const [page] = await pages();
    await (page ? page.focus() : self.clients.openWindow(self.registration.scope));
  })());
});

/** iOS doesn't say so (yet), and only the app itself can send the new address. It looks whenever it is opened; this is for one that is open already. */
self.addEventListener('pushsubscriptionchange', (event) => event.waitUntil((async () => {
  const key = event.oldSubscription?.options?.applicationServerKey;
  if (!event.newSubscription && key) await self.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }).catch(() => {});
  await tellPages('new address');
})()));
