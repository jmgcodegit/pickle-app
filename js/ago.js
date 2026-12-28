import { DAY, HOUR, MINUTE, clock, dateOf, dayAndTime, dayName, duration } from './format.js'

/**
 * How long ago the last of something was, and when: "1h 35m ago · 4:05 am", "26h 05m ago · Sat 11:40 am", "3 days ago · Thu 9:10 am", and after
 * a week "9 days ago · Sat 19 Dec, 9:10 am". The same words wherever that is said, as in the Android app's domain/Ago.kt.
 * @param {number} at @param {number} now
 */
export function agoAndWhen(at, now) {
  const ago = now - at
  const how = ago < MINUTE ? 'Just now' : ago < 48 * HOUR ? `${duration(ago)} ago` : `${Math.floor(ago / DAY)} days ago`
  const time = ago < DAY ? clock(at) : ago < 7 * DAY ? `${dayName(dateOf(at)).slice(0, 3)} ${clock(at)}` : dayAndTime(at)
  return `${how} · ${time}`
}
