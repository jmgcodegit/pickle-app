/**
 * The family's tasks: what is due when, whose it is, and who may see and do what. The same on every phone, whatever order things arrive in. As in the Android app
 * (domain/Tasks.kt, TaskPapers.kt): test/tasks/cases.json is that app's own file, and holds both to it. Pure, like domain.js.
 *
 * @typedef {{ id: string, text: string }} Step
 * @typedef {{ every: number, unit: 'hours'|'days'|'weeks', fromLast: boolean } | { days: number[] }} Again
 *   fromLast: counted from when it was last done, otherwise by the clock from the plan's first day, whoever did it when. days: 1 is Monday.
 * @typedef {{ day: number, time: number|null, again: Again|null }} Plan  From that day on, as a day since 1970, at so many minutes after midnight, or if that is null some time that day.
 * @typedef {{ id: string, title: string, steps: Step[], how: string, people: string[]|null, onlyThem: boolean, plan: Plan|null, remind: number[], nag: number|null, guide: boolean, by: string, at: number }} Task
 *   people: whom it is for, by id. Null is anyone, and empty is nobody yet. onlyThem: only they see it, and those who can change everything. plan: null is whenever somebody gets to it.
 *   remind: so many minutes before it is due. nag: and again so many minutes after, up to [NAGS] times. guide: nothing to do, only how something works here. by, at: who added it, and when.
 * @typedef {'done'|'on_it'|'later'|'back'|'ticked'|'said'|'given'|'changed'} Did  'later' only leaves the person it is from in peace, 'back' is "Can someone else?".
 * @typedef {{ id: string, task: string, did: Did, who: string, by: string, at: number, turn: string, text: string, until: number, step: string, people: string[]|null }} Deed
 *   Something somebody did about a task. Each is a thing of its own, so that two people at once never undo each other. who: whose doing it is, and by: who wrote it down. turn: which time round.
 * @typedef {{ key: string, due: number|null, timed: boolean }} Turn  One time round of a task. due: null is whenever. Not timed it is the beginning of the day it is for.
 * @typedef {{ task: Task, turn: Turn|null, last: Deed|null, people: string[]|null, onIt: Deed|null, ticked: Set<string>, later: Map<string, number>, deeds: Deed[] }} TaskNow  A task as it stands.
 * @typedef {{ person: string, all: boolean, by: string, at: number }} Sees  The admin said whether someone who can't change everything sees all tasks, or only what is for them and for anyone.
 * @typedef {'off'|'mine'|'anyone'} Reminders  What a phone reminds of: nothing, what is for its person, or that and what is for anyone.
 */
import { DAY, HOUR, MINUTE, clockHourName, dateOf, dayName, longDayName } from './format.js'
import { listed } from './people.js'
import { timeOfDay } from './pump.js'

/** So long "I'm on it" holds. Then it was forgotten, and others may be asked again. */
export const ON_IT_LASTS = 3 * HOUR
export const NAGS = 3
const UNITS = { hours: 60, days: 1440, weeks: 7 * 1440 }
const DAY_MIN = 1440

const order = (a, b) => (a < b ? -1 : a > b ? 1 : 0)
const byTime = (a, b) => a.at - b.at || order(a.id, b.id)
const latest = (deeds) => (deeds.length ? deeds.reduce((a, b) => (byTime(a, b) >= 0 ? a : b)) : null)
const mod = (n, by) => ((n % by) + by) % by
const two = (n) => String(n).padStart(2, '0')

// ---- Days, and the clock on the wall in minutes from midnight before 1970 ----

export const dayOf = (/** @type {number} */ at) => dayFrom(dateOf(at))
/** "2026-12-29", or null if there is no such day. */
export function dayFrom(/** @type {string} */ date) {
  const at = /^\d{4}-\d{2}-\d{2}$/.test(date) ? Date.parse(`${date}T00:00Z`) : NaN
  return !Number.isNaN(at) && dateFor(at / DAY) === date ? at / DAY : null
}
export const dateFor = (/** @type {number} */ day) => new Date(day * DAY).toISOString().slice(0, 10)
/** 1 is Monday. The first day of 1970 was a Thursday. */
export const weekday = (/** @type {number} */ day) => mod(day + 3, 7) + 1

