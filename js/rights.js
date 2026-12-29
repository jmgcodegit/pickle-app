// Who may change what in a shared log, as in Rights.kt on Android. This is the one place that says so: js/log.js asks it before
// every change, and the screens ask it for what to show. It keeps a helper from changing things by mistake. It can't stop someone who sets out
// to, since every phone has the same key, nor a version from before there was an admin. Shared cases: test/roles-cases.json and test/admin-cases.json.
import { listed } from './people.js'
import { itemText } from './share/item.js'
import { isRunning } from './share/settle.js'

// A role is { person, can: 'own'|'everything', by, updatedAt }: what [person] can do, as [by] said. 'own': read everything, add anything, change only that.

const DAY = 86_400_000
const order = (a, b) => (a < b ? -1 : a > b ? 1 : 0)

/**
 * The ids of those who can only change their own things. [roles] are the newest for each person; everyone else can change everything. In the
 * order they were said, what a helper said by then doesn't count: nobody makes themselves more, and a helper makes nobody less. The [admin] is
 * never limited.
 */
export function helpers(roles, admin = '') {
  const limited = new Set()
  for (const role of [...roles].sort((a, b) => a.updatedAt - b.updatedAt || order(a.person, b.person))) {
    if (role.person === admin) continue
    const counts = role.by === role.person ? role.can === 'own' : !limited.has(role.by)
    // Someone was a helper before anybody said "everything". If that doesn't count, they still are.
    if (role.can === 'own' ? counts : !counts) limited.add(role.person)
    else if (role.can === 'everything') limited.delete(role.person)
  }
  return limited
}

/**
 * The claim that stands, or null if there never was an admin. A claim is { id, person, by, after, at, updatedAt }: [by] said that [person] is the
 * admin from now on, or nobody if blank, and [after] is the claim it takes over from, blank for the first. Claims are only ever added, so every
 * phone that has them all comes to the same end, in whatever order they arrive. Of several after the same one, the earliest counts.
 */
export function adminOf(claims) {
  const left = new Set(claims)
  let now = null
  while (true) {
    const [next] = [...left].filter((it) => it.after === (now?.id ?? '') && it.by.trim() && (it.by === it.person || it.by === now?.person))
      .sort((a, b) => a.at - b.at || order(a.id, b.id))
    if (!next) return now
    left.delete(next)
    now = next
  }
}

/** So long the admin's phone isn't heard of before someone else may take over. */
const SILENT = 14 * DAY

/** Someone with a new phone has a new id, and is still the same person, by their name. */
export function samePerson(one, other, people) {
  const name = (id) => people.find((it) => it.id === id)?.name.trim().toLowerCase() ?? ''
  return one === other || (Boolean(name(one)) && name(one) === name(other))
}

/**
 * Why [me] may become the admin by themselves: 'NOBODY' is it, 'MYSELF': they are, on another phone, 'SILENT': the admin's phone hasn't been heard of
 * for long; or null. [heard] is when it last was, [people] are { id, name }, and [limited] the [helpers].
 */
export function stepUp({ me, admin, heard, people, limited, now }) {
  if (!me || me === admin) return null
  if (admin && !limited.has(me) && samePerson(me, admin, people)) return 'MYSELF'
  if (!standsIn({ me, admin, people, limited })) return null
  return !admin ? 'NOBODY' : now - heard >= SILENT ? 'SILENT' : null
}

/**
 * Whether [me] can step in for the [admin], and let their new phone in: only a parent, or a helper if there is no parent left. Otherwise nobody
 * could, once an admin who had limited everyone else has lost their phone.
 */
export function standsIn({ me, admin, people, limited }) {
  if (!me || me === admin) return false
  return !limited.has(me) || !people.some((it) => it.name.trim() && it.id !== me && !limited.has(it.id) && it.id !== admin && !samePerson(it.id, admin, people))
}

/** All but what a pause, a switch or a stop changes. */
const untimed = (e) => itemText({ entry: { ...e, end: null, segments: [], updatedAt: 0 } }) + (e.segments[0]?.start ?? '')

/** What the person with this phone may do. [me] is their id, and [admin] that of the admin, blank while nobody is. */
export class Rights {
  constructor(isHelper = false, me = null, admin = '') {
    this.isHelper = isHelper
    this.me = me
    this.admin = admin
  }

  static of(roles, me, admin = '') {
    return new Rights(Boolean(me) && helpers(roles, admin).has(me), me, admin)
  }

  get isAdmin() {
    return Boolean(this.admin) && this.admin === this.me
  }

  /** The baby's name, birth date and birth weight. */
  get mayManage() {
    return !this.isHelper
  }

  /** Who is in the log and what each may change, and the shared AI key. */
  get mayDecide() {
    return this.admin ? this.isAdmin : !this.isHelper
  }

  /** The key costs whoever shares it, so they can always take back their own. This app has no use for it yet. */
  mayStopKey(by) {
    return this.mayDecide || (!this.isHelper && Boolean(this.me) && by === this.me)
  }

  /** Edit, delete, tick, join and separate. */
  mayChange(entry) {
    return !this.isHelper || (Boolean(this.me) && entry.addedBy === this.me)
  }

  /**
   * Whether [before] may become [after]; null is not there. Whoever holds the baby has to be able to stop, pause and switch a running timer,
   * whoever started it, but it keeps its start and everything else.
   */
  mayTurn(before, after) {
    return !before || this.mayChange(before) || Boolean(after && isRunning(before) && untimed(before) === untimed(after))
  }
}

/** "Added by Mum. Only Mum and Dad can change it." [parents] are the names of those who can change everything. */
export function whoMayChange(addedBy, parents) {
  const who = [...(addedBy ? [addedBy] : []), ...parents.filter((it) => it !== addedBy)]
  return `${addedBy ? `Added by ${addedBy}` : 'From before the log was shared'}. Only ${listed(who.length ? who : ['a parent'], 4)} can change it.`
}
