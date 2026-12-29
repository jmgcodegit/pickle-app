// The private space: what only some of those in the shared log can see, such as Mum's medicines. A second room with a key of its own in the same
// database, kept in step by a second Session (share/engine.js) that is told nothing the first one knows. As privately/Privately.kt on Android.
//
// Who is in stands in the private room itself, in two kinds of document, where nobody else can read or change it: "_person", chosen by name, and "_phone", a
// phone of theirs with its public key. "_everyone" says that all in the log are to be. The key to the room is handed to each such phone through the shared one (share/handed.js). [#settle] brings all that into
// line whenever something changes. Everything it does may be cut off anywhere, and is then done again.
import { PRIVATE_DOC, bodyOf, documentRow, isDocument, isHousekeeping, isNewcomer, mayChoosePrivate, mayLetIn, typeOf, wayIn } from './private.js'
import { helpers, samePerson } from './rights.js'
import { fromBase64 } from './share/bytes.js'
import { Left, stayLive, whyNotJoin } from './share/engine.js'
import { newFamily, sameFamily } from './share/family.js'
import { codeOf, newPair, openGrant, seal, spaceOf } from './share/handed.js'
import { idOf, versionOf } from './share/item.js'
import * as ledger from './share/ledger.js'

/** So long a document may be, in characters. */
const LONGEST = 50_000
const FIRST_WAIT = 2_000
const LONGEST_WAIT = 60_000
/** How long something a person waits for may look at the database. */
const PATIENCE = 15_000
/** What another tab does is over by then, or that tab is frozen. Whatever it did can be done again. */
const TURN = 20_000
const LOCK = 'pickle-private'
const PHONE = 'phone'
const HEARD = 'heard privately'
/** Written down no more often than this. */
const HEARD_AGAIN = 30_000
const PERSONS = '_person'
const PHONES = '_phone'
/** Everyone in the log is in, and whoever joins later as well. It names the room it was said in: taking someone out leads to another, also with a version that knows nothing of this, and there it doesn't count. */
const EVERYONE = '_everyone'
/** Phones that somebody has said no to. */
const NO = '_no'
/** Where a web app wants to be reminded of what is in here. docs/web/PRIVATE_WEB.md says what an Android phone makes of it. */
const WISHES = '_push'

const NOT_SHARED = 'The log isn’t shared yet. That comes first, under Settings, Sharing.'
const NOT_ALLOWED = 'This can’t be done from this phone. Look under Sharing for who can.'
const TOO_LATE = 'That can’t be answered any more. Look again.'

const byAt = (a, b) => a.start - b.start || (a.id < b.id ? -1 : 1)
const lower = (name) => name.trim().toLowerCase()
const personRow = (id) => [`${PERSONS}-${id}`, documentRow(`${PERSONS}-${id}`, PERSONS, { id }, Date.now())]
const phoneRow = ({ id, person, key }) => [`${PHONES}-${id}`, documentRow(`${PHONES}-${id}`, PHONES, { phone: id, person, key }, Date.now())]
const noRow = (phone) => [`${NO}-${phone}`, documentRow(`${NO}-${phone}`, NO, { phone }, Date.now())]
/** @returns {PrivateDocument} */
const shown = (entry) => entry && { id: entry.id.slice(PRIVATE_DOC.length), type: typeOf(entry), json: bodyOf(entry) ?? {}, at: entry.start, updatedAt: entry.updatedAt, addedBy: entry.addedBy }

/**
 * @typedef {{ id: string, type: string, json: object, at: number, updatedAt: number, addedBy: string|null }} PrivateDocument  One thing that is kept in here. json: an
 *   object, up to whoever writes it. at: the moment it is about. updatedAt: its version; the newest counts, on every phone. addedBy: whoever saved it first.
 * @typedef {{ id: string, name: string, changed: boolean, code: string, since: number }} NewPhone  A phone of someone who is in, that isn't yet: a new one, or one whose key
 *   has changed. Nobody is let in without being asked about.
 * @typedef {{ name: string, ids: Set<string>, isMe: boolean, isIn: boolean, phones: number }} PrivatePerson  Someone in the log, by name: whoever changed phones has several
 *   ids. phones: how many of theirs can be let in. 0: not until they update.
 */

/** Each change here resolves once it is safely on this phone, with or without a connection, and throws NotSaved as js/log.js does. Its [log] says 'change' for this as well. */
export class Privately {
  #host
  #busy = Promise.resolve()
  #documents = null
  #family = { row: null, family: null }
  /** Codes of keys, as working one out takes a moment. */
  #codes = new Map()
  #status = { state: 'off', message: null }
  /** What [#settle] goes by, as it was the last time. */
  #print = ''
  #wake = null
  #run = null
  /** Up to when this phone surely has what the others had sent. */
  #heard = 0
  /** Goes up with every change to anything in here, so that whoever works something out knows when to do it again. */
  version = 0