function wallOf(at) {
  const d = new Date(at)
  return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes()) / MINUTE
}
/** A time that the clocks jump over is as much later as they jump, and one they show twice is the first. */
function moment(wall) {
  const d = new Date(wall * MINUTE)
  return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes()).getTime()
}
/** That day at so many minutes after midnight. */
export const momentOn = (/** @type {number} */ day, minutes = 0) => moment(day * DAY_MIN + minutes)

const hourAndMinute = (minutes) => `${two(Math.floor(minutes / 60))}:${two(minutes % 60)}`
const wallText = (wall, timed) => dateFor(Math.floor(wall / DAY_MIN)) + (timed ? `T${hourAndMinute(mod(wall, DAY_MIN))}` : '')
function wallFrom(key) {
  const [, date, hour, minute] = key.match(/^(\d{4}-\d{2}-\d{2})(?:T(\d{2}):(\d{2}))?$/) ?? []
  const day = date ? dayFrom(date) : null
  return day === null ? null : day * DAY_MIN + Number(hour ?? 0) * 60 + Number(minute ?? 0)
}

// ---- What is due when ----

/** Those times by the clock, from [from] on, in order. */
function* times({ day, time, again }, from) {
  const first = day * DAY_MIN + (time ?? 0)
  if (!again) { if (first >= from) yield first; return }
  if (again.days) {
    for (let on = Math.max(day, Math.floor(from / DAY_MIN)); ; on++) {
      const at = on * DAY_MIN + (time ?? 0)
      if (at >= from && again.days.includes(weekday(on))) yield at
    }
  }
  const step = again.every * UNITS[again.unit]
  for (let at = first + Math.max(0, Math.floor((from - first + step - 1) / step)) * step; ; at += step) yield at
}

const perHours = (again) => again?.unit === 'hours'
const isOff = (again) => (again.days ? !again.days.some((it) => it >= 1 && it <= 7) : again.every < 1)

/** The one time that matters now. Null once it is done for good, and for a guide. @param {Task} task @param {Deed[]} deeds only this task's @param {number} now @returns {Turn|null} */
export function turnOf({ guide, plan }, deeds, now) {
  if (guide) return null
  const done = deeds.filter((it) => it.did === 'done')
  const again = plan?.again && !isOff(plan.again) ? plan.again : null
  const timed = plan != null && plan.time !== null
  const at = (day) => moment(day * DAY_MIN + (plan.time ?? 0))
  if (!again) return done.length ? null : { key: '', due: plan ? at(plan.day) : null, timed }
  if (again.fromLast) {
    const last = latest(done)
    if (!last) return { key: '', due: at(plan.day), timed }
    // So many hours are real ones, for water that was changed at 11 pm. So many days end on a day, at whatever time that has.
    if (perHours(again)) return { key: last.id, due: last.at + again.every * HOUR, timed: true }
    return { key: last.id, due: at(dayOf(last.at) + (again.every * UNITS[again.unit]) / DAY_MIN), timed }
  }
  // Whoever did it did it for the time that was shown, which may have been the evening's in the morning. Then the whole day is done.
  const byHours = perHours(again)
  const until = done.reduce((most, deed) => {
    const wall = wallFrom(deed.turn) ?? wallOf(deed.at)
    return Math.max(most, byHours ? wall : Math.floor(wall / DAY_MIN) * DAY_MIN + DAY_MIN - 1)
  }, -Infinity)
  // Of several that went by only the latest is still worth doing. It lies within one round, and the clocks may have changed.
  const round = again.days ? 7 * DAY_MIN : again.every * UNITS[again.unit]
  let passed = null
  for (const wall of times(plan, wallOf(now) - round - DAY_MIN)) {
    if (moment(wall) > now) break
    passed = wall
  }
  const next = passed !== null && passed > until ? passed : times(plan, Math.max(until, passed ?? until, plan.day * DAY_MIN - 1) + 1).next().value
  return { key: wallText(next, timed || byHours), due: moment(next), timed: timed || byHours }
}

