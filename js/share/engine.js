import { NotSaved } from '../store.js'
import { newRoom } from './family.js'
import { FamilyDatabase, Missing, Refused, Trouble, Unreachable } from './firebase.js'
import { idOf, inOrder, itemText, readItem, versionOf } from './item.js'
import { FORMAT, isNewer, Vault } from './vault.js'

/** This phone isn't sharing that log any more. */
export class Left extends Error {}

/** Taps that come together go together. */
const TOGETHER = 300
const FIRST_WAIT = 1_000
/** Something that hangs up on us straight away isn't asked every second. */
const STEADY = 20_000
const LONGEST_WAIT = 20_000
const OVERLAP = 10_000
const PAGE = 200
/** Less than [PAGE], since they all arrive in the same moment. */
const MOST_AT_ONCE = 100
const MOST_TEXT = 500_000

/** So late after it was made, something that arrives may only have been brought along. */
const AT_ONCE = 120_000

export const GONE = "The shared log in this invite isn't there any more. Ask for a new invite."
const NEWER_APP = 'Another phone has a newer version of the app. Close this one completely and open it again, so that it gets the new one too.'

export const sleep = (millis, signal) =>
  new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new Unreachable())
    const stop = () => {
      clearTimeout(timer)
      reject(new Unreachable())
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', stop)
      resolve()
    }, millis)
    signal?.addEventListener('abort', stop, { once: true })
  })

/**
 * Dealings with one family's room: keeps this phone and the family's database the same.
 *
 * The database holds the newest version of every item, and its rules refuse older ones. Each phone fetches what arrived since it last
 * looked, then sends what is waiting. Both may be repeated or cut off at any point, and done by two tabs at once: an item is only ticked
 * off once the database has it, and the place this phone has read up to is saved together with what came before it.
 *
 * [shelf] is this phone's side: unsent(), markSent(items), receive(items, upTo) -> whether it got further than before, memory() -> { log, cursor, format, away, moved },
 * startOver(log), seen(people, at), due(), which queues what it is time to say, and changed(signal), which resolves when something in the queue has changed since the last time. All but the last throw [Left] once this
 * phone has another family or none.
 */
export class Session {
  #shelf
  #database
  #vault
  #first
  #busy = Promise.resolve()
  /** The log that [#there] and [#stuck] are about. Another tab may have started over with a new one. */
  #log = null
  /** What the database is known to have, by place. */
  #there = new Map()
  /** Can't be sent: something newer is in its place that this version of the app can't read. */
  #stuck = new Set()
  /** A fetch was cut off, so the next one can go on right where it was: the look at what is a little older comes with [listen]. */
  #midway = false
  /** Goes up with everything that got through for the first time. */
  progress = 0
  /** For the person, though all is well otherwise. */
  notice = null

  static async of(family, shelf, open = (f) => new FamilyDatabase(f.database, f.room)) {
    const session = new Session()
    session.#shelf = shelf
    session.#database = open(family)
    session.#vault = await Vault.of(family)
    // Marks the log's beginning. If someone empties or replaces the database, a new one tells both phones to send everything again.
    session.#first = await session.#vault.place('first')
    return session
  }

