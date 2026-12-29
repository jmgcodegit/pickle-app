/**
 * The tasks in the shared log. Every change goes through here, and is refused (null) if this person may not make it; the store looks once more (js/share/ledger.js, mayTurn). As with the log itself that keeps someone from doing it by
 * mistake, not someone who sets out to. As in the Android app (tasks/TaskBook.kt). The rules are in js/tasks.js, and the documents in log.space('tasks').
 */
import { helpers } from './rights.js'
import * as t from './tasks.js'

/** @typedef {import('./tasks.js').Task} Task @typedef {import('./tasks.js').TaskNow} TaskNow @typedef {import('./tasks.js').Deed} Deed */

export const TASKS = 'tasks'
const plain = (name) => name.trim().toLowerCase()

/** Everything there is about tasks, and who is looking. */
export class Board {
  /** names: a Map of who is known by name, by id. id: what this phone writes, '' before it has one. limited: the ids of the helpers. */
  constructor({ tasks, deeds, said, names, id, limited }) {
    Object.assign(this, { tasks, said, names, id, limited })
    this.byTask = Map.groupBy(deeds, (it) => it.task)
    /** All ids of this phone's person. */
    this.me = this.idsOf(id)
    this.rights = t.TaskRights.of(this.me, limited, said)
  }

  /** Whoever changed phones has several ids, and is the same person by their name. */
  idsOf(person) {
    const mine = this.names.get(person)
    return new Set([person, ...(mine === undefined ? [] : [...this.names].filter(([, name]) => plain(name) === plain(mine)).map(([id]) => id))])
  }

  /** "Nana", "you", or null if nobody knows. */
  name(person) { return this.me.has(person) ? 'you' : this.names.get(person) ?? null }
  isLimited(person) { return [...this.idsOf(person)].some((it) => this.limited.has(it)) }
  /** Whether someone who can't change everything sees all tasks. */
  seesAll(person) { return t.TaskRights.of(this.idsOf(person), this.limited, this.said).all }

  /** Those that this phone's person sees. @returns {TaskNow[]} */
  list(now) { return this.tasks.map((it) => t.taskNow(it, this.byTask.get(it.id) ?? [], now)).filter((it) => this.rights.sees(it)) }
  get isEmpty() { return !this.tasks.length }
  get isShared() { return this.names.size > 1 }
}

export class TaskBook {
  #log
  #clock
  #newId
  constructor(log, { clock = Date.now, newId = () => crypto.randomUUID() } = {}) {
    this.#log = log
    this.#clock = clock
    this.#newId = newId
  }
  get #space() { return this.#log.space(TASKS) }