  /** [host]: { log, options, kept() -> a Map of what is kept beside the log, family() of the shared log, write(work), session(family, isPrivate), tell(), unread(family), inWords(error, missing) }. */
  constructor(host) {
    this.#host = host
  }

  // How things stand.

  /** Where the private room is, or null if this phone isn't in one: { database, room, key }. */
  get #room() {
    const row = this.#host.family() ? (this.#host.kept().get(ledger.SHARE_PRIVATE) ?? null) : null
    if (row !== this.#family.row) {
      const family = row && { database: row.value.database, room: row.value.room, key: fromBase64(row.value.key) }
      this.#family = { row, family: sameFamily(family, this.#family.family) ? this.#family.family : family }
    }
    return this.#family.family
  }
  /** What it is called where others can read it. */
  get #space() {
    return this.#room && this.#family.row.value.space
  }
  get #phone() {
    return this.#host.kept().get(PHONE)?.value ?? null
  }
  get #handed() {
    const lines = this.#host.kept().get(ledger.HANDED)?.value ?? []
    return { devices: lines.filter((it) => it.item.device).map((it) => ({ ...it, device: it.item.device })), grants: lines.map((it) => it.item.grant).filter(Boolean) }
  }

  get isIn() {
    return Boolean(this.#room)
  }

  /**
   * 'ALONE': nobody else has it, as the log isn't shared or nobody has been chosen. What is saved is on this phone only, and comes along once someone is.
   * 'IN': what is saved reaches the others who are. 'OUT': others have a private space and this phone isn't in it, or not any more: show nothing of it.
   */
  get within() {
    return this.isIn ? 'IN' : this.#host.family() && this.#handed.grants.length ? 'OUT' : 'ALONE'
  }

  get waitingToBeSent() {
    let count = 0
    for (const id of this.#host.kept().keys()) if (ledger.isWaiting(id)) count++
    return this.isIn ? count : 0
  }

  /** @returns {PrivatePerson[]} Everyone in the shared log who can be chosen, this phone's person first. Empty while the log isn't shared. */
  get people() {
    if (!this.#host.family()) return []
    const now = this.#now()
    const { devices } = this.#handed
    const same = Map.groupBy(now.people.filter((it) => it.name.trim()), (it) => lower(it.name))
    return [...same.values()].map((all) => {
      const ids = new Set(all.map((it) => it.id))
      const isMe = ids.has(now.me)
      return {
        name: all.reduce((a, b) => (b.updatedAt > a.updatedAt ? b : a)).name.trim(), ids, isMe, isIn: all.some((it) => now.inside.has(it.id)),
        phones: devices.filter((it) => ids.has(it.device.person)).length + (isMe && !devices.some((it) => it.device.id === this.#phone?.id) ? 1 : 0),
      }
    }).sort((a, b) => b.isMe - a.isMe || (lower(a.name) < lower(b.name) ? -1 : 1))
  }

  /**
   * { within, isOpen: whether to show what is in here at all and let someone add to it, names: of those who are in, this phone's person first, everyone: all in the log are, and so is whoever joins
   * later, mayChoose: whether this
   * phone may say who is in, waiting: NewPhone[] to be asked about on this phone, pumping: it is kept in here too, code: this phone's own, for comparing, blank while
   * the log isn't shared, problem: what is the matter, in plain words, or null }
   */
  get state() {
    const now = this.#now()
    const { within } = this
    const shared = Boolean(this.#host.family())
    const last = this.#handed.grants.reduce((a, b) => (!a || b.updatedAt > a.updatedAt ? b : a), null)
    return {
      within, isOpen: within !== 'OUT', names: within === 'IN' ? this.people.filter((it) => it.isIn).map((it) => it.name) : [], everyone: within === 'IN' && now.everyone, mayChoose: shared && now.mayChoose, waiting: this.#waiting(now),
      pumping: within === 'IN' ? now.pumping : within === 'OUT' && Boolean(last?.pumping), code: shared ? (this.#codes.get(this.#phone?.pair.public) ?? '') : '',
      problem: this.isIn ? this.#status.message : null,
    }
  }

  #waiting(now) {
    if (!now.isIn) return []
    const no = this.#phone?.no ?? {}
    return this.#handed.devices
      .filter(({ device }) => device.id !== this.#phone?.id && !now.isMember(device) && now.mayLetIn(device.person) && no[device.id] !== device.key && this.#codes.has(device.key))
      .map(({ device, since }) => ({
        id: device.id, name: now.people.find((it) => it.id === device.person)?.name ?? '', changed: now.members.some((it) => it.phone === device.id), code: this.#codes.get(device.key), since,
      }))
      .sort((a, b) => a.since - b.since)
  }

  #now() {
    const { log } = this.#host
    const { isIn } = this
    const people = [...log.people.values()]
    const inside = new Set(isIn ? this.#rows(PERSONS).map((it) => bodyOf(it)?.id).filter(Boolean) : [])
    const members = isIn ? this.#rows(PHONES).map(bodyOf).filter((it) => it?.phone && it.person && it.key) : []
    const me = log.me.id ?? ''
    const admin = log.admin.person
    const limited = helpers(log.roles, admin)
    const chosen = (person) => [...inside].some((it) => samePerson(it, person, people))
    const how = { me, admin, limited, inside, people }
    const said = isIn ? bodyOf(this.#rows(EVERYONE)[0]) : null
    return {
      everyone: said?.on === true && said.space === this.#space, turnedDown: new Set(isIn ? this.#rows(NO).map((it) => bodyOf(it)?.phone).filter(Boolean) : []),
      named: people.filter((it) => it.name.trim()).map((it) => it.id),
      isIn, people, inside, members, me, admin, limited, chosen, mayChoose: mayChoosePrivate(how), mayLetIn: (person) => chosen(person) && mayLetIn({ ...how, person }),
      pumping: bodyOf(this.#rows(ledger.PUMPING)[0])?.only === true, isMember: (device) => members.some((it) => it.phone === device.id && it.key === device.key),
    }
  }

  /** The entries that are documents of [type], oldest first. */
  #rows(type) {
    if (!this.#documents) {
      const all = ledger.apart(this.#host.kept().values(), 'entries').map((row) => row.entry).filter((it) => isDocument(it.id)).sort(byAt)
      this.#documents = Map.groupBy(all, typeOf)
    }
    return this.#documents.get(type) ?? []
  }

  /** js/log.js says so whenever anything it knows has changed. */
  changed() {
    this.#documents = null
    this.version++
    const keys = [this.#phone?.pair.public, ...this.#handed.devices.map((it) => it.device.key)].filter((key) => key && !this.#codes.has(key))
    if (keys.length) {
      Promise.all(keys.map(async (key) => this.#codes.set(key, await codeOf(key)))).then(() => this.#host.tell(), () => {})
    }
    const { log } = this.#host
    const lines = this.#host.kept().get(ledger.HANDED)?.value ?? []
    const print = JSON.stringify([
      this.#host.family()?.room, this.#host.kept().get('share')?.value.alsoMove, this.#room?.room, log.me.id, log.admin.person, log.roles, [...log.people.values()].map((it) => [it.id, it.name]),
      lines.map(({ item }) => [idOf(item), versionOf(item)]), [PERSONS, PHONES, EVERYONE, ledger.PUMPING].map((type) => this.#rows(type).map((it) => [it.id, it.updatedAt])),
    ])
    if (print === this.#print) return
    this.#print = print
    this.#wake?.()
  }

  // Choosing. Each resolves to null if done, else to what's wrong, and then nothing has changed.

  /**
   * From now on exactly these people are in, by any of their ids, and always this phone's person. The first time that makes the private space. If someone is
   * left out who was in, it moves to a new place with a new key; what they have seen can't be taken back.
   */
  choose(people) {
    const ids = [...people]
    return this.#choose(false, (now) => now.people.map((it) => it.id).filter((one) => ids.some((it) => samePerson(it, one, now.people))))
  }

  /** From now on everyone in the log is in, and whoever joins later is let in with their first phone, until [choose] says otherwise. */
  chooseEveryone() {
    return this.#choose(true, (now) => now.named)
  }

  #choose(everyone, who) {
    return this.#work(async () => {
      const family = this.#host.family()
      if (!family) return NOT_SHARED
      await this.introduce()
      // Whoever has just updated their phone should count. Without a connection it goes by what is known.
      await this.#sync(false)
      const now = this.#now()
      if (!now.mayChoose) return NOT_ALLOWED
      const wanted = new Set([now.me, ...now.people.map((it) => it.id).filter((one) => samePerson(one, now.me, now.people)), ...who(now)])
      const fresh = [...wanted].filter((it) => !now.chosen(it))
      const devices = new Map([...this.#handed.devices.map((it) => it.device).filter((it) => fresh.includes(it.person)), this.#thisDevice(now)].map((it) => [it.id, it]))
      const rows = [...fresh.map(personRow), ...[...devices.values()].map(phoneRow)]
      if (!now.isIn) {
        await this.#goTo(newFamily(family.database), async (t) => {
          // Whatever was said about another private space, long ago, doesn't count for this one.
          await ledger.forgetHousekeeping(t)
          await ledger.putDocuments(t, rows)
        })
      } else {
        // Another phone may be letting in someone who has just joined, so those who aren't in yet are left out as well.
        const out = everyone ? [] : [...new Set([...now.inside, ...(now.everyone ? now.named : [])])].filter((it) => !wanted.has(it))
        if (out.length) await this.#moveWithout(now, out)
        await this.#host.write((t) => ledger.putDocuments(t, rows))
      }
      if (everyone || now.everyone) await this.#sayEveryone(everyone)
      await this.#handOut()
      return null
    })
  }

  #sayEveryone(on) {
    const body = on ? { on, space: this.#space } : { on }
    return this.#host.write((t) => ledger.putDocuments(t, [[EVERYONE, documentRow(EVERYONE, EVERYONE, body, Date.now())]]))
  }

  /** The answer about one of [state].waiting. No isn't asked again, until its key changes once more. @param {NewPhone} phone @param {boolean} yes */
  answer(phone, yes) {
    return this.#work(async () => {
      const now = this.#now()
      const device = this.#handed.devices.find((it) => it.device.id === phone.id)?.device
      // The key may have been changed for another while the question was being read.
      if (!device || (await codeOf(device.key)) !== phone.code || !now.mayLetIn(device.person)) return TOO_LATE
      if (!yes) {
        await this.#note((it) => ({ no: { ...it.no, [device.id]: device.key } }))
        // So that no other phone lets it in as somebody new.
        await this.#host.write((t) => ledger.putDocuments(t, [noRow(device.id)]))
        return null
      }
      await this.#host.write((t) => ledger.putDocuments(t, [personRow(device.person), phoneRow(device)]))
      await this.#give({ phone: device.id, person: device.person, key: device.key })
      await this.#handOut()
      return null
    })
  }

  /** Whether pumping is only for those who are in: then all of it and the plan go from the shared log for everybody, older versions included. */
  keepPumping(only) {
    return this.#work(async () => {
      const now = this.#now()
      if (!now.isIn) return 'First choose who sees the private space.'
      if (!now.mayChoose) return NOT_ALLOWED
      await this.#host.write(async (t) => {
        await ledger.putDocuments(t, [[ledger.PUMPING, documentRow(ledger.PUMPING, ledger.PUMPING, { only: Boolean(only) }, Date.now())]])
        await ledger.sortPumping(t)
      })
      await this.#handOut()
      return null
    })
  }

  async #work(work) {
    try {
      return await this.#alone(work)
    } catch (e) {
      return this.#host.inWords(e, 'There is no database any more where the log was shared.')
    }
  }

  /** One thing at a time, in all tabs. */
  #alone(work) {
    const { options } = this.#host
    const locks = 'locks' in options ? options.locks : globalThis.navigator?.locks
    const turn = async () => {
      if (!locks) return work()
      let begun = false
      const locked = () => ((begun = true), work())
      try {
        return await locks.request(LOCK, { signal: AbortSignal.timeout(TURN) }, locked)
      } catch (e) {
        if (begun || (e?.name !== 'TimeoutError' && e?.name !== 'AbortError')) throw e
        return locks.request(LOCK, { steal: true }, work)
      }
    }
    const done = this.#busy.then(turn)
    this.#busy = done.catch(() => {})
    return done
  }

  // This phone, as the others know it: { id, pair, no, given, began, latest, letInBy, leaving }. Its name and keys are made once and stay, also when sharing stops.
  // no: keys that were turned down, by phone. given: the space each phone was last handed, and told: the one it was last told that it is over. began: when each space began, and latest the last of those. letInBy: the phone and
  // the key that led this one into each space.

  /** Has this phone's keys made, and says in the shared log what they are. */
  async introduce() {
    if (!this.#phone) await this.#makePhone()
    const due = ledger.dueDevice(this.#host.kept().get(ledger.HANDED)?.value, this.#host.log.me.id, this.#phone)
    if (due) await this.#host.write(async (t) => void ((await t.get('kept', 'share')) && (await ledger.sayHanded(t, due))))
  }

  async #makePhone() {
    const save = async (pair) => {
      await this.#host.write(async (t) => {
        // Another tab may have been quicker.
        if (!(await t.get('kept', PHONE))) await ledger.keep(t, PHONE, { id: crypto.randomUUID(), pair })
      })
    }
    const pair = await newPair()
    try {
      await save(pair)
    } catch (e) {
      // A browser that can't keep a key it won't show.
      if (e?.name !== 'DataCloneError' && e?.cause?.name !== 'DataCloneError') throw e
      await save(await newPair(true))
    }
  }

  #note(change) {
    return this.#host.write((t) => note(t, change))
  }

  #thisDevice(now) {
    return { id: this.#phone.id, person: now.me, key: this.#phone.pair.public }
  }

  // Going from one room to another.

  /** To a room of our own making. [begin] runs together with the change, all or nothing. */
  async #goTo(next, begin, from = null) {
    const shared = this.#host.family()
    const space = await spaceOf(next.room)
    await (await this.#host.session(next, true)).prepare()
    // What was added while that was being made comes along as well.
    if (from) await (await this.#host.session(from, true)).fetch()
    await this.#host.write(async (t) => {
      await this.#stillIn(t, shared, from)
      await begin(t)
      await ledger.queueAllPrivate(t)
      await ledger.keep(t, ledger.SHARE_PRIVATE, { ...this.#host.unread(next), space })
      await note(t, (it) => withBeginning(it, space, Math.max(Date.now(), (it.latest ?? 0) + 1)))
    })
  }

  /** @throws Left if this phone has gone elsewhere since */
  async #stillIn(t, shared, room) {
    if ((await t.get('kept', 'share'))?.value.room !== shared?.room || ((await t.get('kept', ledger.SHARE_PRIVATE))?.value.room ?? null) !== (room?.room ?? null)) throw new Left()
  }

  /** To a new room with a new key, without the people [out]. */
  async #moveWithout(now, out) {
    const from = this.#space
    await this.#note(() => ({ leaving: { from, people: out, phones: now.members.filter((it) => out.includes(it.person)).map(({ phone, person, key }) => ({ phone, person, key })) } }))
    try {
      await this.#moveOn(out)
    } catch (e) {
      if (this.#space === from) await this.#note(() => ({ leaving: undefined }))
      throw e
    }
  }

  async #moveOn(out) {
    const old = this.#room
    // Whatever the others have added so far comes along, and they get what was waiting here.
    await (await this.#host.session(old, true)).sync()
    await this.#goTo(newFamily(old.database), async (t) => {
      const all = ledger.apart(await t.all('kept'), 'entries').map((row) => row.entry)
      const gone = all.filter((it) => (typeOf(it) === PERSONS && isDocument(it.id) && out.includes(bodyOf(it)?.id)) || ([PHONES, WISHES].includes(typeOf(it)) && isDocument(it.id) && out.includes(bodyOf(it)?.person)))
      await ledger.putDocuments(t, gone.map((it) => [it.id.slice(PRIVATE_DOC.length), null]))
    }, old)
  }

  // Bringing everything into line.

  /** False if something couldn't be done yet. */
  async #settle() {
    if (!this.#host.family()) return true
    let done = false
    try {
      if ((await this.#follow()) && (await this.#finishMoving())) {
        done = await this.#welcome()
        await this.#tend()
      }
    } catch {
      // No connection, or this phone has gone elsewhere meanwhile. It is tried again.
      done = false
    }
    if (this.#isOutOfPlace()) await this.#host.write((t) => ledger.sortPumping(t))
    return done
  }

  /** Lets in whoever has joined the log since, while everyone in it is in. False if it couldn't be made sure that this still holds. */
  async #welcome() {
    if (!this.#newcomers().length) return true
    // Someone may have been switched off this minute, by another phone. The first look says where the others are, the second who is in there.
    if (!(await this.#sync(false)) || !(await this.#follow()) || !(await this.#sync(true))) return false
    const rows = this.#newcomers()
    if (rows.length) await this.#host.write((t) => ledger.putDocuments(t, rows))
    return true
  }

  #newcomers() {
    const now = this.#now()
    if (!now.everyone || !now.mayChoose) return []
    const { devices } = this.#handed
    const inside = new Set(now.members.map((it) => it.phone))
    const phones = new Map([...devices.map(({ device }) => [device.id, device.person]), ...now.members.map((it) => [it.phone, it.person])])
    const fresh = devices.filter(({ device, first }) => isNewcomer({ phone: device.id, person: device.person, phones, inside, turnedDown: now.turnedDown, changed: device.key !== first, people: now.people }))
    return [...now.named.filter((it) => !now.chosen(it)).map(personRow), ...fresh.map(({ device }) => phoneRow(device))]
  }

  /** Before anything is written only to find that there was nothing to do. */
  #isOutOfPlace() {
    const said = bodyOf(this.#rows(ledger.PUMPING)[0])?.only
    if (!this.isIn || typeof said !== 'boolean') return false
    return this.#host.log.misplaced(said)
  }

  /** Goes where this phone has been handed the way to. */
  async #follow() {
    const shared = this.#host.family()
    const phone = this.#phone
    const { grants, devices } = this.#handed
    const grant = phone && grants.find((it) => it.phone === phone.id)
    if (!grant) return true
    const now = this.#now()
    const current = this.#space ?? null
    const from = `${grant.by} ${grant.byKey}`
    // Whoever let this phone in is in as well, also while nothing says so here yet, or never will: they may have gone on before they had sent it.
    const inside = now.members.some((it) => it.phone === grant.by && it.key === grant.byKey) || (current !== null && phone.letInBy?.[current] === from)
    // From a phone nobody in here has vouched for, only with the key it had when this one first heard of it.
    const sender = inside ? grant.byKey : devices.find((it) => it.device.id === grant.by && it.device.person === grant.byPerson)?.first
    const way = sender && (await openGrant(grant, shared.room, phone.pair, sender))
    if (!way) return true
    // Someone who can only change what they add lets nobody in, but for the admin's new phone, if nobody else is left.
    const fromHelper = now.limited.has(grant.byPerson) && !(now.admin && samePerson(now.me, now.admin, now.people))
    const does = wayIn({ current, at: phone.began?.[current] ?? 0, next: grant.space, nextAt: way.at, out: Boolean(way.out), fromInside: inside, fromHelper })
    if (does === 'IGNORE') return true
    if (does === 'LEAVE') {
      await this.#host.write(async (t) => void t.delete('kept', ledger.SHARE_PRIVATE))
      return true
    }
    if ((await spaceOf(way.room)) !== grant.space) return true
    const next = { database: shared.database, room: way.room, key: way.key }
    const old = this.#room
    if (await whyNotJoin(await this.#host.session(next, true))) return false
    // What the one before has that isn't here yet comes along, if it can be reached.
    if (old) await this.#sync(true)
    await this.#host.write(async (t) => {
      await this.#stillIn(t, shared, old)
      // Who is in there stands there. What this phone knew of another private space mustn't let anybody in.
      await ledger.forgetHousekeeping(t, current !== null)
      await ledger.queueAllPrivate(t)
      await ledger.keep(t, ledger.SHARE_PRIVATE, { ...this.#host.unread(next), space: grant.space })
      await note(t, (it) => ({ ...withBeginning(it, grant.space, way.at), letInBy: { ...it.letInBy, [grant.space]: from } }))
    })
    await this.#sync(true)
    return true
  }

  /** What was cut off, or follows from the shared log having moved. */
  async #finishMoving() {
    const { leaving } = this.#phone ?? {}
    const alsoMove = this.#host.kept().get('share')?.value.alsoMove
    if (!this.isIn) {
      if (leaving) await this.#note(() => ({ leaving: undefined }))
    } else {
      if (leaving && leaving.from === this.#space) await this.#moveOn(leaving.people)
      const now = this.#now()
      if (alsoMove && now.mayChoose) {
        await this.#moveOn([])
        if (now.everyone) await this.#sayEveryone(true)
      }
    }
    if (alsoMove) {
      await this.#host.write(async (t) => {
        const { alsoMove: done, ...share } = (await t.get('kept', 'share'))?.value ?? {}
        if (done) await ledger.keep(t, 'share', share)
      })
    }
    return true
  }

  /** Hands every phone that is in the way there, if it hasn't got it yet, and those that were taken out the word that they are. */
  async #tend() {
    let now = this.#now()
    if (!now.isIn || !this.#phone) return
    // The one that is in for certain, also after another phone has cleared up in the same moment.
    if (now.mayChoose && !now.isMember(this.#thisDevice(now))) {
      await this.#host.write((t) => ledger.putDocuments(t, [personRow(now.me), phoneRow(this.#thisDevice(now))]))
      now = this.#now()
    }
    const { leaving } = this.#phone
    if (leaving && leaving.from !== this.#space) {
      for (const member of leaving.phones) if (!now.members.some((it) => it.phone === member.phone)) await this.#give(member, leaving.from)
      await this.#note(() => ({ leaving: undefined }))
    }
    await this.#tellLeftBehind()
    if (now.mayChoose) for (const member of now.members) if (member.phone !== this.#phone.id && this.#needs(member, now)) await this.#give(member)
  }

  /**
   * Who was let into a room that is over, just as the others went on without them: they are where nobody is any more, and would never know. Whoever let them in says so once.
   * If that phone isn't in here itself, or hasn't come along yet, one that may choose does. Those who are still there never say anything against it, so this ends.
   */
  async #tellLeftBehind() {
    const left = () => {
      const now = this.#now()
      const { id, given, told } = this.#phone
      return this.#handed.grants.filter((it) => this.#isOver(it.space) && !now.members.some((one) => one.phone === it.phone) &&
        (it.by === id ? given?.[it.phone] === it.space : now.mayChoose && (told?.[it.phone] !== it.space || !now.members.some((one) => one.phone === it.by && one.key === it.byKey))))
    }
    if (!left().length || !(await this.#sync(true))) return
    for (const it of left()) {
      await this.#give({ phone: it.phone, person: it.person, key: it.to }, it.space)
      await this.#note(({ told }) => ({ told: { ...told, [it.phone]: it.space } }))
    }
  }

  /** Whether this phone was in the room called that, and has gone on from there. */
  #isOver(space) {
    return space !== this.#space && this.#phone.began?.[space] !== undefined
  }

  #needs(member, now) {
    const { devices, grants } = this.#handed
    // Not in the shared log, or not any more, since that has moved: it gets nothing until it is there.
    if (!devices.some((it) => it.device.id === member.phone && it.device.key === member.key)) return false
    const last = grants.find((it) => it.phone === member.phone)
    if (!last) return true
    if (last.space === this.#space && last.to === member.key && last.pumping === now.pumping) return false
    // Somebody who was left behind has handed them the way to where this one comes from.
    if (this.#isOver(last.space)) return true
    // Someone outside may have begun a private space of their own. Once is enough then, or both would go on for ever.
    return last.by === this.#phone.id || now.members.some((it) => it.phone === last.by && it.key === last.byKey) || this.#phone.given?.[member.phone] !== this.#space
  }

  /** [outOf]: only says that this phone isn't in any more. */
  async #give(member, outOf = null) {
    const shared = this.#host.family()
    const mine = this.#room
    if (!shared || !mine) return
    const space = this.#space
    const now = this.#now()
    const at = this.#phone.began?.[space] ?? Date.now()
    const way = outOf ? { out: true, at } : { room: mine.room, key: mine.key, at }
    for (let tries = 0; tries < 3; tries++) {
      const last = this.#handed.grants.find((it) => it.phone === member.phone)
      const grant = await seal({
        way, space: outOf ?? space, pumping: now.pumping, to: { id: member.phone, person: member.person, key: member.key }, from: { id: this.#phone.id, person: now.me, pair: this.#phone.pair },
        room: shared.room, updatedAt: Math.max(Date.now(), (last?.updatedAt ?? 0) + 1),
      })
      if (!grant) return // Not a proper key. Nobody could open that.
      const said = await this.#host.write(async (t) => {
        await this.#stillIn(t, shared, mine)
        if (!(await ledger.sayHanded(t, { grant }))) return false
        await note(t, (it) => ({ given: { ...it.given, [member.phone]: outOf ? undefined : space } }))
        return true
      })
      if (said) return
    }
  }

  async #handOut() {
    await this.#tend()
    // Only then may what has moved go from the shared log. What doesn't get through now goes by itself later.
    if (await this.#sync(true)) await this.#sync(false)
  }

  /** Fetches and sends everything, of the private room or the shared one. False if that didn't work. */
  async #sync(isPrivate, signal = AbortSignal.timeout(PATIENCE)) {
    const family = isPrivate ? this.#room : this.#host.family()
    if (!family) return true
    try {
      await (await this.#host.session(family, isPrivate)).sync(signal)
      if (isPrivate) this.#hears(family)
      return true
    } catch {
      return false
    }
  }

  // Whether something was logged on another phone, a medicine say, can only be known up to some moment. It is kept, as the app may be opened without a connection.
  #hears({ room }) {
    this.#heard = Date.now()
    const kept = this.#host.kept().get(HEARD)?.value
    if (kept?.room === room && this.#heard - kept.at < HEARD_AGAIN) return
    this.#host.write(async (t) => void ((await t.get('kept', ledger.SHARE_PRIVATE))?.value.room === room && (await ledger.keep(t, HEARD, { room, at: this.#heard })))).catch(() => {})
  }

  /** { others: whether more phones than this one are in here, heard: up to when this one surely has what those had sent by then, or null if never }. [look] makes that now. */
  get hearing() {
    const family = this.#room
    if (!family) return { others: false, heard: null }
    const members = this.#rows(PHONES).map(bodyOf).filter(Boolean)
    const kept = this.#host.kept().get(HEARD)?.value
    const heard = Math.max(this.#run?.family === family ? this.#heard : 0, kept?.room === family.room ? kept.at : 0)
    return { others: !members.length || members.some((it) => it.phone !== this.#phone?.id), heard: heard || null }
  }

  // Being live. js/log.js runs this in the one page that shares.

  /** Goes on until [signal]. Never fails. */
  async live(signal) {
    const { firstWait = FIRST_WAIT } = this.#host.options
    let wait = firstWait
    while (!signal.aborted) {
      const print = this.#print
      let done = false
      try {
        done = await this.#alone(() => (signal.aborted ? true : this.#settle()))
      } catch {
        // Nothing can be saved just now, say. js/log.js tells.
      }
      if (signal.aborted) break
      this.#stayLive(signal)
      await this.#news(print, done ? null : wait, signal)
      wait = done ? firstWait : Math.min(wait * 2, LONGEST_WAIT)
    }
    this.#hangUp()
  }

  #news(print, millis, signal) {
    if (print !== this.#print || signal.aborted) return
    return new Promise((resolve) => {
      const timer = millis === null ? null : setTimeout(resolve, millis)
      timer?.unref?.() // Node only: a test's phone that was killed is no reason to stay.
      this.#wake = resolve
      signal.addEventListener('abort', resolve, { once: true })
      signal.addEventListener('abort', () => clearTimeout(timer), { once: true })
    })
  }

  #hangUp() {
    this.#run?.stop.abort()
    this.#run = null
    this.#status = { state: 'off', message: null }
  }

  #stayLive(signal) {
    const family = this.#room
    if (sameFamily(family, this.#run?.family ?? null)) return
    this.#hangUp()
    if (!family) return
    const stop = new AbortController()
    this.#run = { family, stop }
    const until = AbortSignal.any([signal, stop.signal])
    const tell = (status) => {
      if (until.aborted) return
      this.#status = status
      if (status.state === 'live') this.#hears(family)
      this.#host.tell()
    }
    this.#host.session(family, true).then((session) => stayLive(session, until, tell, this.#host.options.firstWait)).catch(() => {})
  }

  /** For tests: as if the page were closed. */
  close() {
    this.#hangUp()
  }

  /**
   * Fetches what the others have just done, before a question depends on it. Resolves within [timeout] milliseconds whatever the connection does, and never fails.
   * True if it is certain that everything the others have sent so far is here. What someone else's phone hasn't sent yet nobody can know.
   */
  async look(timeout = 4_000) {
    if (this.within === 'ALONE') return true
    const signal = AbortSignal.timeout(timeout)
    const all = async () => {
      if (!(await this.#sync(false, signal))) return false
      // It may have moved to another place meanwhile.
      if (!(await this.#alone(() => this.#settle())) || !this.isIn) return false
      return this.#sync(true, signal)
    }
    return Promise.race([all().catch(() => false), new Promise((resolve) => signal.addEventListener('abort', () => resolve(false), { once: true }))])
  }

  /** What this phone has asked for in the way of reminders about medicines, or null: js/medicinepush.js. Only those who are in can read it, and no backup holds it. */
  get wish() {
    const found = this.isIn && this.#phone && this.#rows(WISHES).find((it) => it.id === `${PRIVATE_DOC}${WISHES}-${this.#phone.id}`)
    return found ? { ...bodyOf(found), updatedAt: found.updatedAt } : null
  }
  /** Sends [change] of it. */
  async setWish(change) {
    const name = `${WISHES}-${this.#phone.id}`
    await this.#host.write((t) => ledger.writeDocument(t, name, (old) => documentRow(name, WISHES, { ...(old && bodyOf(old)), ...change, v: 1, about: 'medicines', phone: this.#phone.id, person: this.#host.log.me.id }, Date.now())))
  }

  // Documents. One for each thing that can change by itself: of two changes to the same one the newest wins as a whole. Leave fields you don't know where they are.

  /** All of one [type], oldest first. @returns {PrivateDocument[]} */
  all(type) {
    return this.#rows(type).map(shown)
  }

  /** @returns {PrivateDocument|null} */
  byId(id) {
    return id.startsWith('_') ? null : shown(this.#host.kept().get(`entries ${PRIVATE_DOC}${id}`)?.value.entry) ?? null
  }

  /** How many things there are in here, for whoever makes a backup: with what has moved in from the log. */
  get count() {
    return ledger.apart(this.#host.kept().values(), 'entries').filter((row) => !isHousekeeping(row.id)).length
  }

  /**
   * Saves something new, or in place of what [id] was, as a whole: to change what is there use [change]. [type] is a short word in small letters, [json] an object.
   * Resolves to { document, undo }.
   */
  save(type, json, at, id = crypto.randomUUID()) {
    if (!/^[a-z]{1,20}$/.test(type)) throw new Error('Not a type')
    return this.#change(id, () => ({ type, json, at }))
  }

  /** Changes the newest version of [id], with nothing in between. [change] gets the document and returns its new json, or null to leave it. Null if nothing was written. */
  change(id, change, at = null) {
    return this.#change(id, (old) => {
      const json = old && change(old)
      return json ? { type: old.type, json, at: at ?? old.at } : undefined
    })
  }

  /** Null if it isn't there. */
  delete(id) {
    return this.#change(id, () => null)
  }

  /** False, and nothing is touched, if it has been changed since, here or on another phone. */
  async undo({ id, before, version }) {
    return Boolean(await this.#change(id, () => before, version))
  }

  /** [make]: { type, json, at }, null to delete it, or undefined to leave it. */
  async #change(id, make, version = null) {
    if (!/^[A-Za-z0-9.:-][A-Za-z0-9.:_-]{0,79}$/.test(id)) throw new Error('Not an id')
    const done = await this.#host.write((t) => ledger.writeDocument(t, id, (old) => {
      const next = make(shown(old))
      if (next === undefined) return old
      if (!next) return null
      const row = { ...documentRow(id, next.type, next.json, Math.round(next.at)), addedBy: next.addedBy ?? null }
      if (row.note.length > LONGEST + 21) throw new Error('Too long')
      return row
    }, version))
    return done && { document: shown(done.after), undo: { id, before: shown(done.before), version: done.version } }
  }
}

/** Changes some of what is kept about this phone. */
async function note(t, change) {
  const now = (await t.get('kept', PHONE))?.value
  if (now) await ledger.keep(t, PHONE, { ...now, ...change(now) })
}

/** When the space called that began, by whoever began it. */
const withBeginning = (it, space, at) => ({ began: { ...it.began, [space]: at }, latest: Math.max(at, it.latest ?? 0) })