  sync(signal) {
    return this.#alone(async () => {
      await this.#checkLog(signal)
      await this.#pull(signal)
      await this.#shelf.due()
      await this.#push(signal)
    })
  }

  /**
   * Who is the admin from now on, which counts only once it is there. [make] gets asked once everything has been fetched, for a claim, or null if
   * that isn't for this phone to say. False if so.
   */
  claim(make, signal) {
    return this.#alone(async () => {
      await this.#checkLog(signal)
      await this.#pull(signal)
      const claim = await make()
      if (!claim) return false
      const mine = await this.#lock({ claim })
      await this.#database.put([mine], signal)
      this.#there.set(mine.place, mine.item)
      await this.#shelf.receive([mine.item], 0)
      return true
    })
  }

  /** Only fetches, for a phone about to go elsewhere. */
  fetch(signal) {
    return this.#alone(async () => {
      if ((await this.#shelf.memory()).log) await this.#pull(signal)
    })
  }

  /** A last word in a place this phone has left. */
  async say(item, signal) {
    await this.#database.put([await this.#lock(item)], signal)
  }

  /** Creates the log, and makes sure that the database's rules do their part. @throws Refused if they don't. */
  async prepare() {
    await this.startLog(undefined, 2)
    await this.#database.since(0, 1)
    const stale = await this.startLog(undefined, 1).then(() => true, (e) => {
      if (!(e instanceof Refused)) throw e
      return false
    })
    if (stale) throw new Refused()
  }

  /** Goes on until the line drops. [onNews] is called for each sign of life, the first time once everything is up to date. */
  async listen(signal, onNews) {
    const both = new AbortController()
    const until = AbortSignal.any([signal, both.signal])
    const tasks = [this.#sending(until), this.#hearing(until, onNews)]
    try {
      await Promise.race(tasks)
    } finally {
      both.abort()
      await Promise.allSettled(tasks)
    }
  }

  async #sending(signal) {
    while (true) {
      await this.#shelf.changed(signal)
      await sleep(TOGETHER, signal)
      await this.#alone(() => this.#push(signal))
    }
  }

  async #hearing(signal, onNews) {
    for await (const { kept, unclear } of this.#database.listen(await this.#from(), signal)) {
      // Emptied, or changed in a way the app never does: start again from the beginning of a sync.
      // Nothing at all may mean the same: then it was emptied just before we began to listen.
      if (unclear || (!kept.length && !(await this.#database.get(this.#first, signal)))) throw new Unreachable()
      await this.#alone(() => this.#take(kept))
      onNews()
    }
  }

  /** The log's name, blank if it is locked with another key, or null if there is none. */
  async findLog(signal) {
    const found = await this.#database.get(this.#first, signal)
    return found && this.#nameOf(found)
  }

  /** One thing at a time, except waiting for news. */
  #alone(work) {
    const done = this.#busy.then(work)
    this.#busy = done.catch(() => {})
    return done
  }

  async #nameOf(kept) {
    if (isNewer(kept.content)) throw new Trouble(NEWER_APP)
    const text = await this.#vault.open(kept.place, kept.version, kept.content)
    try {
      return String(JSON.parse(text)?.log ?? '')
    } catch {
      return ''
    }
  }

  async #beginning(version) {
    const text = JSON.stringify({ log: newRoom() })
    return { place: this.#first, content: await this.#vault.close(this.#first, version, text), version }
  }

  /** Starts a new log in an empty room. */
  async startLog(signal, version = 2) {
    await this.#database.put([await this.#beginning(version)], signal)
  }

  async #checkLog(signal) {
    const found = await this.#database.get(this.#first, signal)
    let log = found && (await this.#nameOf(found))
    if (!log) {
      try {
        await this.startLog(signal, (found?.version ?? 1) + 1)
      } catch (e) {
        // The other phone may have been quicker.
        if (!(e instanceof Refused)) throw e
      }
      log = await this.findLog(signal)
      if (!log) throw new Refused()
    }
    if (log !== this.#log) {
      this.#there.clear()
      this.#stuck.clear()
      this.#log = log
    }
    const memory = await this.#shelf.memory()
    // What an older version of the app skipped, this one may understand.
    if (log !== memory.log || memory.format !== FORMAT) {
      this.#midway = false
      await this.#shelf.startOver(log, FORMAT)
    }
  }

  /** A little before the last one: the database's clock may have been put right since. */
  async #from() {
    return Math.max(0, (await this.#shelf.memory()).cursor - OVERLAP)
  }

  async #pull(signal) {
    let from = this.#midway ? (await this.#shelf.memory()).cursor : await this.#from()
    let limit = PAGE
    while (true) {
      const page = await this.#database.since(from, limit, signal)
      await this.#take(page)
      this.#midway = page.length === limit
      if (!this.#midway) return
      const last = latest(page)
      // A page full of things that arrived in the same moment, or it would come round for ever.
      if (last === from) limit *= 2
      else from = last
    }
  }

  /** [ordered]: nothing that arrived earlier is still missing. */
  async #take(page, ordered = true) {
    if (!page.length) return
    const items = (await Promise.all(page.map(async (kept) => ({ place: kept.place, item: await this.#read(kept) })))).filter((f) => f.item)
    if (await this.#shelf.receive(items.map((f) => f.item), ordered ? latest(page) : 0)) this.progress++
    await this.#lookWhoCame(page, items)
    for (const { place, item } of items) this.#there.set(place, item)
  }

  /**
   * After a move: whoever joins says their name once more. Older versions don't, so someone who has just added something is here as well. Not if it
   * took long to arrive or began before the last one joined: then it may only have been brought along from the old place.
   */
  async #lookWhoCame(page, items) {
    const { away = {}, moved = 0 } = await this.#shelf.memory()
    if (!Object.keys(away).length) return
    const arrived = new Map(page.map((kept) => [kept.place, kept.time]))
    // What this phone sent itself comes back too, and may be by someone whose clock is fast.
    const fresh = items.filter(({ place, item }) => !this.#there.has(place) || itemText(this.#there.get(place)) !== itemText(item))
    const joined = fresh.filter(({ item }) => item.person && item.person.updatedAt > (away[item.person.id] ?? Infinity))
    const since = Math.max(moved, ...joined.map(({ place }) => arrived.get(place)))
    const adding = fresh.filter(({ place, item }) => item.entry && item.entry.start > since && arrived.get(place) - item.entry.updatedAt < AT_ONCE)
    const seen = [...joined.map(({ item }) => item.person.id), ...adding.map(({ item }) => item.entry.addedBy)].filter((id) => id in away)
    if (seen.length) await this.#shelf.seen(seen, since)
  }

  async #read(kept) {
    if (kept.place === this.#first) return null
    if (isNewer(kept.content)) this.notice = NEWER_APP
    const text = await this.#vault.open(kept.place, kept.version, kept.content)
    const item = text === null ? null : readItem(text)
    return item && (await this.#placeOf(item)) === kept.place && versionOf(item) === kept.version ? item : null
  }

  #placeOf(item) {
    return this.#vault.place(`item ${idOf(item)}`)
  }

  async #lock(item) {
    const place = await this.#placeOf(item)
    const version = versionOf(item)
    return { item, place, version, content: await this.#vault.close(place, version, itemText(item)) }
  }

  async #push(signal) {
    let refused = 0
    while (true) {
      const known = []
      const rest = []
      for (const item of inOrder(await this.#shelf.unsent())) {
        const place = await this.#placeOf(item)
        if (this.#stuck.has(place)) continue
        const there = this.#there.get(place)
        const has = there && (versionOf(there) > versionOf(item) || itemText(there) === itemText(item))
        ;(has ? known : rest).push(item)
      }
      if (known.length) await this.#shelf.markSent(known)
      if (!rest.length) return
      for await (const part of this.#portions(rest)) {
        try {
          await this.#send(part, signal)
          refused = 0
        } catch (e) {
          if (!(e instanceof Refused)) throw e
          // Most likely the other phone changed something a moment ago. If fetching that doesn't settle it, find out which.
          if (++refused === 1) await this.#pull(signal)
          else for (const { item } of part) await this.#sendAlone(item, signal)
          break
        }
      }
    }
  }

  async #send(part, signal) {
    await this.#database.put(part, signal)
    this.progress++
    for (const { place, item } of part) this.#there.set(place, item)
    await this.#shelf.markSent(part.map((p) => p.item))
  }

  async #sendAlone(item, signal) {
    for (let tries = 0; tries < 3; tries++) {
      const mine = await this.#lock(item)
      try {
        return await this.#send([mine], signal)
      } catch (e) {
        if (!(e instanceof Refused)) throw e
        const theirs = await this.#database.get(mine.place, signal)
        if (!theirs) throw e
        if (theirs.version > mine.version) {
          if (!(await this.#read(theirs))) this.#stuck.add(mine.place)
          return this.#take([theirs], false)
        }
      }
    }
    throw new Refused()
  }

  /** Locked, and in portions that also get through on a poor connection. */
  async *#portions(items) {
    let part = []
    let size = 0
    for (const item of items) {
      const locked = await this.#lock(item)
      if (part.length === MOST_AT_ONCE || (part.length && size + locked.content.length > MOST_TEXT)) {
        yield part
        part = []
        size = 0
      }
      part.push(locked)
      size += locked.content.length
    }
    yield part
  }
}

const latest = (page) => page.reduce((t, kept) => Math.max(t, kept.time), 0)

/** Stays in touch until [signal]. [tell] hears { state: 'live' | 'connecting' | 'offline' | 'trouble', message } as it changes. */
export async function stayLive(session, signal, tell, firstWait = FIRST_WAIT) {
  let wait = firstWait
  let state = 'connecting'
  const say = (now, message = null) => {
    state = now
    if (!signal.aborted) tell({ state, message })
  }
  while (!signal.aborted) {
    if (state === 'live') say('connecting')
    let liveSince = 0
    const before = session.progress
    try {
      await session.sync(signal)
      if (state !== 'live') say('connecting', session.notice)
      await session.listen(signal, () => {
        liveSince ||= Date.now()
        say('live', session.notice)
      })
    } catch (e) {
      if (e instanceof Left) return
      // Lines drop all the time. It is only offline if a new one can't be had.
      if (e instanceof Unreachable) say(liveSince ? 'connecting' : 'offline')
      // Anything unforeseen would be a mistake in here; the log on this phone must go on working regardless.
      else say('trouble', e instanceof Trouble || e instanceof NotSaved ? e.message : 'Something went wrong while sharing. The app will keep trying.')
    }
    if (session.progress > before || (liveSince && Date.now() - liveSince > STEADY)) wait = firstWait
    await sleep(wait + (Math.random() * wait) / 2, signal).catch(() => {})
    wait = Math.min(wait * 2, LONGEST_WAIT)
  }
}

/** For the person. @throws what isn't about the database */
export function whyNot(e) {
  if (e instanceof Unreachable) return "Couldn't reach the database. Check that this phone is online, then try again."
  if (e instanceof Trouble) return e.message
  throw e
}

/** Null if the invite's log is there and opens with its key, else what is wrong. */
export async function whyNotJoin(session) {
  try {
    const log = await session.findLog()
    if (log === null) return GONE
    return log ? null : "That invite doesn't fit this shared log. Ask for a new one."
  } catch (e) {
    return e instanceof Missing ? GONE : whyNot(e)
  }
}