  /** As it is now. */
  get board() {
    const space = this.#space
    const read = (type, of) => space.all(type).map((it) => of(it.id, it.at, it.addedBy, it.json)).filter(Boolean)
    const names = [...this.#log.people.values()].filter((it) => it.name.trim()).map((it) => [it.id, it.name.trim()])
    return new Board({
      tasks: read(t.TASK, t.taskOf), deeds: read(t.DEED, t.deedOf), said: read(t.SEES, (_, at, __, json) => t.seesOf(at, json)),
      names: new Map(names), id: this.#log.me?.id ?? '', limited: helpers(this.#log.roles ?? [], this.#log.admin?.person ?? ''),
    })
  }

  #find(id, board) { return board.list(this.#clock()).find((it) => it.task.id === id) ?? null }
  async #write(deed) { return (await this.#space.save(t.DEED, t.deedPaper(deed), deed.at, deed.id)).undo }
  #deed(board, it, did, more = {}) {
    return { id: this.#newId(), task: it.task.id, did, who: board.id, by: board.id, at: this.#clock(), turn: it.turn?.key ?? '', text: '', until: 0, step: '', people: null, ...more }
  }

  /** What each change came to: { undo, task }. [undo] takes all of it back. */
  async add(task) {
    const { board } = this
    const added = { ...task, by: board.id, at: this.#clock() }
    const { undo } = await this.#space.save(t.TASK, t.taskPaper(added), added.at, added.id)
    return { undo: [undo, ...(await this.#given(added, board))], task: added }
  }

  async #given(task, board) { return task.people?.length ? [await this.#write(this.#deed(board, { task }, 'given', { people: task.people }))] : [] }

  /** [before] is what they began with: what somebody else has changed meanwhile stays, unless they changed the same. */
  async change(before, after) {
    const { board } = this
    if (!board.rights.mayChange(before)) return null
    let next = after
    const saved = await this.#space.change(before.id, (there) => {
      const now = t.taskOf(there.id, there.at, there.addedBy, there.json)
      if (!now) return null
      const pick = (field) => (t.same(after[field], before[field]) ? now[field] : after[field])
      next = { ...now, ...Object.fromEntries(['title', 'steps', 'how', 'people', 'onlyThem', 'plan', 'remind', 'nag', 'guide'].map((it) => [it, pick(it)])) }
      return t.taskPaper(next, there.json)
    })
    if (!saved) return null
    const undo = [saved.undo]
    const what = t.changed(before, after)
    if (what) undo.push(await this.#write(this.#deed(board, { task: before }, 'changed', { text: what })))
    if (!t.same(before.people, after.people)) undo.push(...(await this.#given(next, board)))
    return { undo, task: next }
  }

  /** With all that was written about it. */
  async delete(id) {
    const { board } = this
    const it = this.#find(id, board)
    if (!it || !board.rights.mayChange(it.task)) return null
    const undo = []
    for (const one of [id, ...it.deeds.map((deed) => deed.id)]) undo.push((await this.#space.delete(one))?.undo)
    return { undo: undo.filter(Boolean), task: it.task }
  }

  /** [turn] is what the button was drawn for: null if any will do. */
  async #doing(id, turn, did, more = {}) {
    const { board } = this
    const it = this.#find(id, board)
    if (!it || !board.rights.mayDo(it)) return null
    // The button was for a time round that is over.
    if (turn !== null && it.turn?.key !== turn) return null
    return { undo: [await this.#write(this.#deed(board, it, did, more))], task: it.task }
  }

  /** Null if there is none to be done, or somebody has done that since, see [doneBy]. [who] did it, if it wasn't this person, and [at] when, if not now. */
  async done(id, turn, who = null, at = null) {
    if (turn == null) return null
    const now = this.#clock()
    return this.#doing(id, turn, 'done', { at: Math.min(at ?? now, now), ...(who === null ? {} : { who }) })
  }
  /** Who was quicker, by name. */
  doneBy(id) { const { board } = this; const last = this.#find(id, board)?.last; return last ? board.name(last.who) : null }

  onIt(id, turn) { return this.#doing(id, turn, 'on_it', { id: t.onItPlace(id, this.board.id) }) }
  later(id, turn, until) { return this.#letGo(id, () => this.#doing(id, turn, 'later', { id: t.laterPlace(id, this.board.id), until })) }
  back(id, turn, words = '') { return this.#letGo(id, () => this.#doing(id, turn, 'back', { text: words.trim() })) }
  /** Whoever puts it off or hands it back isn't on it any more. */
  async #letGo(id, then) {
    const change = await then()
    const gone = change && (await this.#space.delete(t.onItPlace(id, this.board.id)))
    return gone ? { ...change, undo: [...change.undo, gone.undo] } : change
  }
  notOnIt(id) { return this.#space.delete(t.onItPlace(id, this.board.id)) }

  async tick(id, step, on) {
    if (on) return void (await this.#doing(id, null, 'ticked', { id: t.tickPlace(id, step), step }))
    const { board } = this
    const it = this.#find(id, board)
    if (it && board.rights.mayDo(it)) await this.#space.delete(t.tickPlace(id, step))
  }

  async say(id, words) { return words.trim() ? this.#doing(id, null, 'said', { text: words.trim() }) : null }
  /** One's own, or anyone's for those who can change everything. */
  async remove(deed) { return this.board.rights.mayTakeBack(deed) && (await this.#space.delete(deed.id)) !== null }

  /** False if any of it has been changed since. */
  async undo({ undo }) {
    let all = true
    for (const one of undo.toReversed()) if (one && !(await this.#space.undo(one))) all = false
    return all
  }

  /** Whether [person], who can't change everything, sees all tasks. Only for whoever decides about people. */
  async letSee(person, all) {
    const { board } = this
    if (!board.rights.everything) return
    for (const id of board.idsOf(person)) await this.#space.save(t.SEES, t.seesPaper({ person: id, all, by: board.id }), this.#clock(), t.seesPlace(id))
  }

  /** What is long over goes. Any phone may do it, as all come to the same. */
  async tidy() {
    const { board } = this
    const now = this.#clock()
    if (board.rights.everything) for (const it of board.list(now)) for (const id of t.thinned(it, now)) await this.#space.delete(id)
  }
}