/** @param {Task} task @param {Deed[]} deeds @param {number} now @returns {TaskNow} */
export function taskNow(task, deeds, now) {
  const own = deeds.filter((it) => it.task === task.id)
  const turn = turnOf(task, own, now)
  const these = own.filter((it) => turn && it.turn === turn.key)
  const given = own.reduce((most, it) => (it.did === 'given' ? Math.max(most, it.at) : most), 0)
  const back = task.people !== null && these.some((it) => it.did === 'back' && it.at >= given)
  return {
    task, turn, last: latest(own.filter((it) => it.did === 'done')),
    // Whom this time is for: as the task says, unless they asked for someone else.
    people: back ? null : task.people,
    // Of two who tapped at once it is whoever was first.
    onIt: these.filter((it) => it.did === 'on_it' && now - it.at < ON_IT_LASTS).sort(byTime)[0] ?? null,
    ticked: new Set(these.filter((it) => it.did === 'ticked').map((it) => it.step)),
    /** Until when somebody doesn't want to hear of it. */
    later: new Map(these.filter((it) => it.did === 'later' && it.until > now).map((it) => [it.who, it.until])),
    deeds: own,
  }
}

const isFor = (it, me) => it.people?.some((id) => me.has(id)) === true

// ---- Who sees and does what ----

/**
 * What one person may do with tasks. [me] are all the ids they have had. Hiding is only on the screen: every phone in the log has the key, and the page says so.
 * [everything]: they can change everything in the log. [all]: they see all tasks but those for only some.
 */
export class TaskRights {
  constructor(me = new Set(), everything = true, all = true) { Object.assign(this, { me, everything, all }) }

  /** [limited] are the helpers (js/rights.js). What one of them says about this doesn't count. Until somebody has said something, they see all. @param {Set<string>} me @param {Set<string>} limited @param {Sees[]} said */
  static of(me, limited, said) {
    const everything = ![...me].some((it) => limited.has(it))
    // Said twice at the same moment, the smaller counts.
    const [newest] = said.filter((it) => me.has(it.person) && !limited.has(it.by)).sort((a, b) => b.at - a.at || a.all - b.all)
    return new TaskRights(me, everything, everything || newest?.all !== false)
  }

