/** What this phone may do, for the screens, and how to say so. The rule itself is js/rights.js, which js/log.js asks as well. */
import { app } from './shell.js';
import { marks } from './marks.js';
import { DAY } from '../domain.js';
import { listed } from '../people.js';
import { Rights, helpers, standsIn, stepUp, whoMayChange } from '../rights.js';

const NOBODY = { person: '', heard: 0, claim: '', told: true, knows: new Set() };
const admin = () => app.log.admin ?? NOBODY;
const rights = () => Rights.of(app.log.roles ?? [], app.log.me?.id ?? null, admin().person);
const limited = () => helpers(app.log.roles ?? [], admin().person);

/** All the ids someone has had, as somebody with a new phone has a new one. The tint is each person's own number. */
const idsOf = (mark, byId = marks(app.log).byId) => [...byId].filter(([, it]) => it.tint === mark.tint).map(([id]) => id);

/** Whether [mark] can only change what they add. */
export const onlyOwn = (mark) => { const some = limited(); return idsOf(mark).some((id) => some.has(id)); };
/** Those who can change everything, by name. */
const parents = () => marks(app.log).everyone.filter((it) => !onlyOwn(it)).map((it) => it.name);

export const isHelper = () => rights().isHelper;
export const mayManage = () => rights().mayManage;
export const mayDecide = () => rights().mayDecide;
export const mayChange = (entry) => rights().mayChange(entry);
/** "Added by Mum. Only Mum and Dad can change it." */
export const whyNot = (entry) => whoMayChange(marks(app.log).of(entry)?.name ?? null, parents());
/** "Mum and Dad" */
export const managers = () => listed(parents()) || 'a parent';

// The admin

const adminsMark = () => marks(app.log).byId.get(admin().person) ?? null;
export const hasAdmin = () => Boolean(admin().person);
export const amAdmin = () => rights().isAdmin;
export const isAdmin = (mark) => hasAdmin() && adminsMark()?.tint === mark.tint;
export const adminName = () => adminsMark()?.name ?? 'someone else';
/** Who decides on people, by name: "Dad", or as [managers] while nobody is the admin. */
export const decider = () => (hasAdmin() ? adminName() : managers());

function standing() {
  const { person, heard } = admin();
  return { me: app.log.me?.id ?? null, admin: person, heard, limited: limited(), now: Date.now(), people: [...marks(app.log).byId].map(([id, { name }]) => ({ id, name })) };
}
/** Why this phone may make itself the admin's: 'NOBODY', 'MYSELF', 'SILENT' or null. */
export const step = () => stepUp(standing());
/** Whether this phone may let the admin's new one in. */
export const mayStandIn = () => hasAdmin() && standsIn(standing());
/** Whole days since the admin's phone was heard of. */
export const silentFor = () => Math.floor((Date.now() - admin().heard) / DAY);

/** Those the admin can pass it to, as [mark, the id of the phone they use]. */
export function heirs() {
  const { byId, everyone } = marks(app.log);
  const latest = (mark) => idsOf(mark, byId).filter((id) => admin().knows.has(id))
    .sort((a, b) => (app.log.people.get(b).updatedAt ?? 0) - (app.log.people.get(a).updatedAt ?? 0))[0];
  return everyone.filter((it) => !it.isMe && !onlyOwn(it)).map((it) => [it, latest(it)]).filter(([, id]) => id);
}

/** Those whose app is too old to know of an admin, as far as this phone can tell. */
export const older = () => marks(app.log).everyone.filter((it) => !it.isMe && !isAdmin(it) && !idsOf(it).some((id) => admin().knows.has(id)));

/** What to say about it, once, to whoever is looking; null if they know, or it isn't known yet who that is. */
export function adminNews() {
  const { person, told } = admin();
  const mark = adminsMark();
  if (told || (person && !mark)) return null;
  if (!person) return 'Nobody is the admin any more';
  return person === app.log.me?.id ? 'You are the admin now' : mark.isMe ? 'You are the admin, on another phone' : `${mark.name} is the admin`;
}
