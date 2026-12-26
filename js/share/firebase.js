import { databaseAddress } from './family.js'

/** No connection, or no sensible answer. It will be tried again. */
export class Unreachable extends Error {}

/** The database answered, but not as hoped. The message is for the person. */
export class Trouble extends Error {}

/** Its rules said no: either they aren't ours, or a newer version is already there. */
export class Refused extends Trouble {
  constructor() {
    super("The family's database turned this phone away. Its rules may have been changed. Paste them in again, as when it was set up.")
  }
}

export class Missing extends Trouble {
  constructor() {
    super("The family's database isn't there any more. Everything is still on this phone. If it was set up again, ask for a new invite.")
  }
}

function trouble(status) {
  // 400 is what a query gets when the rules lack the index.
  if (status === 400 || status === 401) return new Refused()
  if (status === 404) return new Missing()
  if ([402, 403, 423, 429].includes(status)) {
    return new Trouble(
      "The family's database isn't taking anything at the moment. It may have reached its free limit or been switched off: " +
        'the Firebase website will say. Everything is still on this phone.',
    )
  }
  return new Trouble("The family's database isn't working properly at the moment. The app will keep trying.")
}

const READ = 20_000
/** Firebase says something at least every 30 seconds, so after this long the line is dead. */
const QUIET = 75_000
const LOOK = 5_000
const MOST = 64 * 1024 * 1024

/**
 * Hangs up once nothing has come for [patience], by the clock on the wall: a page's timers stand still while iOS has it asleep, and by
 * the time it wakes the line has usually gone without a word.
 */
class Patience {
  #hangUp = new AbortController()
  #timer
  constructor(patience, signal) {
    this.signal = signal ? AbortSignal.any([signal, this.#hangUp.signal]) : this.#hangUp.signal
    this.heard()
    let looked = Date.now()
    this.#timer = setInterval(() => {
      const now = Date.now()
      if (now - this.last > patience || now - looked > QUIET / 2) this.#hangUp.abort()
      looked = now
    }, Math.min(LOOK, patience / 4))
  }
  heard() {
    this.last = Date.now()
  }
  done() {
    clearInterval(this.#timer)
    this.#hangUp.abort()
  }
}

/**
 * One room in the family's Firebase Realtime Database, over its REST API as a web page can use it. What Android does and a page can't:
 * name itself (User-Agent), and look at a redirect before following it. So the page's own Content-Security-Policy keeps it to Firebase's
 * addresses, and where an answer came from is looked at here once more.
 *
 * What it holds is { place, content, version, time }, still locked.
 */
export class FamilyDatabase {
  #base
  #extra
  #room
  #read
  #quiet

  constructor(address, room, { read = READ, quiet = QUIET } = {}) {
    const [base, extra = ''] = address.split('?')
    this.#base = base.replace(/\/$/, '')
    this.#extra = extra
    this.#room = room
    this.#read = read
    this.#quiet = quiet
  }

  /** Null if there is nothing there. */
  async get(place, signal) {
    return kept(place, await this.#call('GET', `/${place}`, '', undefined, signal))
  }

  /** The oldest [limit] things that arrived at [from] or later. */
  async since(from, limit, signal) {
    return all(await this.#call('GET', '', `orderBy=%22t%22&startAt=${from}&limitToFirst=${limit}`, undefined, signal))
  }

  /** Puts everything there at once, or nothing. @throws Refused if any of it is older than what is there. */
  async put(items, signal) {
    const body = Object.fromEntries(items.map((k) => [k.place, { v: k.content, u: k.version, t: { '.sv': 'timestamp' } }]))
    await this.#call('PATCH', '', 'print=silent', JSON.stringify(body), signal)
  }

  /**
   * What is there since [from], then whatever changes, until the line drops: { kept, unclear }, where unclear means that the room should be
   * looked at afresh.
   */
  async *listen(from, signal) {
    let name = ''
    let initial = true
    for await (const text of this.#lines(this.#url('', `orderBy=%22t%22&startAt=${from}`), signal)) {
      if (text.startsWith('event:')) name = text.slice(6).trim()
      if (!text.startsWith('data:')) continue
      if (name === 'cancel' || name === 'auth_revoked') throw new Refused()
      if (name !== 'put' && name !== 'patch') continue
      yield news(parsed(text.slice(5)), initial)
      initial = false
    }
    throw new Unreachable()
  }

  #url(path, query) {
    const all = [query, this.#extra].filter(Boolean).join('&')
    return `${this.#base}/rooms/${this.#room}${path}.json${all ? `?${all}` : ''}`
  }

  async #fetch(url, options, patience) {
    try {
      // No headers but Accept, which any page may send anywhere: the fewer the browser has to ask permission for, the fewer can be refused.
      const reply = await fetch(url, { ...options, signal: patience.signal, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' })
      patience.heard()
      if (reply.url && !sameDatabase(reply.url, url)) throw new Unreachable()
      return reply
    } catch {
      throw new Unreachable()
    }
  }

  async #call(method, path, query, body, signal) {
    // A long text takes its time on a poor line, and nothing is heard until all of it has gone.
    const patience = new Patience(this.#read + (body?.length ?? 0) / 10, signal)
    try {
      const reply = await this.#fetch(this.#url(path, query), { method, body }, patience)
      let text = ''
      for await (const part of parts(reply, patience)) {
        text += part
        if (text.length > MOST) throw new Unreachable()
      }
      if (!reply.ok) throw trouble(reply.status)
      return method === 'GET' ? parsed(text) : null
    } finally {
      patience.done()
    }
  }

  async *#lines(url, signal) {
    const patience = new Patience(this.#quiet, signal)
    try {
      const reply = await this.#fetch(url, { headers: { Accept: 'text/event-stream' } }, patience)
      if (reply.status !== 200) throw trouble(reply.status)
      let held = []
      for await (const part of parts(reply, patience)) {
        const lines = part.split('\n')
        while (lines.length > 1) {
          held.push(lines.shift())
          yield held.join('').replace(/\r$/, '')
          held = []
        }
        held.push(lines[0])
      }
    } finally {
      patience.done()
    }
  }
}

async function* parts(reply, patience) {
  if (!reply.body) return
  const reader = reply.body.getReader()
  const decoder = new TextDecoder()
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      patience.heard()
      yield decoder.decode(value, { stream: true })
    }
  } catch {
    throw new Unreachable()
  } finally {
    reader.cancel().catch(() => {})
  }
  yield decoder.decode()
}

/** Firebase may send a request on to another of its servers, never anywhere else. */
const sameDatabase = (to, from) => new URL(to).host === new URL(from).host || databaseAddress(new URL(to).origin) !== null

function parsed(text) {
  try {
    return JSON.parse(text)
  } catch {
    throw new Unreachable()
  }
}

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value)

/** Leaves out what can't have come from the app. */
function kept(place, value) {
  if (!isObject(value) || typeof value.v !== 'string' || typeof value.u !== 'number' || typeof value.t !== 'number') return null
  return { place, content: value.v, version: Math.trunc(value.u), time: Math.trunc(value.t) }
}

const all = (value) => (isObject(value) ? Object.entries(value).map(([place, v]) => kept(place, v)).filter(Boolean) : [])

function news(data, initial) {
  const path = String(data?.path ?? '').replace(/^\/+|\/+$/g, '')
  if (!path) {
    const found = all(data?.data)
    return { kept: found, unclear: !found.length && !initial }
  }
  return path.includes('/') ? { kept: [], unclear: true } : { kept: [kept(path, data.data)].filter(Boolean), unclear: false }
}
