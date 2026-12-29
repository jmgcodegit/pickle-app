/**
 * The medicines in the private space: read, logged and changed. js/medicines.js has the rules. Each time one is taken or skipped is a document of its own, so that nothing two phones log at
 * once can be lost. Every change goes through here, and is refused (null) if this person may not make it: as with the log itself that keeps someone from doing it by mistake, not someone who
 * sets out to. As in the Android app (medicines/MedicineBook.kt).
 */
import { MEDICINE, TAKEN, WHOSE, asks, doseFrom, doseJson, medicineFrom, medicineJson, standing } from './medicines.js'
import { archived, asksApart, begun, goingOn, move } from './medicinetimes.js'
import { apartWords, askWords } from './medicinewords.js'
import { looksOf } from './medicinelooks.js'
import { helpers, samePerson } from './rights.js'

/** @typedef {import('./medicines.js').Medicine} Medicine @typedef {import('./medicines.js').Dose} Dose @typedef {import('./medicines.js').Slot} Slot @typedef {import('./medicines.js').Standing} Standing */

const pick = (it, fields) => JSON.stringify(fields.map((field) => it[field]))
/** When it is taken is one thing: half of it from one phone and half from another would be a rhythm nobody typed. */
const TIMES = ['plan', 'from', 'until', 'since', 'zone', 'moved', 'earlier', 'after', 'lasts']
const OTHERS = ['name', 'strength', 'amount', 'why', 'toldBy', 'note', 'box', 'apart', 'checkedAt', 'checkedBy', 'stopped', 'archived', 'look']
/** Whether both say the same about what is on the box. */
export const sameBox = (/** @type {Medicine} */ a, /** @type {Medicine} */ b) => { const typed = ['name', 'strength', 'amount', 'note', 'plan', 'from', 'until', 'after', 'box', 'apart']; return pick(a, typed) === pick(b, typed) }

const UNREAD = 'Something was logged with a newer version of the app, and this phone can\'t read it. Look on the other phone, or update this one.'

