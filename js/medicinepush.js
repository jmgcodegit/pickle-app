// Reminders of medicines on this phone. As for feeds and pumping (js/push.js) there is no server: an Android phone sends them, one that is in the private space. The wish lies in the
// private space as well, so nobody else can tell that there is one: docs/web/PRIVATE_WEB.md.
import { address, alone, newKeys } from './push.js'

const DAILY = 24 * 60 * 60_000
/** The browser has only one address, signed for with only one pair of keys. */
const keysOf = (log) => [log.privately.wish, log.push, log.pumpPush].filter((it) => it?.vapidPublic).sort((a, b) => Boolean(b.on) - Boolean(a.on)).map(({ vapidPublic, vapidPrivate }) => ({ vapidPublic, vapidPrivate }))[0]

/** Call it straight from the tap: iOS only asks for permission then. Resolves to the answer: 'granted', 'denied' or 'default' (not answered). [lead]: minutes after the time, or before it if less than 0. */
export async function turnOn(log, { lead = 0, names = false } = {}) {
  const answer = await Notification.requestPermission()
  if (answer !== 'granted') return answer
  return alone(async () => {
    const keys = keysOf(log) ?? (await newKeys())
    await log.privately.setWish({ lead, names, ...log.privately.wish, ...keys, ...(await address(keys.vapidPublic)), on: true })
    return answer
  })
}

export const turnOff = (log) =>
  alone(async () => {
    if (log.privately.wish?.on) await log.privately.setWish({ on: false })
    // Another one may still need the address.
    if (log.push?.on || log.pumpPush?.on || log.taskPush?.on) return
    const registration = await navigator.serviceWorker?.getRegistration()
    await (await registration?.pushManager?.getSubscription())?.unsubscribe().catch(() => {})
  })

/** { lead } or { names: whether a reminder says which medicine it is }. */
export const set = (log, change) => alone(() => log.privately.setWish(change))
export const tryNow = (log) => alone(async () => log.privately.setWish({ ...(await address(log.privately.wish.vapidPublic)), test: Date.now() }))

/** Sends the address again if it has changed, which iOS never says, and once a day. */
export const renew = (log) =>
  alone(async () => {
    const { wish } = log.privately
    if (!wish?.on || log.sharing.state !== 'live' || Notification.permission !== 'granted') return
    const now = await address(wish.vapidPublic)
    if (Object.keys(now).some((name) => now[name] !== wish[name]) || Date.now() - wish.updatedAt > DAILY) await log.privately.setWish(now)
  })
