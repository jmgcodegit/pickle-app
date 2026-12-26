import { fromBase64, toBase64 } from './share/bytes.js'
import { Left, Session, stayLive, whyNotJoin } from './share/engine.js'
import { readInvite, sameFamily } from './share/family.js'
import { inOrder, plainEntry, plainPerson, readEntry, write } from './share/item.js'
import * as ledger from './share/ledger.js'
import { isRunning } from './share/settle.js'
import { NotSaved, Store } from './store.js'

export { NotSaved }

/** Glancing at another app is no reason to hang up. */
const LINGER = 5_000
const LOCK = 'pickle-share'
const OFF = { state: 'off', message: null }
const CONNECTING = { state: 'connecting', message: null }

const byStart = (a, b) => b.start - a.start || (a.id < b.id ? -1 : 1)

/** Checked as strictly as the other phone will: an entry that it couldn't read would never be seen there. */
function checked(entry) {
  const whole = (time) => (typeof time === 'number' ? Math.round(time) : time)
  try {
    return readEntry({
      ...entry,
      id: entry.id ?? crypto.randomUUID(),
      start: whole(entry.start),
      end: whole(entry.end),
      segments: entry.segments?.map((s) => ({ ...s, start: whole(s.start), end: whole(s.end) })),
      updatedAt: 0,
    })
  } catch {
    throw new NotSaved("That doesn't fit together, so it wasn't saved. Check its times, then try again.")
  }
}

/** The log on this phone. It is complete by itself; sharing goes on behind it. */
class Log extends EventTarget {
  #store
  #options
  #rows = { entries: new Map(), gone: new Map(), people: new Map(), unsent: new Map(), kept: new Map() }
  #sorted = null
  #loaded = false
  #trouble = null
  #family = null
  #status = OFF
  /** Versions that came from the other phone since the app started. */
  #arrived = new Map()
  /** What waits for something new in the queue. */
  #queue = { version: 0, waiting: new Set() }
  #channel = null
  /** Goes on while this page is the one that shares: { family, stop }. */
  #run = null
  #leading = false
  #hidden = null
  #linger
  #listening = new AbortController()

  constructor(options) {
    super()
    this.#options = options
    this.#store = new Store(options)
  }

  // What is there, always at hand.

  /** Newest start first. */
  get entries() {
    this.#sorted ??= [...this.#rows.entries.values()].map((row) => row.entry).sort(byStart)
    return this.#sorted
  }

  get running() {
    const running = this.entries.filter(isRunning)
    return { feed: running.find((e) => e.kind === 'BREAST') ?? null, sleep: running.find((e) => e.kind === 'SLEEP') ?? null }
  }