export class MedicineBook {
  #log
  #clock
  #known = { version: null, read: null }
  constructor(log, clock = () => Date.now()) {
    this.#log = log
    this.#clock = clock
  }
  get space() { return this.#log.privately }
  get #me() { return this.#log.me?.id ?? '' }
  get #people() { const { people, me } = this.#log; const all = [...people.values()].map(({ id, name }) => ({ id, name })); return me && !people.has(me.id) ? [...all, { id: me.id, name: me.name ?? '' }] : all }
  #isMe(person) { return Boolean(person) && (person === this.#me || samePerson(person, this.#me, this.#people)) }

  /** "you", "Dad", or null if nobody knows. */
  name = (id) => (!id ? null : this.#isMe(id) ? 'you' : this.#people.find((it) => it.id === id)?.name.trim() || null)
  /** Everyone's names, each once. */
  get names() { return [...new Map(this.#people.map((it) => it.name.trim()).filter(Boolean).map((it) => [it.toLowerCase(), it])).values()] }

  /** Whether this person may change a medicine. Whoever may not can still say that one was taken or skipped. */
  get mayChange() { return !helpers(this.#log.roles ?? [], this.#log.admin?.person ?? '').has(this.#me) }
  mayTakeBack(/** @type {Dose} */ dose) { return this.mayChange || this.#isMe(dose.by) }

  /**
   * { medicines, doses, unreadable: how many medicines this version can't read, unreadableDoses: the same for what was logged, whose: whose they are, as somebody typed it, or null if nobody
   * has been asked }. What can't be read was written by a newer version, and the screen has to say so.
   */
  get read() {
    const { version } = this.space
    if (this.#known.version !== version || !this.#known.read) {
      const those = (type, from) => { const all = this.space.all(type); const read = all.map(({ id, json }) => from(id, json)).filter(Boolean); return [read, all.length - read.length] }
      const [medicines, unreadable] = those(MEDICINE, medicineFrom)
      const [doses, unreadableDoses] = those(TAKEN, doseFrom)
      const whose = this.space.byId(WHOSE)?.json.name
      this.#known = { version, read: { medicines, doses, unreadable, unreadableDoses, whose: typeof whose === 'string' ? whose : null } }
    }
    return this.#known.read
  }
  get isEmpty() { const { medicines, unreadable } = this.read; return !medicines.length && !unreadable }
  /** "Mum's medicines" */
  get title() { const whose = this.read.whose?.trim(); return whose ? `${whose}${whose.endsWith('s') ? '\'' : '\'s'} medicines` : 'Medicines' }

  /** @returns {Standing[]} */
  all(now = this.#clock()) { const { medicines, doses } = this.read; return medicines.map((it) => standing(it, doses, now)) }
  /** The picture of each, by its id: they are read in the order in which they were added. */
  get looks() { return (this.read.looks ??= looksOf(this.read.medicines)) }
  /** @returns {Medicine|null} */
  byId(id) { return this.read.medicines.find((it) => it.id === id) ?? null }

  /**
   * What to say before one is logged as taken [at] a moment for [slot]: { words, already: somebody has logged this very one }. First it looks what the other phones have logged. Null if it
   * isn't on the list any more.
   */
  async before(/** @type {string} */ id, /** @type {Slot|null} */ slot, /** @type {number} */ at) {
    if (this.space.hearing.others) await this.space.look()
    const medicine = this.byId(id)
    if (!medicine) return null
    const { medicines, doses, unreadableDoses } = this.read
    const now = this.#clock()
    const found = asks(medicine, doses, at, slot?.name ?? null, now, this.space.hearing)
    const apart = asksApart(medicine, medicines, doses, at)
    return { words: [...found.map((it) => askWords(it, now, at, this.name)), ...apart.map((it) => apartWords(it, now, at, this.name)), ...(unreadableDoses ? [UNREAD] : [])], already: found.some((it) => it.is === 'already') }
  }

  // Each of these resolves to what [undo] takes, a list, or to null if nothing was done.

  /** [slot] is which of its times it was for, if any. Whoever is in may do this. */
  async log(/** @type {string} */ medicine, /** @type {Slot|null} */ slot, /** @type {boolean} */ taken, at = this.#clock()) {
    if (!this.byId(medicine)) return null
    const dose = { id: crypto.randomUUID(), medicine, taken, at: Math.min(at, this.#clock()), slot: slot?.name ?? null, due: slot?.at ?? null, by: this.#me, note: '' }
    return [(await this.space.save(TAKEN, doseJson(dose), dose.at, dose.id)).undo]
  }
  /** Takes back that it was taken or skipped. */
  async takeAway(/** @type {Dose} */ dose) { return this.mayTakeBack(dose) ? undoOf(await this.space.delete(dose.id)) : null }

  async add(/** @type {Medicine} */ medicine) { return this.mayChange ? [(await this.space.save(MEDICINE, medicineJson(medicine), this.#clock(), medicine.id)).undo] : null }

  /** [before] is what they began with: what somebody else has changed meanwhile stays, unless they changed the same. */
  change(/** @type {Medicine} */ before, /** @type {Medicine} */ after) {
    return this.#change(before.id, (it) => {
      const isChanged = (...fields) => pick(before, fields) !== pick(after, fields)
      return { ...it, ...Object.fromEntries([...(isChanged(...TIMES) ? TIMES : []), ...OTHERS.filter((field) => isChanged(field))].map((field) => [field, after[field]])) }
    })
  }
  /** Somebody held [seen] against the box. Null if it isn't that any more. */
  check(/** @type {Medicine} */ seen) { return this.#change(seen.id, (it) => (sameBox(it, seen) ? { ...it, checkedAt: this.#clock(), checkedBy: this.#me } : null)) }
  /** Its picture. That it was held against the box stays. */
  look(id, /** @type {import('./medicinelooks.js').Look} */ look) { return this.#change(id, (it) => ({ ...it, look })) }
  /** From now on, or going on with it. What was logged stays. */
  stop(id) { return this.#change(id, (it) => ({ ...it, stopped: this.#clock() })) }
  resume(id) { return this.#change(id, (it) => goingOn(it, this.#clock())) }
  /** Out of the way with all that was logged, or back among the finished ones. */
  archive(id, /** @type {boolean} */ away) { return this.#change(id, (it) => archived(it, away, standing(it, this.read.doses, this.#clock()).stage === 'over', this.#clock())) }
  /** One that waited for another. */
  begin(id) { return this.#change(id, (it) => (it.after === null ? null : begun(it, this.#clock()))) }
  /** Null if it can't be: move() in js/medicinetimes.js says why. */
  move(id, /** @type {Slot} */ slot, /** @type {number} */ to, /** @type {'one'|'later'|'all'} */ which) { return this.#change(id, (it) => move(it, slot, to, which, this.read.doses).medicine ?? null) }

  async #change(id, edit) {
    if (!this.mayChange) return null
    return undoOf(await this.space.change(id, ({ json }) => {
      const it = medicineFrom(id, json)
      const next = it && edit(it)
      return next ? medicineJson(next, json) : null
    }))
  }
  /** With all that was logged for it. */
  async delete(/** @type {string} */ id) {
    if (!this.mayChange) return null
    const mine = this.space.all(TAKEN).filter((it) => it.json.medicine === id).map((it) => it.id)
    const undo = []
    for (const one of [id, ...mine]) undo.push(...(undoOf(await this.space.delete(one)) ?? []))
    return undo.length ? undo : null
  }
  /** Whose they are. */
  async say(/** @type {string} */ whose) { return this.mayChange ? [(await this.space.save(WHOSE, { v: 1, name: whose.trim() }, this.#clock(), WHOSE)).undo] : null }

  /** False if any of it has been changed since, here or on another phone. */
  async undo(changes) {
    let all = true
    for (const one of changes.toReversed()) if (!(await this.space.undo(one))) all = false
    return all
  }
}
const undoOf = (done) => (done ? [done.undo] : null)
