/**
 * Small documents beside the log, such as the tasks: the same as PrivateSpace on Android (privately/PrivateSpace.kt). Each is { id, type, json, at, updatedAt, addedBy }: a plain object by
 * id, what sort of thing it is in small letters, the moment it is about, its version, and whoever saved it first. Of two changes to the same one the newest wins as a whole, so whatever can
 * change by itself is a document of its own. A phone whose person can only change their own things writes over nobody else's: [change], [delete] and [undo] do nothing then, and [save] gives back
 * what is there, with nothing to undo. Leave fields you don't know where they are, as a later version may have written them.
 *
 * `log.space(topic)` gives one of these. Its documents reach everyone in the shared log, and are kept and sent as safely as the entries (js/share/ledger.js). A topic for only some of them,
 * in a room and with a key of its own, would be another class with these functions, and nothing that uses one would have to change.
 */
export const LONGEST = 50_000
const NAME = /^[A-Za-z0-9.:-][A-Za-z0-9.:_-]{0,79}$/
const TYPE = /^[a-z]{1,20}$/

export const inTime = (a, b) => a.at - b.at || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)

/** What both kinds have in common. [rows]() and [write](id, change, version) are theirs: change gets the document that is there, or null, and gives back the next one, null to delete it, or the same to leave it. */
export class Space {
  /** All of one [type], oldest `at` first. Always at hand; the log's `change` event says when to look again. */
  all(type) { return this.rows().filter((it) => it.type === type).sort(inTime) }
  byId(id) { return this.rows().find((it) => it.id === id) ?? null }

  /** Saves something new, or in place of what [id] was, and resolves to { document, undo } once it is safely on this phone; sending goes on by itself. [json] is written as a whole: see [change]. */
  async save(type, json, at, id = crypto.randomUUID()) {
    if (!TYPE.test(type) || !NAME.test(id) || JSON.stringify(json).length > LONGEST) throw new TypeError('Not a document')
    return (await this.write(id, (old) => ({ id, type, json, at, addedBy: old?.addedBy ?? null }))) ?? { document: this.byId(id), undo: null }
  }

  /** Changes the newest version of [id], with nothing in between, and its moment if [at] is given. Null, and nothing is written, if it isn't there or [edit] gives null. */
  async change(id, edit, at = null) {
    return this.write(id, (old) => {
      const json = old && edit(old)
      if (json && JSON.stringify(json).length > LONGEST) throw new TypeError('Too long')
      return json ? { ...old, json, at: at ?? old.at } : old
    })
  }

  /** Null if it isn't there. */
  async delete(id) { return this.write(id, () => null) }

  /** Fetches what the others have just done, before a question depends on it. Resolves within [timeout] milliseconds and never fails: true if this phone has all that the others have sent. */
  async look() { return true }

  /** False, and nothing is touched, if it has been changed since, here or on another phone. */
  async undo({ id, before, version }) { return (await this.write(id, () => before, version)) !== null }
}

/** Only in memory, and reaches nobody: for the made-up log, and for tests. */
export class PretendSpace extends Space {
  #documents = new Map()
  /** Of deleted ones too. */
  #versions = new Map()
  constructor(me = () => null, changed = () => {}) { super(); this.me = me; this.changed = changed }
  rows() { return [...this.#documents.values()] }
  async write(id, change, version = null) {
    if (version !== null && this.#versions.get(id) !== version) return null
    const before = this.#documents.get(id) ?? null
    const next = change(before)
    if (next === before) return null
    const updatedAt = Math.max(Date.now(), (this.#versions.get(id) ?? 0) + 1)
    const document = next && structuredClone({ ...next, updatedAt, addedBy: next.addedBy ?? this.me() })
    this.#versions.set(id, updatedAt)
    if (document) this.#documents.set(id, document)
    else this.#documents.delete(id)
    this.changed()
    return { document, undo: { id, before, version: updatedAt } }
  }
}
