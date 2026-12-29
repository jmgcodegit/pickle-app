/**
 * Keeps the whole app on the phone, so it opens without a connection.
 *
 * FILES is every file with a fingerprint of its contents, written by stamp.mjs before publishing. A new version is fetched whole, each file is
 * checked against its fingerprint, and only then is it kept: a half-published or half-fetched one never counts. It waits until the page says that
 * nothing is being typed (js/ui/update.js), and then the page starts afresh, so old and new files never meet.
 */
const FILES = {
  "css/app.css": "sC8L3EPn16MHfuIx",
  "css/ask.css": "vP6pKb63zuP2edQ0",
  "css/celebrate.css": "gK4oAeqBp8n3QRYN",
  "css/chapter.css": "dK1FibNUl33hF+rR",
  "css/comfort.css": "NAR9TKxXo6y6KBCs",
  "css/faces.css": "Lb/Xb+6fzeRjzmnn",
  "css/feeds.css": "Z+xyq8f2mG+s1SsZ",
  "css/medicines.css": "ubcZFvyNfcGKr6MX",
  "css/midwife.css": "spJooB8i5fIx2JUl",
  "css/notes.css": "0ZDwCkOfTl6aBhMT",
  "css/private.css": "bGhvLvqLbQdPvvGV",
  "css/pump.css": "lS7pMEur4oAz1X+y",
  "css/settings.css": "0HCi0bc7/Jmkf6jk",
  "css/slot.css": "HJtEEF+Z4rFPlBJf",
  "css/stats.css": "2qJxId5VmM3qqwLh",
  "css/tasks.css": "IR/Ph5k02il+WRHi",
  "css/typical.css": "SlahMgY+bhejDTuD",
  "css/wide.css": "2VtVZQfmP4s9CDkO",
  "fonts/atkinson.woff2": "CqGc5JPY/QZUMuS9",
  "icons/icon-180.png": "1JE+TKuhvdjcVL2c",
  "icons/icon-192.png": "DfTEnSMr/IvKARIl",
  "icons/icon-512.png": "fXvftE7zN+B58cVL",
  "icons/icon-maskable-512.png": "0I5JexYoiLIZdg0V",
  "index.html": "OiXCoN+DqaK0UcZ/",
  "js/ago.js": "qMYBe60yHjTqNpDd",
  "js/animals.js": "SDbB7H3BKnq+CXG3",
  "js/app.js": "nT/4ToOmppzAjvhz",
  "js/ask.js": "HuNqR3rwJLTt47Vv",
  "js/call.js": "nMOu8mrfvXcRXVp4",
  "js/changelog.js": "hLJlwdeU4PIUMIA4",
  "js/comfort.js": "N/Paul/D+dJrYf7b",
  "js/counting.js": "MdNDLp4IdrNnw2lx",
  "js/domain.js": "D61mxBi3hopKuhGE",
  "js/faces.js": "uZOHz4QSUVI9rvEP",
  "js/feedlane.js": "0NQU7yCbHkAJQ1RT",
  "js/firstchapter.js": "QNnpiV75p0ordfI0",
  "js/format.js": "xEcp+QxaMu7J6izk",
  "js/guide.js": "gDbwHtPDrjFQ0j8p",
  "js/handover.js": "YnsQCAX1OTRvJrFA",
  "js/latest.js": "4QAozBT1wYTcCgEc",
  "js/log.js": "rJV1Fp5gcS73ZjMH",
  "js/marked.js": "B/RhKs9bMUuXP9Jm",
  "js/meaning.js": "lf6Ae/8PEkoe9dD7",
  "js/medicineadvice.js": "iLe+VLh8v2s2auDp",
  "js/medicineart.js": "nfEB1YxPtAQQDN4T",
  "js/medicinebook.js": "r22/QluyktXgwyvr",
  "js/medicinedraft.js": "VjqbRG3bxoTv92bc",
  "js/medicinelabel.js": "2+ZZwNLOSi6hgp1l",
  "js/medicinelist.js": "4mWNGp2kxCmI7GEQ",
  "js/medicinelooks.js": "Tx+y5wSph3V4b9u1",
  "js/medicinenudges.js": "zkwjTg2TvIpxRWDt",
  "js/medicinepush.js": "F/nMkxd8xehrjRSv",
  "js/medicines.js": "Op7dHVBAmFYzW6ii",
  "js/medicinetimes.js": "jaZKOyV85iKhq2Ge",
  "js/medicinewords.js": "IKCNtrGGSwaXrcyc",
  "js/midwife.js": "o13CH7XAn1d+V5Q7",
  "js/parser/parser.js": "919J1AbFYJgahdvB",
  "js/people.js": "+efS+N+pF25swBu6",
  "js/private.js": "RAGmSKAA9o2CdxU9",
  "js/privately.js": "6Yl+Ar/TVwa2LDkc",
  "js/pump.js": "LVoEc8GwnQ+3BSYX",
  "js/pumpadvice.js": "qLRurffeue4xSqI4",
  "js/pumping.js": "Z8wqEJaoG3iRtGMm",
  "js/push.js": "RquGNONuE3+7ir5c",
  "js/qr.js": "CDt5sGghIfySnrh2",
  "js/reader.js": "dyzUQM7tUt8LRZPz",
  "js/readpicture.js": "PrMYC/OfPQ/OUIJ8",
  "js/readytasks.js": "tfJpQwz+f8PstxVK",
  "js/rights.js": "uRbsPQM8E5t4HdXU",
  "js/share/bytes.js": "tCkpX8XtwgvGT/yY",
  "js/share/doc.js": "LWopSyJ3X99cncPN",
  "js/share/engine.js": "uCMj/VFaq4kGo5tw",
  "js/share/family.js": "eT8yFST/FHbCPi4r",
  "js/share/firebase.js": "QkBsNp8f6AZzAn5O",
  "js/share/handed.js": "V/cdMt0LKRXmzjhP",
  "js/share/item.js": "iuZLFe3ki/lEeFZk",
  "js/share/ledger.js": "F5kwkdJIpr7tJ4J+",
  "js/share/settle.js": "aBGy8U1DYVfj5tqf",
  "js/share/vault.js": "g/n5V7d98rul/UBh",
  "js/sittings.js": "OGHbjO6mF1ZDxMuE",
  "js/space.js": "fTiQtD1Hs0evozIl",
  "js/stats.js": "M97nzEBS4XGCurUp",
  "js/store.js": "71vy4TOAFMB+ynZA",
  "js/targets.js": "DbUMFYcKD1yQgAlr",
  "js/targetwords.js": "PuOumlCvgWl8veqi",
  "js/taskbook.js": "jtxzqax8XXPXWSPU",
  "js/tasks.js": "qfCXuC9fsk6aVCqy",
  "js/trends.js": "cg5acB+JvWoe0L7N",
  "js/typical.js": "T5u9aXkb6TEKToCr",
  "js/ui/admin.js": "jv71+hMaBVBOsDPy",
  "js/ui/ask.js": "ps4bt4t5GZ5qlu6L",
  "js/ui/bits.js": "BXjWYOP86LtgLHpY",
  "js/ui/call.js": "SYmyH2OHPU2wMZoy",
  "js/ui/camera.js": "TZ0m1jqyb6YXrqqL",
  "js/ui/celebrate.js": "nTYyb6VNMHgFHGJg",
  "js/ui/chapter.js": "SlDFiVLcJZgx5kfq",
  "js/ui/chapterart.js": "5Eb/8YZ9m9MTB0ra",
  "js/ui/chaptermotion.js": "LKHgMP45jHCgXPDH",
  "js/ui/chapterpages.js": "UmLFnBlTdpQbU+0H",
  "js/ui/charts.js": "m43ky1gpICtcLKQq",
  "js/ui/clock.js": "df09uF2R+Q/w4sd6",
  "js/ui/comfort.js": "5lslqU+sZ5QDSAI9",
  "js/ui/device.js": "nwBhA5EpwPjP7vQ5",
  "js/ui/dom.js": "XVK4Ov7e9pPaIkgp",
  "js/ui/drag.js": "2rUngGU3Wyygg5WE",
  "js/ui/early.js": "I5e+MWLaWfnpFrBj",
  "js/ui/editor.js": "UfOdenhX95uiMqNs",
  "js/ui/face.js": "rsZyQ723782Q692f",
  "js/ui/facepage.js": "5jcqvLVT2YvyYdTY",
  "js/ui/fever.js": "krOzAA2EFmdRie3Q",
  "js/ui/gap.js": "U1to1ArBt3j+x8E9",
  "js/ui/grid.js": "LS6Ron6m+dtNcTzy",
  "js/ui/guide.js": "drMbKSq+K6UlXohn",
  "js/ui/handover.js": "aCsxOna3OA2LVcbM",
  "js/ui/install.js": "cfe7zj8zWmGy50Rj",
  "js/ui/join.js": "S8qeBAsAzaT1VuCP",
  "js/ui/keys.js": "P2IFVeJw9tsd6kW+",
  "js/ui/linger.js": "LA/SmxQF9NQ56FnC",
  "js/ui/lookpicture.js": "MarZ56/6rHQgnLCF",
  "js/ui/marked.js": "4JJBpEhspKd0Oge3",
  "js/ui/marks.js": "oEcM6DFo8iuMivw5",
  "js/ui/may.js": "Sid794YUo0g4MPvB",
  "js/ui/meaning.js": "TEwi3gz4G2+sqw3X",
  "js/ui/medicineeditor.js": "F6NRCkG3hhnDuDwP",
  "js/ui/medicinelook.js": "2c/t/wsywuXT1FUa",
  "js/ui/medicinepage.js": "r1ZeG+pCM0Rk1S0U",
  "js/ui/medicineparts.js": "P3a3VGbxy+jMZY9O",
  "js/ui/medicinepaste.js": "Y3JNw35s3lba7Mzg",
  "js/ui/medicinepicture.js": "3dSf2phlDer+OJlk",
  "js/ui/medicineremind.js": "us3KkoCU7FET/8cn",
  "js/ui/medicines.js": "r0QidCGiStlqeGju",
  "js/ui/medicinetaking.js": "T4f+JvsPvp3ng/dp",
  "js/ui/medicinetick.js": "Krm1lxjRrNLsJwzu",
  "js/ui/midwife.js": "uZlq0GbMxeZnbKVu",
  "js/ui/milk.js": "Q57N/KoLma0KufOq",
  "js/ui/note.js": "ch5InOyGO/uvDDn5",
  "js/ui/notice.js": "wYSEPY2d2qDWbndA",
  "js/ui/now.js": "gWMtitOYvYosm/iX",
  "js/ui/partof.js": "dX77gkvIQs9D2VG5",
  "js/ui/people.js": "em6zvbzhETpWSrN/",
  "js/ui/pictures.js": "Jfn0ISBmvctgZ1Na",
  "js/ui/prefs.js": "/S8NKs08rZ7uDFEX",
  "js/ui/pretend.js": "N3uKK7LkzeBQ0Hrp",
  "js/ui/pretendprivate.js": "B6NFOA+QX3F07Mn7",
  "js/ui/pretendtasks.js": "jnEsmS4NoqvwCF43",
  "js/ui/private.js": "OFxPS3FkBeaswBv5",
  "js/ui/pump.js": "c6dCFaXUVyXacbyC",
  "js/ui/pumpcard.js": "1MQ0PgKP1xQYkfT9",
  "js/ui/pumpplan.js": "BFbsOtGw3wY1MsYr",
  "js/ui/questions.js": "ZoMT/8xVEtqxk4yU",
  "js/ui/quick.js": "DvXZNdgGD9yqz1hI",
  "js/ui/remind.js": "JYChP4ihI8AjtWfZ",
  "js/ui/ribbon.js": "WMwrwO0ZNF8E1rcE",
  "js/ui/say.js": "BlA1dzJST0oIhuIQ",
  "js/ui/settings.js": "o5azRxAz7oi0rq34",
  "js/ui/settings/about.js": "1M4LtXdz31ULTuyh",
  "js/ui/settings/baby.js": "lKDbjai6dWbZR91a",
  "js/ui/settings/backups.js": "UW7mBjW13v7q0Bol",
  "js/ui/settings/category.js": "07Af2B8P21kKwpoW",
  "js/ui/settings/credits.js": "1mGp6MSxSid03Vb2",
  "js/ui/settings/help.js": "pHi8c3k/A9Pbwbb/",
  "js/ui/settings/look.js": "w/iUkxEIXtk/HJe8",
  "js/ui/settings/reminders.js": "bpuPtrYezVdndm5k",
  "js/ui/settings/saving.js": "zuDaxGEPaQWK1gI6",
  "js/ui/settings/sharing.js": "wywwrRmmUCf3rkH+",
  "js/ui/settings/tracking.js": "zOuxQigY0q1h8MUN",
  "js/ui/sharing.js": "O5xw8F0TIM/PwbrC",
  "js/ui/shell.js": "1vflBzsge4DDGOXd",
  "js/ui/size.js": "1h8eBnk4qpbrZYoT",
  "js/ui/slot.js": "h8T9F23Hv7aEAvjh",
  "js/ui/sources.js": "1WyPtNC9ik93ynlz",
  "js/ui/summary.js": "VqD1SDnSnY62PKFD",
  "js/ui/taskeditor.js": "xr8MjSJJ3JlubJFs",
  "js/ui/taskpage.js": "jfLrWyuqzDMlUkrF",
  "js/ui/tasks.js": "goV6ESCEEqhxgY4r",
  "js/ui/taskwork.js": "P3331wK5M+9NQhLj",
  "js/ui/timeline.js": "MH0BGGJILBvw+VQC",
  "js/ui/typical.js": "vAkW0PsUVWOXGuBd",
  "js/ui/update.js": "J4+bDcE2LW+pskTd",
  "js/ui/weight.js": "DBCB2CswJpv7v79b",
  "js/vendor/jsqr.js": "vEDIoVGWI2sjFNsI",
  "js/version.js": "i5th2LUUBpa+dY8t",
  "js/weights.js": "C5/hsfXA8qZ5NOoj",
  "js/words.js": "6ukcAbuLwhC0lD5X",
  "licences/licence_atkinson.txt": "rKakKFgJZdIpfRtx",
  "licences/licence_jsqr.txt": "xllut76FgcGL5zbI",
  "licences/licence_lucide.txt": "tJUEe9k6mwaRNREH",
  "licences/licence_tesseract.txt": "PZg7eeWEXwW/2/MO",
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

/** What a tap on a reminder opens, by its tag. */
const OPENS = { feed: '#feed', pump: '#pump', task: '#task', medicine: '#medicines' };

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
  const usual = tag === 'medicine' ? ['Something is due', 'Tap to see what.'] : tag === 'pump' ? ['Time to pump, if it suits', 'Tap to log it.'] : tag === 'task' ? ['Something to do', 'Tap to see it.'] : ['Time for a feed?', 'Open Pickle to see when the last one was.'];
  const text = words(body, usual[1]);
  const there = () => self.registration.getNotifications({ tag }).catch(() => []);
  const old = await there();
  // Two Android phones say the same thing: once is loud enough.
  const heading = words(title, usual[0]);
  const again = old.some((it) => it.body === text && it.title === heading);
  await self.registration.showNotification(heading, {
    body: text, tag, lang: 'en-GB', icon: 'icons/icon-192.png', silent: again, renotify: !again,
    // Needed when iOS shows it by itself. Otherwise the tap comes to us, and an app that is already open isn't started afresh.
    ...(event.notification ? { navigate: new URL(OPENS[tag] ?? '#feed', self.registration.scope).href } : {}),
  });
  // The tag should make the new one take the old one's place. iOS doesn't do that yet (webkit.org/b/258922), so there the old one is taken away.
  if (event.notification || (await there()).length > old.length) for (const it of old) it.close();
  await tellPages(`reminded: ${tag}`);
}

const pages = async () => (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).filter((it) => it.url.startsWith(self.registration.scope));
const tellPages = async (what) => { for (const page of await pages()) page.postMessage(what); };

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const { tag } = event.notification;
  event.waitUntil((async () => {
    const [page] = await pages();
    // Whoever is reminded to pump is there to log it: js/ui/pump.js opens the sheet, js/ui/tasks.js and js/ui/medicines.js their lists.
    if (page && OPENS[tag]) page.postMessage(`open: ${OPENS[tag].slice(1)}`);
    await (page ? page.focus() : self.clients.openWindow(new URL(OPENS[tag] ?? '', self.registration.scope).href));
  })());
});

/** iOS doesn't say so (yet), and only the app itself can send the new address. It looks whenever it is opened; this is for one that is open already. */
self.addEventListener('pushsubscriptionchange', (event) => event.waitUntil((async () => {
  const key = event.oldSubscription?.options?.applicationServerKey;
  if (!event.newSubscription && key) await self.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }).catch(() => {});
  await tellPages('new address');
})()));