  get people() {
    const people = [...this.#rows.people.values()].filter((p) => !ledger.BABY_DETAILS.includes(p.id))
    return new Map(people.map(({ id, name }) => [id, { id, name }]))
  }

  /** The id is null until this phone has a name or shares. */
  get me() {
    const id = this.#settings.me || null
    return { id, name: this.#rows.people.get(id)?.name ?? '' }
  }

  get baby() {
    return { ...this.#settings.baby }
  }

  get sharing() {
    return { on: Boolean(this.#family), ...this.#status, waiting: this.#family ? this.#rows.unsent.size : 0 }
  }

  /** Null, or why nothing can be saved or read at the moment. */
  get trouble() {
    return this.#trouble
  }

  get #settings() {
    return { me: '', baby: { name: '', born: null }, ...this.#rows.kept.get('settings')?.value }
  }

  // What changes it. Each resolves once it is safely stored on this phone, and throws NotSaved, whose message is for the person, if it isn't.

  /** Resolves to { saved: [the entry as it was saved], undo }. */
  save(entry) {
    return this.saveAll([entry])
  }

  /** All of them or none. Resolves to { saved, undo }; [undo] goes to the function of that name. */
  async saveAll(entries) {
    const good = entries.map(checked)
    return this.#write(async (t) => {
      const before = await this.#before(t, good.map((e) => e.id))
      const saved = []
      for (const entry of good) saved.push(await ledger.save(t, entry))
      await ledger.settleTimers(t)
      return { saved, undo: { ...before, left: new Map(saved.map((e) => [e.id, e.updatedAt])) } }
    })
  }

  /**
   * Edits the entry as it is now, so that what the other parent changed meanwhile isn't overwritten. [edit] gets it and returns a new one.
   * Resolves to null if it isn't there any more, else as [save] does.
   */
  async change(id, edit) {
    return this.#write(async (t) => {
      const row = await t.get('entries', id)
      if (!row) return null
      const saved = await ledger.save(t, checked({ ...edit(row.entry), id }))
      await ledger.settleTimers(t)
      return { saved: [saved], undo: { restore: [row.entry], remove: [], left: new Map([[id, saved.updatedAt]]) } }
    })
  }

  /** Resolves to { undo }. */
  async remove(id) {
    return this.#write(async (t) => {
      const row = await t.get('entries', id)
      if (!row) return { undo: null }
      const { at } = await ledger.remove(t, id)
      return { undo: { restore: [row.entry], remove: [], left: new Map([[id, at]]) } }
    })
  }

  /** Takes back a change. False, and nothing is touched, if the other parent has changed any of it since: theirs may be the better one. */
  async undo({ restore, remove, left }) {
    if ([...left].some(([id, version]) => (this.#arrived.get(id) ?? -1) > version)) return false
    await this.#write(async (t) => {
      for (const id of remove) if (await t.get('entries', id)) await ledger.remove(t, id)
      for (const entry of restore) await ledger.put(t, entry)
      await ledger.settleTimers(t)
    })
    return true
  }

  async #before(t, ids) {
    const rows = await Promise.all(ids.map((id) => t.get('entries', id)))
    return { restore: rows.filter(Boolean).map((r) => r.entry), remove: ids.filter((_, i) => !rows[i]) }
  }

  /** [name] and [born] ('YYYY-MM-DD') are both optional. A blank stays on this phone: it never wipes out what the other parent typed. */
  async setBaby({ name, born }) {
    if (born && !ledger.isDate(born)) throw new NotSaved("That isn't a date, so it wasn't saved.")
    await this.#write(async (t) => {
      const now = await ledger.settings(t)
      const baby = { name: name === undefined ? now.baby.name : (name ?? '').trim(), born: born === undefined ? now.baby.born : born || null }
      await ledger.keep(t, 'settings', { ...now, baby })
      if (await t.get('kept', 'share')) await ledger.saveBabyDetails(t)
    })
  }

  /** What the parent holding this phone is called, for the mark on what they add. A blank is ignored. */
  async setMyName(name) {
    await this.#write((t) => this.#callMe(t, name))
  }

  async #callMe(t, name) {
    const text = (name ?? '').trim()
    if (!text) return
    const me = await ledger.identify(t)
    if ((await t.get('people', me))?.name !== text) await ledger.name(t, me, text)
  }

  // Sharing.

  /** { ok: true } or { ok: false, message }. Only looks at the text; [join] asks the database. */
  async readInvite(text) {
    const { message } = await readInvite(text)
    return message ? { ok: false, message } : { ok: true }
  }

  /** Joins with an invite. What is already on this phone is added to the log. { ok: true } or { ok: false, message }, and nothing has changed. */
  async join(text, myName) {
    const { family, message } = await readInvite(text)
    if (message) return { ok: false, message }
    try {
      if (sameFamily(family, this.#family)) {
        await this.setMyName(myName)
      } else {
        const problem = await whyNotJoin(await Session.of(family, null, this.#options.database))
        if (problem) return { ok: false, message: problem }
        // All at once: cut off in between, the baby's details here would later pass for newer than the other phone's.
        await this.#write(async (t) => {
          await ledger.begin(t)
          await this.#callMe(t, myName)
          await ledger.keep(t, 'share', { database: family.database, room: family.room, key: toBase64(family.key), log: null, cursor: 0, format: 0 })
        })
        askToKeep()
      }
      this.#tend(true)
      return { ok: true }
    } catch (e) {
      return { ok: false, message: e instanceof NotSaved ? e.message : 'Something went wrong while joining. Try again.' }
    }
  }

  /** Stops on this phone. Its copy of the log stays. */
  async leave() {
    await this.#write((t) => t.delete('kept', 'share'))
  }

  /** The Android app's backup: { name, text } of the file. */
  async backup() {
    const now = new Date()
    const two = (n) => String(n).padStart(2, '0')
    const people = [...this.#rows.people.values()].filter((p) => !ledger.BABY_DETAILS.includes(p.id))
    const { name, born } = this.#settings.baby
    const text = write(
      {
        app: 'pickle-tracker',
        format: 1,
        exportedAt: now.toISOString(),
        baby: { name, birthDate: born ?? undefined },
        people: people.length ? people.map(plainPerson) : undefined,
        entries: this.entries.toReversed().map(plainEntry),
      },
      1,
    )
    return { name: `pickle-backup-${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}.json`, text }
  }

  // Behind it.

  /** Never fails: if the log can't be read, [trouble] says why, and it goes on trying. */
  async start() {
    const { signal } = this.#listening
    this.#channel = this.#options.channel?.() ?? (globalThis.BroadcastChannel ? new BroadcastChannel(LOCK) : null)
    this.#channel?.addEventListener('message', ({ data }) => this.#heard(data), { signal })
    this.#channel?.unref?.() // Node only: a test's page is no reason to stay.
    const page = globalThis.document
    if (page) {
      this.#hidden = page.visibilityState === 'hidden' ? 0 : null
      const look = () => this.#look(page.visibilityState === 'hidden')
      page.addEventListener('visibilitychange', look, { signal })
      addEventListener('pageshow', look, { signal })
      addEventListener('pagehide', () => this.#look(true), { signal })
      // Whether it says so or not, trying is the only way to know.
      for (const event of ['online', 'offline']) addEventListener(event, () => this.#tend(true), { signal })
    }
    await this.#load()
    askToKeep()
    this.#channel?.postMessage({ what: 'status?' })
  }

  /** For tests: as if the page were closed. */
  close() {
    this.#listening.abort()
    clearTimeout(this.#linger)
    this.#run?.stop.abort()
    this.#run = null
    this.#channel?.close()
    this.#channel = null
    this.#store.close()
  }

  async #load() {
    try {
      const { result } = await this.#store.read(async (t) =>
        Object.fromEntries(await Promise.all(Object.keys(this.#rows).map(async (store) => [store, await t.all(store)]))),
      )
      for (const [store, rows] of Object.entries(result)) this.#rows[store] = new Map(rows.map((row) => [row.id, row]))
      this.#loaded = true
      this.#trouble = null
      this.#nudge()
      this.#changed()
    } catch (e) {
      this.#failed(e)
    }
  }

  async #write(work) {
    try {
      const { result, written } = await this.#store.write(work)
      this.#trouble = null
      for (const [store, id, row] of written) {
        if (row) this.#rows[store].set(id, row)
        else this.#rows[store].delete(id)
      }
      if (written.some(([store, , row]) => store === 'unsent' && row)) this.#nudge()
      if (written.length) {
        this.#channel?.postMessage({ what: 'changed' })
        this.#changed()
      }
      if (!this.#loaded) await this.#load()
      return result
    } catch (e) {
      if (e instanceof NotSaved) this.#failed(e)
      throw e
    }
  }

  #failed(e) {
    this.#trouble = e instanceof NotSaved ? e.message : 'Something went wrong with the log on this phone. Close the app completely, then open it again.'
    this.#tellPage()
    if (!this.#loaded) setTimeout(() => this.#listening.signal.aborted || this.#loaded || this.#load(), 5_000)
  }

  #changed(arrived = []) {
    this.#sorted = null
    const share = this.#rows.kept.get('share')?.value
    const family = share ? { database: share.database, room: share.room, key: fromBase64(share.key) } : null
    if (!sameFamily(family, this.#family)) {
      this.#family = family
      this.#tend(true)
    }
    this.#tellPage(arrived)
  }

  /** [arrived]: what the other parent did, as { id, before, after }. */
  #tellPage(arrived = []) {
    this.dispatchEvent(new CustomEvent('change', { detail: { arrived } }))
  }

  /** Something new may be waiting to be sent. */
  #nudge() {
    this.#queue.version++
    for (const wake of [...this.#queue.waiting]) wake()
  }

  #heard({ what, status }) {
    if (what === 'changed') this.#load()
    if (what === 'status?' && this.#leading) this.#channel?.postMessage({ what: 'status', status: this.#status })
    if (what === 'status' && !this.#leading && this.#family) {
      this.#status = status
      this.#tellPage()
    }
  }

  #look(hidden) {
    clearTimeout(this.#linger)
    if (hidden) {
      this.#hidden ??= Date.now()
      this.#linger = setTimeout(() => this.#tend(), LINGER)
      return
    }
    const away = this.#hidden === null ? 0 : Date.now() - this.#hidden
    this.#hidden = null
    if (!this.#loaded || away > LINGER) this.#load()
    // A line from before iOS put the page to sleep may be dead without knowing.
    this.#tend(away > LINGER || this.#status.state !== 'live')
  }

  /** Shares if there is a family and someone is looking, and not otherwise. [afresh] makes a new line even if there is one. */
  #tend(afresh = false) {
    if (this.#listening.signal.aborted) return
    const wanted = this.#family && (this.#hidden === null || Date.now() - this.#hidden < LINGER) ? this.#family : null
    if (this.#run && wanted && !afresh && sameFamily(this.#run.family, wanted)) return
    this.#run?.stop.abort()
    this.#run = null
    this.#leading = false
    this.#status = this.#family ? { ...CONNECTING, message: this.#status.message } : OFF
    if (wanted) {
      const stop = new AbortController()
      this.#run = { family: wanted, stop }
      this.#share(wanted, stop.signal)
    }
    this.#tellPage()
  }

  /**
   * One tab at a time is enough, though two would do no harm. The one looked at last takes over, so that a page iOS has frozen never holds
   * up another; the others wait for their turn.
   */
  async #share(family, signal) {
    const locks = 'locks' in this.#options ? this.#options.locks : globalThis.navigator?.locks
    for (let steal = true; locks && !signal.aborted; steal = false) {
      const taken = new AbortController()
      try {
        return await locks.request(LOCK, steal ? { steal } : { signal }, () => this.#stayLive(family, AbortSignal.any([signal, taken.signal])))
      } catch (e) {
        taken.abort()
        this.#leading = false
        if (e?.name !== 'AbortError') break
      }
    }
    if (!signal.aborted) await this.#stayLive(family, signal)
  }

  async #stayLive(family, signal) {
    if (signal.aborted) return
    this.#leading = true
    const tell = (status) => {
      if (signal.aborted) return
      this.#status = status
      this.#channel?.postMessage({ what: 'status', status })
      this.#tellPage()
    }
    try {
      await stayLive(await Session.of(family, this.#shelf(family), this.#options.database), signal, tell, this.#options.firstWait)
    } catch {
      tell({ state: 'trouble', message: 'Something went wrong while sharing. Close the app completely, then open it again.' })
    }
  }

  /** This phone's side of [Session]. */
  #shelf(family) {
    let seen = -1
    const mine = async (t) => {
      const share = (await t.get('kept', 'share'))?.value
      if (share?.room !== family.room || share.key !== toBase64(family.key)) throw new Left()
      return share
    }
    return {
      unsent: async () => {
        const { result } = await this.#store.read(async (t) => {
          await mine(t)
          return ledger.unsent(t)
        })
        return inOrder(result)
      },
      markSent: (items) =>
        this.#write(async (t) => {
          await mine(t)
          await ledger.markSent(t, items)
        }),
      receive: async (items, upTo) => {
        const { arrived, further } = await this.#write(async (t) => {
          const share = await mine(t)
          const further = upTo > share.cursor
          const changes = items.length ? await ledger.receive(t, items) : []
          // Together with what came before it: cut off at any point, nothing is skipped.
          if (further) await ledger.keep(t, 'share', { ...share, cursor: upTo })
          return { arrived: changes, further }
        })
        for (const { id, version } of arrived) this.#arrived.set(id, version)
        if (arrived.length) this.#tellPage(arrived)
        return further
      },
      memory: async () => (await this.#store.read(mine)).result,
      startOver: (log, format) =>
        this.#write(async (t) => {
          const share = await mine(t)
          await ledger.queueAll(t)
          await ledger.keep(t, 'share', { ...share, log, format, cursor: 0 })
        }),
      changed: (signal) =>
        new Promise((resolve, reject) => {
          const { waiting } = this.#queue
          const done = (settle) => {
            waiting.delete(wake)
            signal.removeEventListener('abort', stop)
            settle()
          }
          const wake = () => done(() => {
            seen = this.#queue.version
            resolve()
          })
          const stop = () => done(() => reject(new Left()))
          waiting.add(wake)
          signal.addEventListener('abort', stop)
          if (signal.aborted) stop()
          else if (seen !== this.#queue.version) wake()
        }),
    }
  }
}

/** Asks the phone not to clear the log away when it is short of room. */
function askToKeep() {
  globalThis.navigator?.storage?.persist?.().catch(() => {})
}

/** Always resolves. If the log can't be read, [Log.trouble] says why. [options] are for tests. */
export async function openLog(options = {}) {
  const log = new Log(options)
  await log.start()
  return log
}
