// Reminders on this phone. There is no server: the Android phone sends each one itself, straight to Apple, when a feed is due. For that it
// needs to know where to (the browser's push subscription) and the key pair that Apple expects it to sign with. This phone makes both, and
// sends them through the shared room, locked like everything else there. docs/SHARING.md has the Android side of it.
// There can be three wishes, each by itself: about feeds, about when to pump, which goes by the plan in the log, and about tasks. The browser has only one
// address for all, signed for with only one pair of keys.
import { fromBase64, join, toBase64 } from './share/bytes.js'

/** The service worker may still be on its way when the app has only just been added. */
const PATIENCE = 15_000
/** Sent again once a day even if nothing has changed: Android gives up on an address that Apple calls gone, and it may be back. */
const DAILY = 24 * 60 * 60_000
/** How long "Stop sharing" waits for the last word to get through. */
const LAST_WORD = 3_000

/** What stands in the way: 'home', 'push', 'sharing' or 'denied'; null if nothing does. [home]: opened from the Home Screen. */
export function missing({ home, sharing }) {
  if (!home) return 'home'
  if (!('PushManager' in globalThis && 'Notification' in globalThis && navigator.serviceWorker)) return 'push'
  if (!sharing) return 'sharing'
  return Notification.permission === 'denied' ? 'denied' : null
}

/** One thing at a time: a tap on the switch while the address is being looked at. */
let busy = Promise.resolve()
export function alone(work) {
  const done = busy.then(work)
  busy = done.catch(() => {})
  return done
}

const soon = (promise) =>
  Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(new DOMException('No answer', 'TimeoutError')), PATIENCE))])

/** P-256, as RFC 8292 wants it: the public key as one uncompressed point (65 bytes), the private one as its number (32 bytes). */
export async function newKeys() {
  const { privateKey } = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])
  const { x, y, d } = await crypto.subtle.exportKey('jwk', privateKey)
  return { vapidPublic: toBase64(join(Uint8Array.of(4), fromBase64(x), fromBase64(y))), vapidPrivate: d }
}

/** This phone's address for reminders signed with [vapidPublic]: the one it has, or a new one. */
export async function address(vapidPublic) {
  const { pushManager } = await soon(navigator.serviceWorker.ready)
  let found = await pushManager.getSubscription()
  const key = found?.options?.applicationServerKey
  if (key && toBase64(new Uint8Array(key)) !== vapidPublic) {
    await found.unsubscribe()
    found = null
  }
  found ??= await soon(pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: fromBase64(vapidPublic) }))
  const secret = (name) => toBase64(new Uint8Array(found.getKey(name)))
  return { endpoint: found.endpoint, p256dh: secret('p256dh'), auth: secret('auth') }
}

/** What a wish can be about: [about] here and below. */
const ABOUT = ['feeds', 'pump', 'tasks']
const wish = (log, about) => (about === 'pump' ? log.pumpPush : about === 'tasks' ? log.taskPush : log.push) ?? null
const setWish = (log, about, change) => (about === 'pump' ? log.setPumpPush(change) : about === 'tasks' ? log.setTaskPush(change) : log.setPush(change))
const others = (log, about) => ABOUT.filter((it) => it !== about).map((it) => wish(log, it)).filter(Boolean).sort((a, b) => b.on - a.on)
/** The pair that another wish has, or a new one. */
const keysFor = async ([other]) => (other ? { vapidPublic: other.vapidPublic, vapidPrivate: other.vapidPrivate } : newKeys())

/** Call it straight from the tap: iOS only asks for permission then. Resolves to the answer: 'granted', 'denied' or 'default' (not answered). [tasks]: which ones, if it is about those. */
export async function turnOn(log, minutes, about = 'feeds', tasks = null) {
  const answer = await Notification.requestPermission()
  if (answer !== 'granted') return answer
  return alone(async () => {
    const mine = wish(log, about) ?? { id: crypto.randomUUID(), minutes: about === 'feeds' ? minutes : 0, fromStart: true, ...(await keysFor(others(log, about))) }
    await setWish(log, about, { ...mine, ...(await address(mine.vapidPublic)), on: true, person: log.me.id, ...(tasks && { tasks }) })
    return answer
  })
}

export const turnOff = (log, about = 'feeds') =>
  alone(async () => {
    if (wish(log, about)?.on) await setWish(log, about, { on: false })
    // Another one still needs the address.
    if (others(log, about).some((it) => it.on) || log.privately?.wish?.on) return
    const registration = await navigator.serviceWorker?.getRegistration()
    await (await registration?.pushManager?.getSubscription())?.unsubscribe().catch(() => {})
  })

export const setMinutes = (log, minutes) => alone(() => log.setPush({ minutes }))
/** 'mine', or 'anyone' for those that anyone can do as well. */
export const setWhichTasks = (log, tasks) => alone(() => log.setTaskPush({ tasks }))

/** Asks the Android phone for a reminder now. */
export const tryNow = (log, about = 'feeds') => alone(async () => setWish(log, about, { ...(await address(wish(log, about).vapidPublic)), test: Date.now() }))

/**
 * Sends the address again if it has changed, which iOS never says. Only once this phone has everything from the room, or it would overrule
 * someone who has just stopped the reminders on the Android phone.
 */
export const renew = (log) =>
  alone(async () => {
    for (const about of ABOUT) {
      if (!wish(log, about)?.on || log.sharing.state !== 'live' || Notification.permission !== 'granted') continue
      const now = { ...(await address(wish(log, about).vapidPublic)), person: log.me.id }
      const push = wish(log, about)
      if (!push?.on || log.sharing.state !== 'live') continue
      if (Object.keys(now).some((name) => now[name] !== push[name]) || Date.now() - push.updatedAt > DAILY) await setWish(log, about, now)
    }
  })

/** Leaves the shared log, and first tells the Android phone that there's nobody to remind here. If that doesn't get through, Apple tells it. */
export async function stopSharing(log) {
  if (log.privately?.wish?.on) await log.privately.setWish({ on: false })
  if (ABOUT.some((it) => wish(log, it)?.on)) {
    for (const about of ABOUT) await turnOff(log, about)
    const until = Date.now() + LAST_WORD
    while (log.sharing.state === 'live' && log.sharing.waiting && Date.now() < until) await new Promise((resolve) => setTimeout(resolve, 50))
  }
  await log.leave()
}
