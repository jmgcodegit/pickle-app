// Who may change what in a shared log, as in Rights.kt on Android. This is the one place that says so: js/log.js asks it before
// every change, and the screens ask it for what to show. It keeps a helper from changing things by mistake. It can't stop someone who sets out
// to, since every phone has the same key. Shared cases: test/roles-cases.json.
import { listed } from './people.js'
import { itemText } from './share/item.js'
import { isRunning } from './share/settle.js'

// A role is { person, can: 'own'|'everything', by, updatedAt }: what [person] can do, as [by] said. 'own': read everything, add anything, change only that.

/**
 * The ids of those who can only change their own things. [roles] are the newest for each person; everyone else can change everything. In the
 * order they were said, what a helper said by then doesn't count: nobody makes themselves more, and a helper makes nobody less.
 */
export function helpers(roles) {
  const limited = new Set()
  for (const role of [...roles].sort((a, b) => a.updatedAt - b.updatedAt || (a.person < b.person ? -1 : a.person > b.person ? 1 : 0))) {
    const counts = role.by === role.person ? role.can === 'own' : !limited.has(role.by)
    // Someone was a helper before anybody said "everything". If that doesn't count, they still are.
    if (role.can === 'own' ? counts : !counts) limited.add(role.person)
    else if (role.can === 'everything') limited.delete(role.person)
  }
  return limited
}

/** All but what a pause, a switch or a stop changes. */
const untimed = (e) => itemText({ entry: { ...e, end: null, segments: [], updatedAt: 0 } }) + (e.segments[0]?.start ?? '')

/** What the person with this phone may do. [me] is their id. */
export class Rights {
  constructor(isHelper = false, me = null) {
    this.isHelper = isHelper
    this.me = me
  }

  static of(roles, me) {
    return new Rights(Boolean(me) && helpers(roles).has(me), me)
  }

  /** The baby's name and birth date, who can do what, and who is in the log. */
  get mayManage() {
    return !this.isHelper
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
