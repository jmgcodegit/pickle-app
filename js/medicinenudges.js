/**
 * When a phone says that a medicine is due: one nudge for each time, however late it hears of it, and it goes as soon as it is logged on any phone. As in the Android app
 * (domain/MedicineReminders.kt), by the same cases. In this app nothing wakes it at a time, so an Android phone goes by this for it.
 */
import { MINUTE } from './format.js'

/** Above the numbers of all other notifications on Android. */
export const FIRST_NUDGE = 100
/** One that was moved is another one to be told of. */
export const nudgeKey = (/** @type {string} */ medicine, /** @type {import('./medicines.js').Slot} */ slot) => `${medicine}/${slot.name ?? slot.at}${slot.was === null ? '' : `~${slot.at}`}`

const NO_MORE = { minutes: 0, most: 0 }
/** When what was said is said again: every [minutes], up to [most] times more, for as long as nobody answers. An answer is that it was taken, skipped or put off, on any phone; not that it was swiped away. */
const nextOf = ({ minutes, most }, said, slot) => (minutes <= 0 || said.times > most ? null : Math.max(said.last + minutes * MINUTE, slot.at))

/**
 * [lead] is in minutes: 0 at the time itself, less than that before it, and more after it. [memory]: { key, id, snoozedUntil: 0 if it isn't, times: how often it was
 * said since somebody last answered, last: when }, those that were said or put off.
 * { show: { standing, slot, id, planned }[], hide: ids, alarmAt: a moment or null, memory }
 * @param {import('./medicines.js').Standing[]} all
 */
export function planNudges(all, memory, lead, now, again = NO_MORE) {
  const [show, kept, alarms] = [[], [], []]
  const used = new Set(memory.map((it) => it.id))
  const known = new Map(memory.map((it) => [it.key, it]))
  const open = all.flatMap((standing) => {
    // What follows by the gap depends on when this one is taken.
    const ahead = standing.due && standing.medicine.plan.how === 'every' ? [] : [standing.next, ...standing.coming]
    return [...new Map([standing.due, ...ahead].filter(Boolean).map((slot) => [nudgeKey(standing.medicine.id, slot), { standing, slot }])).values()]
  }).sort((a, b) => a.slot.at - b.slot.at || (a.standing.medicine.id < b.standing.medicine.id ? -1 : 1))
  for (const { standing, slot } of open) {
    const key = nudgeKey(standing.medicine.id, slot)
    const planned = slot.at + lead * MINUTE
    const before = known.get(key)
    const asksAt = before?.snoozedUntil === 0 ? nextOf(again, before, slot) : null
    if (before?.snoozedUntil > now) { kept.push(before); alarms.push(before.snoozedUntil) }
    else if (before?.snoozedUntil === 0 && (asksAt === null || asksAt > now)) { kept.push(before); if (asksAt !== null) alarms.push(asksAt) }
    else if (planned > now && !before) alarms.push(planned)
    else {
      let id = before?.id ?? FIRST_NUDGE
      while (!before && used.has(id)) id++
      used.add(id)
      show.push({ standing, slot, id, planned: asksAt ?? before?.snoozedUntil ?? planned })
      // Put off is an answer, so the counting begins anew.
      const said = { key, id, snoozedUntil: 0, times: asksAt === null ? 1 : before.times + 1, last: now }
      kept.push(said)
      const next = nextOf(again, said, slot)
      if (next !== null) alarms.push(next)
    }
  }
  const stays = new Set(kept.filter((it) => it.snoozedUntil === 0).map((it) => it.id))
  return { show, hide: memory.map((it) => it.id).filter((id) => !stays.has(id)), alarmAt: alarms.length ? Math.min(...alarms) : null, memory: kept }
}

/** After the phone was off all notifications are gone, so whatever nobody has answered is said once more. */
export const restarted = (memory, /** @type {number} */ now) => memory.map((it) => (it.snoozedUntil === 0 ? { ...it, snoozedUntil: now } : it))
