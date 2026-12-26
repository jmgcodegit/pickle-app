// Where the log is kept on this phone: IndexedDB. Nothing counts as saved until the phone says that the whole transaction is.

const NAME = 'pickle'
const VERSION = 1
const STORES = ['entries', 'gone', 'people', 'unsent', 'kept']

/** Something couldn't be saved or read. The message is for the person. */
export class NotSaved extends Error {}

const FULL = "This phone has no room left, so that wasn't saved. Delete something, such as a few videos, then try again."
const NEWER = 'A newer version of this app has used this log. Close the app completely, then open it again.'
const STUCK = "This phone isn't letting the app keep anything just now, so that wasn't saved. Close the app completely, open it again, then try once more."

/** What a page can meet when iOS has put it to sleep and dropped its line to the storage. The next attempt usually works. */
const PASSING = ['InvalidStateError', 'UnknownError', 'AbortError', 'TransactionInactiveError', 'TimeoutError']

function inWords(e) {
  return new NotSaved(e?.name === 'QuotaExceededError' ? FULL : e?.name === 'VersionError' ? NEWER : STUCK, { cause: e })
}

const answer = (request) =>
  new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })

/** One transaction. Only its own promises may be waited for inside it, or the phone thinks it is over. */
class Transaction {
  /** What was written, in order: [store, id, value], with null for a deletion. */
  written = []

  constructor(tx) {
    this.tx = tx
  }
  get(store, id) {
    return answer(this.tx.objectStore(store).get(id))
  }
  all(store) {
    return answer(this.tx.objectStore(store).getAll())
  }
  ids(store) {
    return answer(this.tx.objectStore(store).getAllKeys())
  }
  /** The running timers, by when they began. */
  async open() {
    const rows = await answer(this.tx.objectStore('entries').index('open').getAll())
    return rows.map((r) => r.entry).sort((a, b) => a.start - b.start)
  }
  put(store, value) {
    this.written.push([store, value.id, value])
    return this.#asked(this.tx.objectStore(store).put(value))
  }
  delete(store, id) {
    this.written.push([store, id, null])
    return this.#asked(this.tx.objectStore(store).delete(id))
  }
  /** Few wait for a write. One that fails takes the whole transaction back, and that is where it is noticed. */
  #asked(request) {
    const done = answer(request)
    done.catch(() => {})
    return done
  }
}

export class Store {
  #db = null
  #opening = null
  #idb
  #patience

  /** [patience]: how long one attempt may take, in milliseconds. */
  constructor({ idb, patience = 10_000 } = {}) {
    this.#idb = idb
    this.#patience = patience
  }

  /** Runs all of [work], or none of it, with nobody else writing in between, not even another tab. Resolves once it is safely stored. */
  write(work) {
    return this.#attempt('readwrite', work)
  }

  read(work) {
    return this.#attempt('readonly', work)
  }

  close() {
    this.#db?.close()
    this.#db = null
  }

  async #attempt(mode, work) {
    for (let tries = 0; ; tries++) {
      try {
        return await this.#once(await this.#open(), mode, work)
      } catch (e) {
        if (!PASSING.includes(e?.name) || tries === 3) throw e instanceof DOMException ? inWords(e) : e
        this.close()
        await new Promise((resolve) => setTimeout(resolve, 60 * 4 ** tries))
      }
    }
  }

  #once(db, mode, work) {
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORES, mode, { durability: 'strict' })
      const t = new Transaction(tx)
      let result
      let failure = null
      let finished = false
      const undo = (e) => {
        failure ??= e
        try {
          tx.abort()
        } catch {
          return // Over already: one of the two below has said, or is about to say, how it went.
        }
        clearTimeout(waiting)
        reject(failure)
      }
      // Taken back before it is tried again, so that a late one can never land on top of something newer.
      const waiting = setTimeout(() => undo(new DOMException('No answer', 'TimeoutError')), this.#patience)
      tx.oncomplete = () => {
        clearTimeout(waiting)
        if (finished) resolve({ result, written: t.written })
        else reject(failure ?? new DOMException('It ended early', 'AbortError'))
      }
      tx.onabort = () => {
        clearTimeout(waiting)
        reject(tx.error?.name === 'QuotaExceededError' ? tx.error : (failure ?? tx.error ?? new DOMException('Taken back', 'AbortError')))
      }
      work(t).then((r) => {
        result = r
        finished = true
      }, undo)
    })
  }

  #open() {
    if (this.#db) return this.#db
    this.#opening ??= this.#reallyOpen().finally(() => {
      this.#opening = null
    })
    return this.#opening
  }

  #reallyOpen() {
    return new Promise((resolve, reject) => {
      const waiting = setTimeout(() => reject(new DOMException('No answer', 'TimeoutError')), this.#patience)
      const idb = this.#idb ?? globalThis.indexedDB
      if (!idb) throw new DOMException('No storage', 'NotSupportedError')
      const request = idb.open(NAME, VERSION)
      request.onupgradeneeded = () => {
        for (const store of STORES) {
          const made = request.result.createObjectStore(store, { keyPath: 'id' })
          if (store === 'entries') made.createIndex('open', 'open')
        }
      }
      request.onerror = () => {
        clearTimeout(waiting)
        reject(request.error)
      }
      request.onsuccess = () => {
        clearTimeout(waiting)
        const db = request.result
        this.#db = db
        const forget = () => {
          if (this.#db === db) this.#db = null
        }
        db.onclose = forget
        // A newer version of the app, in another tab, wants to change the storage.
        db.onversionchange = () => {
          db.close()
          forget()
        }
        resolve(db)
      }
    })
  }
}
