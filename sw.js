/**
 * Keeps the whole app on the phone, so it opens without a connection.
 *
 * FILES is every file with a fingerprint of its contents, written by stamp.mjs before publishing. A new version is fetched whole, each file is
 * checked against its fingerprint, and only then is it kept: a half-published or half-fetched one never counts. It waits until the page says that
 * nothing is being typed (js/ui/update.js), and then the page starts afresh, so old and new files never meet.
 */
const FILES = {
  "css/app.css": "3bxzNNd+0ka1wZy/",
  "css/ask.css": "DMF4pjPzL86GbdgZ",
  "css/comfort.css": "NAR9TKxXo6y6KBCs",
  "css/stats.css": "2qJxId5VmM3qqwLh",
  "css/typical.css": "i0tF7D+B++8Wberx",
  "fonts/atkinson.woff2": "CqGc5JPY/QZUMuS9",
  "icons/icon-180.png": "1JE+TKuhvdjcVL2c",
  "icons/icon-192.png": "DfTEnSMr/IvKARIl",
  "icons/icon-512.png": "fXvftE7zN+B58cVL",
  "index.html": "zx2phA9AqMjoLMgh",
  "js/app.js": "hX+i3dPsJ7tzxfYm",
  "js/ask.js": "Bt9B5hQyrXK8JGCY",
  "js/comfort.js": "xqL4oR+K/FIzm69g",
  "js/domain.js": "HZuzcA9Qgjb9miSl",
  "js/format.js": "xNqebUk64WO/SpHP",
  "js/guide.js": "GesN7UcuVmmqPcxZ",
  "js/log.js": "18SxLt9w3mGll03d",
  "js/parser/parser.js": "Pfroze5LwFmQPEgq",
  "js/share/bytes.js": "tCkpX8XtwgvGT/yY",
  "js/share/engine.js": "UEHV43Y+GKjUEaVk",
  "js/share/family.js": "eiOTEPEYJFRkfYMD",
  "js/share/firebase.js": "QkBsNp8f6AZzAn5O",
  "js/share/item.js": "QT7Il1FRqzvLsM26",
  "js/share/ledger.js": "WtOqRBoB5tWA2iAH",
  "js/share/settle.js": "aBGy8U1DYVfj5tqf",
  "js/share/vault.js": "g/n5V7d98rul/UBh",
  "js/stats.js": "C55NX3fWaGoCL1mT",
  "js/store.js": "71vy4TOAFMB+ynZA",
  "js/typical.js": "4374MJS16kCoEXro",
  "js/ui/ask.js": "ps4bt4t5GZ5qlu6L",
  "js/ui/bits.js": "NhoUPTV5gyhQqFmd",
  "js/ui/camera.js": "oJ7puN4e2B+GZ57W",
  "js/ui/charts.js": "yxO4lMdoMCHi6vjA",
  "js/ui/comfort.js": "gy1kmOgPKOYNk9eS",
  "js/ui/dom.js": "zCuvcatr9zSkbh/L",
  "js/ui/early.js": "I5e+MWLaWfnpFrBj",
  "js/ui/editor.js": "yF6MdyqakJpr+ITa",
  "js/ui/gap.js": "U1to1ArBt3j+x8E9",
  "js/ui/grid.js": "bLUvtsYzlrU7s2Mr",
  "js/ui/guide.js": "8vI/sDqb4aV6iU0T",
  "js/ui/install.js": "uJLTaHnYPiSB7DX3",
  "js/ui/join.js": "HkYzk57+fE9k7haR",
  "js/ui/marks.js": "ef2uOwdGuprltIro",
  "js/ui/note.js": "MiNrSyGq8hJ6WImQ",
  "js/ui/now.js": "l6et97rMmi6LM3r5",
  "js/ui/pictures.js": "XmAEfnjU7d1hUC92",
  "js/ui/prefs.js": "xXpucmPCyZen0IjH",
  "js/ui/pretend.js": "JcFNbT0VV8FhrcNO",
  "js/ui/quick.js": "cfylNoqZvdc9u3WQ",
  "js/ui/ribbon.js": "FQ4A0dnLjA0vj6zZ",
  "js/ui/say.js": "OTfeiPYyNObdUiAU",
  "js/ui/settings.js": "xuuwjvb/lZqZ9FLP",
  "js/ui/sharing.js": "IxUtXZ+TVkX2pYNi",
  "js/ui/shell.js": "U7HfT2+QFszGIdIu",
  "js/ui/size.js": "Zh5K9M9Zgax2D7Cb",
  "js/ui/summary.js": "grWBYWScuuXshswf",
  "js/ui/timeline.js": "dvOBGQ+z0+EbXx2i",
  "js/ui/typical.js": "tW3JhSlk0np9INl8",
  "js/ui/update.js": "dwdIrgJg8WE6aSM+",
  "js/vendor/jsqr.js": "vEDIoVGWI2sjFNsI",
  "js/words.js": "pmDeeZ/pCNOgrppl",
  "licences/licence_atkinson.txt": "rKakKFgJZdIpfRtx",
  "licences/licence_jsqr.txt": "xllut76FgcGL5zbI",
  "licences/licence_lucide.txt": "tJUEe9k6mwaRNREH",
  "manifest.webmanifest": "9BTd8zU/d9876Ogi"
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