  sees(it) { return this.everything || this.#isTheirs(it) || (!it.task.onlyThem && (this.all || it.people === null)) }
  /** Finish, tick, comment on and hand back. */
  mayDo(it) { return this.sees(it) && (this.everything || it.people === null || this.#isTheirs(it)) }
  mayChange(task) { return this.everything || this.#isBy(task) }
  mayTakeBack(deed) { return this.everything || this.me.has(deed.who) || this.me.has(deed.by) }

  /** Also if they have just asked for someone else. */
  #isTheirs(it) { return isFor(it, this.me) || this.#isBy(it.task) || it.task.people?.some((id) => this.me.has(id)) === true }
  #isBy(task) { return Boolean(task.by.trim()) && this.me.has(task.by) }
}

// ---- The list ----

/** Where a task stands in the list: 'mine', 'anyone', 'nobody', 'others', 'coming', 'done' or 'guide'. What is due at any time today is for now. @param {TaskNow} it @param {Set<string>} me @param {number} now */
export function placeOf(it, me, now) {
  const { task, turn, onIt, later, people } = it
  if (task.guide) return 'guide'
  if (!turn) return 'done'
  if (onIt) return me.has(onIt.who) ? 'mine' : 'others'
  if ((turn.due !== null && dayOf(turn.due) > dayOf(now)) || [...later.keys()].some((id) => me.has(id))) return 'coming'
  return people === null ? 'anyone' : !people.length ? 'nobody' : isFor(it, me) ? 'mine' : 'others'
}

/** What has a time comes first, then what has been there longest. */
export const inOrder = (a, b) => order(a.turn?.due ?? Infinity, b.turn?.due ?? Infinity) || a.task.at - b.task.at || order(a.task.id, b.task.id)

/** The one quiet line on the first screen. Null if there is nothing for them. @param {TaskNow[]} tasks @param {Set<string>} me @param {number} now */
export function taskLine(tasks, me, now) {
  const at = (place) => tasks.filter((it) => placeOf(it, me, now) === place)
  const [mine, anyone] = [at('mine'), at('anyone')]
  const [those, whom] = mine.length ? [mine, 'you'] : [anyone, 'anyone']
  return those.length ? `${those.length} for ${whom}${those.length === 1 ? `: ${those[0].task.title}` : ''}` : null
}

const openTasks = (tasks, now) => tasks.filter((it) => !it.task.onlyThem && ['anyone', 'nobody', 'others'].includes(placeOf(it, new Set(), now))).sort(inOrder)
/** Whoever is on it, or whom it is for. */
const whoseTurn = (it) => (it.onIt ? [it.onIt.who] : it.people)
/** The ids for each line of [tasksToHandOver], or null where it names nobody. */
export const whoHandsOver = (tasks, now) => openTasks(tasks, now).slice(0, HANDED_OVER).map(whoseTurn)

const HANDED_OVER = 6
/** For whoever takes over: what is to be done now, whoever it is for, a line each. Not what only some may see, as the page is held up and sent. @param {(ids: string[]) => string} name */
export function tasksToHandOver(tasks, name, now) {
  const open = openTasks(tasks, now)
  const lines = open.slice(0, HANDED_OVER).map((it) => {
    const words = it.turn && turnWords(it.turn, now)
    const who = whoseTurn(it)
    return [it.task.title, words && words[0].toLowerCase() + words.slice(1), who?.length && `for ${name(who)}`].filter(Boolean).join(', ')
  })
  return open.length > HANDED_OVER ? [...lines, `and ${open.length - HANDED_OVER} more`] : lines
}

/** "At 2 pm", "Was for 2 pm", "Today", "Tomorrow, 9 am", "Thursday". Null if it is for whenever. Never that it is late. @param {Turn} turn @param {number} now */
export function turnWords({ due, timed }, now) {
  if (due === null) return null
  const ahead = dayOf(due) - dayOf(now)
  const time = timed ? clockHourName(due) : null
  const date = ahead >= 2 && ahead <= 6 ? longDayName(dateOf(due)).split(' ')[0] : dayName(dateOf(due))
  if (ahead === 0) return time === null ? 'Today' : due > now ? `At ${time}` : `Was for ${time}`
  if (ahead > 0) return [ahead === 1 ? 'Tomorrow' : date, time].filter(Boolean).join(', ')
  if (ahead === -1) return time === null ? 'Was for yesterday' : `Was for ${time} yesterday`
  return `Was for ${date}`
}

export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

/** "Every day at 8 pm", "Every 24 hours, counted from the last time". Null if it doesn't come again. @param {Plan} plan */
export function againWords({ time, again }) {
  if (!again) return null
  const at = time === null ? '' : ` at ${timeOfDay(time)}`
  if (again.days) return (again.days.length === 7 ? 'Every day' : listed([...again.days].sort().map((it) => WEEKDAYS[it - 1]), 7)) + at
  const every = again.every === 1 ? `Every ${again.unit.slice(0, -1)}` : `Every ${again.every} ${again.unit}`
  const counted = again.fromLast ? ', counted from the last time' : ''
  return perHours(again) ? every + (counted || ` from ${timeOfDay(time ?? 0)}`) : every + at + counted
}

// ---- Reminders. This phone never makes one itself, but the cases hold what an Android phone sends it to these ----

const NIGHT_FROM = 22 * 60
const NIGHT_TO = 7 * 60
/** When to say something about a task that is for some time that day. */
const THAT_DAY = 9 * 60
const isNight = (minute) => minute >= NIGHT_FROM || minute < NIGHT_TO

/** Every time a phone says something about this turn, in order. @param {TaskNow} it @param {Set<string>} me @param {Reminders} which */
export function nudges(it, me, which) {
  const { task, turn, onIt, later, people } = it
  if (turn?.due == null || which === 'off' || !task.remind.length || !(isFor(it, me) || (people === null && which === 'anyone'))) return []
  // Nobody is woken for it, unless whoever planned it chose a time in the night.
  const atNight = task.plan?.time != null && isNight(task.plan.time) && !perHours(task.plan.again)
  const kind = (at) => {
    const wall = wallOf(at)
    const minute = mod(wall, DAY_MIN)
    return atNight || !isNight(minute) ? at : moment(wall - minute + NIGHT_TO + (minute >= NIGHT_FROM ? DAY_MIN : 0))
  }
  const from = turn.timed ? turn.due : momentOn(dayOf(turn.due), THAT_DAY)
  let all = [...task.remind.map((minutes) => from - minutes * MINUTE), ...(task.nag === null ? [] : [1, 2, 3].map((round) => from + round * task.nag * MINUTE))].map(kind)
  // While someone is on it nobody has to be told. Should they forget, that is worth a word where one was wanted.
  if (onIt) {
    const over = onIt.at + ON_IT_LASTS
    all = [...all.filter((at) => at > over), ...(task.nag === null ? [] : [kind(over)])]
  }
  // Whoever chose a time gets that time.
  const until = Math.max(...[...later].filter(([id]) => me.has(id)).map(([, at]) => at))
  if (until > 0) all = [...all.filter((at) => at > until), until]
  return [...new Set(all)].sort((a, b) => a - b)
}

/** Later than this it is news of yesterday, after the phone was off, say. */
const STALE = 12 * HOUR

/** What to say now, by task, with the moment it was for, and when to look again. [said] is what was said last about each, and before [since] nothing was. */
export function planNudges(tasks, me, which, said, since, now) {
  const all = tasks.map((it) => [it.task.id, nudges(it, me, which).filter((at) => at >= Math.max(since, it.task.at))])
  const say = all.map(([id, times]) => [id, times.findLast((at) => at <= now)]).filter(([id, at]) => at !== undefined && at > (said[id] ?? 0) && now - at < STALE)
  const next = all.map(([, times]) => times.find((at) => at > now)).filter((at) => at !== undefined)
  return { say: Object.fromEntries(say), next: next.length ? Math.min(...next) : null }
}

/** Tasks someone else has given [me], which is worth saying once. */
export const givenTo = (me, tasks, told, since, now) => tasks.filter((it) => it.turn && isFor(it, me)).flatMap((it) => {
  const newest = it.deeds.filter((d) => d.did === 'given' && !me.has(d.by) && d.people?.some((id) => me.has(id))).reduce((a, b) => (a && a.at >= b.at ? a : b), null)
  return newest && newest.at >= since && !told.has(newest.id) && now - newest.at < DAY ? [newest] : []
})

// ---- The log of a task ----

const KEPT_WHOLE = 60 * DAY

/** What the log says, newest first. Steps, and who was on it, are over once it is done. @param {TaskNow} it */
export const taskLog = (it) => it.deeds.filter((deed) => !['ticked', 'on_it', 'later'].includes(deed.did)).sort((a, b) => byTime(b, a))

/**
 * What can go from a task that comes again: of what is older than 60 days, all but what was written and the last time in each week that it was done. The newest is never
 * among them, as the next time may be counted from it.
 */
export function thinned(it, now) {
  if (!it.task.plan?.again) return []
  const weeks = new Map()
  for (const deed of it.deeds.filter((d) => d.did === 'done')) {
    const week = Math.floor(deed.at / (7 * DAY))
    weeks.set(week, latest([deed, ...(weeks.has(week) ? [weeks.get(week)] : [])]))
  }
  const kept = new Set([it.last, ...weeks.values()].map((deed) => deed?.id))
  return it.deeds.filter((d) => now - d.at > KEPT_WHOLE && ['done', 'back'].includes(d.did) && !d.text.trim() && !kept.has(d.id)).map((d) => d.id).sort(order)
}

export const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)

/** "the time and the steps", for the log. Empty if nothing that matters is different. @param {Task} a @param {Task} b */
export const changed = (a, b) => listed([
  a.title !== b.title && 'the title', (!same(a.steps, b.steps) || a.how !== b.how) && 'the steps', !same(a.plan, b.plan) && 'when it is for',
  (!same(a.remind, b.remind) || a.nag !== b.nag) && 'the reminders', a.onlyThem !== b.onlyThem && 'who sees it',
].filter(Boolean), 5)

// ---- As the small documents they are kept in ----
//
//   task: {"title", "steps": [{"id", "text"}], "how", "for": "anyone" or [person], "onlyThem", "remind": [minutes], "nag", "guide",
//          "plan": {"day": "2026-12-29", "time": "20:00", "every": 24, "unit": "hours", "from": "last" or "clock"} or with "days": [1, 3], Monday and Wednesday}
//   deed: {"task", "did": "done", "who", "turn", "text", "until", "step", "for"}
//   sees: {"person", "all", "by"}
//
// The id, the moment it is about and who saved it first are the document's own. What is empty is left out. Whatever makes no sense, or is from a later version, is
// skipped, and fields that aren't known stay where they are.

export const TASK = 'task'
export const DEED = 'deed'
export const SEES = 'sees'
const DIDS = ['done', 'on_it', 'later', 'back', 'ticked', 'said', 'given', 'changed']

/** Those of which there is only one at a time have names that say so. */
export const tickPlace = (task, step) => `${task}-tick-${step}`
export const onItPlace = (task, person) => `${task}-on-${person}`
export const laterPlace = (task, person) => `${task}-later-${person}`
export const seesPlace = (person) => `sees-${person}`

const ANYONE = 'anyone'
const whom = (people) => people ?? ANYONE
const filled = (o) => Object.fromEntries(Object.entries(o).filter(([, value]) => value !== null && value !== undefined))

/** Written over what was [there], if it was. @param {Task} task */
export const taskPaper = ({ title, steps, how, people, onlyThem, plan, remind, nag, guide }, there = {}) => filled({
  ...there, title, steps: steps.length ? steps.map(({ id, text }) => ({ id, text })) : null, how: how || null, for: whom(people), onlyThem: onlyThem || null,
  plan: plan && filled({
    day: dateFor(plan.day), time: plan.time === null ? null : hourAndMinute(plan.time),
    ...(plan.again?.days ? { days: [...plan.again.days].sort() } : plan.again ? { every: plan.again.every, unit: plan.again.unit, from: plan.again.fromLast ? 'last' : 'clock' } : {}),
  }),
  remind, nag, guide: guide || null,
})

/** @param {Deed} deed */
export const deedPaper = ({ task, did, who, turn, text, until, step, people }) => filled({
  task, did, who, turn: turn || null, text: text || null, until: until > 0 ? until : null, step: step || null, for: did === 'given' ? whom(people) : null,
})
/** @param {Sees} it */
export const seesPaper = ({ person, all, by }) => ({ person, all, by })

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value)
const word = (value) => (typeof value === 'string' ? value : '')
const number = (value) => (typeof value === 'number' ? Math.trunc(value) : null)
/** As easy-going as Android's JSON. @throws */
const needed = (value) => { if (value === undefined || value === null) throw new Error('missing'); return typeof value === 'object' ? JSON.stringify(value) : String(value) }
const yes = (value) => value === true || (typeof value === 'string' && value.toLowerCase() === 'true')
const whomOf = (json) => (Array.isArray(json.for) ? json.for.filter((it) => typeof it === 'string') : json.for === ANYONE ? null : [])
const sensible = (read) => { try { return read() } catch { return null } }

/** Null if it makes no sense, like the two below. @returns {Task|null} */
export const taskOf = (id, at, by, json) => sensible(() => {
  const title = needed(json.title)
  if (!title.trim()) return null
  const nag = number(json.nag)
  return {
    id, title, steps: (Array.isArray(json.steps) ? json.steps : []).filter(isObject).map((it) => ({ id: needed(it.id), text: needed(it.text) })),
    how: word(json.how), people: whomOf(json), onlyThem: yes(json.onlyThem), plan: isObject(json.plan) ? planOf(json.plan) : null,
    remind: (Array.isArray(json.remind) ? json.remind : []).map(number).filter((it) => it !== null && it >= 0), nag: nag > 0 ? nag : null, guide: yes(json.guide), by: by ?? '', at,
  }
})

function planOf(json) {
  const day = dayFrom(needed(json.day))
  if (day === null) throw new Error('day')
  let time = null
  if (word(json.time)) {
    const [hour, minute] = json.time.split(':').map((it) => (/^[+-]?\d+$/.test(it) ? Number(it) : NaN))
    time = hour * 60 + minute
    if (!(time >= 0 && time < DAY_MIN)) throw new Error('time')
  }
  const days = Array.isArray(json.days) ? [...new Set(json.days.map(number).filter((it) => it >= 1 && it <= 7))].sort() : []
  if (days.length) return { day, time, again: { days } }
  const every = number(json.every)
  if (!(every >= 1 && every <= 999)) return { day, time, again: null }
  if (!Object.hasOwn(UNITS, needed(json.unit))) throw new Error('unit')
  return { day, time, again: { every, unit: json.unit, fromLast: json.from === 'last' } }
}

/** @returns {Deed|null} */
export const deedOf = (id, at, by, json) => sensible(() => {
  if (!DIDS.includes(json.did)) return null
  const who = word(json.who)
  return {
    id, task: needed(json.task), did: json.did, who, by: by ?? who, at, turn: word(json.turn), text: word(json.text), until: number(json.until) ?? 0, step: word(json.step),
    people: json.did === 'given' ? whomOf(json) : null,
  }
})

/** @returns {Sees|null} */
export const seesOf = (at, json) => sensible(() => ({ person: needed(json.person), all: yes(json.all), by: needed(json.by), at }))
