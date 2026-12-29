// The private space: who decides about it, where its things are kept on this phone, and how pumping moves in and out. Pure, and the same as on Android
// (domain/PrivateRules.kt and data/PrivateRows.kt): test/private/cases.json and rules.json hold both to it. js/privately.js ties it together.
import { isPumping } from './pumping.js'
import { samePerson } from './rights.js'

// Unlike rights.js this isn't only against mistakes: whoever isn't in it hasn't got its key, so nobody can let themselves in.

const isIn = (me, inside, people) => [...inside].some((it) => samePerson(it, me, people))

/**
 * Whether [me] may say who is in, and what is kept there. [inside]: the ids of those who are in, a Set, empty unless this phone is one of theirs.
 *
 * The admin, if there is one and they are in, otherwise anyone who is in and can change everything. If nobody like that is in, everyone who is: somebody
 * always can. Whoever isn't in can only begin a private space of their own, which is what the admin may, or without one a parent.
 */
export function mayChoosePrivate({ me, admin, limited, inside, people }) {
  if (!me?.trim()) return false
  if (!isIn(me, inside, people)) return admin ? me === admin : !limited.has(me)
  if (admin && isIn(admin, inside, people)) return me === admin
  return !limited.has(me) || [...inside].every((it) => limited.has(it))
}

/** Whether [me] may let in a new phone of [person], who is in. Whoever may choose, and for the admin's own new phone anyone who is in: otherwise nobody could, once their old one is lost. */
export const mayLetIn = ({ me, person, admin, limited, inside, people }) =>
  isIn(me, inside, people) && (mayChoosePrivate({ me, admin, limited, inside, people }) || Boolean(admin && samePerson(person, admin, people)))

/**
 * Whether the phone [phone] of [person] is let in without a question, while everyone in the log is: only the first one of somebody new. [phones]: whose each phone is that the
 * log or the private space knows of, this one as well, a Map. [inside]: those that are in, and [turnedDown]: those that somebody has said no to, Sets. [changed]: its key isn't
 * the one it was first heard of with.
 *
 * Whoever has another phone, or another id under the same name, isn't new, and is asked about. Without a name nobody can tell yet.
 */
export const isNewcomer = ({ phone, person, phones, inside, turnedDown, changed, people }) =>
  !changed && !inside.has(phone) && !turnedDown.has(phone) && people.some((it) => it.id === person && it.name.trim()) &&
  !people.some((it) => it.id !== person && samePerson(it.id, person, people)) && ![...phones].some(([other, whose]) => other !== phone && whose === person)

/**
 * What a phone does with a way into a private space that it was handed: 'IGNORE', 'JOIN' or 'LEAVE'. [current] and [at]: the one it is in, or null, and
 * when that began. [next] and [nextAt]: the one it was handed, and [out] if that only says that it isn't in any more. [fromInside]: from a phone that is in
 * with this one. [fromHelper]: from someone who can only change what they add.
 *
 * A phone that is in only follows those who are in with it, so that nobody outside can lead it away, and never back to an earlier one.
 */
export function wayIn({ current, at, next, nextAt, out, fromInside, fromHelper }) {
  if (current === null) return out || fromHelper ? 'IGNORE' : 'JOIN'
  if (!fromInside) return 'IGNORE'
  if (out) return nextAt > at ? 'LEAVE' : 'IGNORE'
  return current !== next && (nextAt > at || (nextAt === at && next > current)) ? 'JOIN' : 'IGNORE'
}

// An id says which way something travels, and that alone: what begins with "private-" only ever goes to the private room, and everything else only to the
// shared one. Whichever it comes from, the other kind is passed over.
//   private-log-<id>   an entry of the log, such as a pump, that has moved in. Out in the log it was, or will be, <id>.
//   private-doc-<id>   a document: a note with its type, a space, and its JSON. No screen of the log ever gets one.
export const PRIVATE = 'private-'
export const PRIVATE_LOG = 'private-log-'
export const PRIVATE_DOC = 'private-doc-'
export const isPrivate = (id) => id.startsWith(PRIVATE)
export const isDocument = (id) => id.startsWith(PRIVATE_DOC)
/** Who is in, and the like. It never goes into a backup, or restoring one could let someone in again. */
export const isHousekeeping = (id) => id.startsWith(`${PRIVATE_DOC}_`)
/** What an entry is called out in the log. */
export const outside = (id) => (id.startsWith(PRIVATE_LOG) ? id.slice(PRIVATE_LOG.length) : id)
/** What the same entry is called on the other side, or null for a document. */
export const twinOf = (id) => (id.startsWith(PRIVATE_LOG) ? outside(id) : isPrivate(id) ? null : PRIVATE_LOG + id)

/** Whether it belongs in the private space once pumping does. */
export const isKeptBack = (entry) => entry.kind === 'NOTE' && isPumping(entry)

/**
 * Takes something changed at [from] over to the other side, where it was changed at [there], or deleted at [thereGone], each null if not. { to, fromGone }: the version
 * to write there, null if none, and when it counts as deleted where it was.
 *
 * Every phone that is in does this by itself, and all come to the same end, whoever was offline: where it goes it is two later, and where it was it
 * counts as deleted, three later. So a move always beats what the move before left behind, and any later deletion was meant as one.
 */
export function move(from, there = null, thereGone = null) {
  if (there !== null && there >= from) return { to: null, fromGone: there + 1 }
  if (there === null && thereGone !== null && thereGone > from + 1) return { to: null, fromGone: from + 1 }
  return { to: from + 2, fromGone: from + 3 }
}

/** Whether something deleted at [gone], last changed at [updatedAt], has only moved. A person's deletion goes by the clock. */
export const isMark = (updatedAt, gone) => gone !== undefined && gone !== null && gone - updatedAt >= 1 && gone - updatedAt <= 3

/** When an entry that has moved here counts as deleted, though that was said on the other side by a phone that hadn't heard, or null. */
export const deletedAcross = (updatedAt, otherGone) => (otherGone !== null && otherGone !== undefined && otherGone > updatedAt + 1 ? otherGone - 1 : null)

/** A document as it is kept: an entry like any other. */
export const documentRow = (id, type, body, at) => ({
  id: PRIVATE_DOC + id, kind: 'NOTE', start: at, end: null, segments: [], amountMl: null, milk: null, wet: false, dirty: false, stool: null,
  note: `${type} ${JSON.stringify(body)}`, transcript: null, updatedAt: 0, addedBy: null,
})
export const typeOf = (entry) => (entry.note ?? '').split(' ', 1)[0]
/** What is in one, a new copy each time, or null if it makes no sense. */
export function bodyOf(entry) {
  try {
    const body = JSON.parse(entry.note.slice(entry.note.indexOf(' ') + 1))
    return typeof body === 'object' && body && !Array.isArray(body) ? body : null
  } catch {
    return null
  }
}
