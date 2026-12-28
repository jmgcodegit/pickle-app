/** What this phone may do, for the screens, and how to say so. The rule itself is js/rights.js, which js/log.js asks as well. */
import { app } from './shell.js';
import { marks } from './marks.js';
import { listed } from '../people.js';
import { Rights, helpers, whoMayChange } from '../rights.js';

const rights = () => Rights.of(app.log.roles ?? [], app.log.me?.id ?? null);

/** By any of their ids, as somebody with a new phone has a new one. The tint is each person's own number. */
const isLimited = (mark, byId, limited) => [...byId].some(([id, it]) => it.tint === mark.tint && limited.has(id));

/** Those who can change everything, by name. */
function parents() {
  const { byId, everyone } = marks(app.log);
  const limited = helpers(app.log.roles ?? []);
  return everyone.filter((it) => !isLimited(it, byId, limited)).map((it) => it.name);
}

/** Whether [mark] can only change what they add. */
export const onlyOwn = (mark) => isLimited(mark, marks(app.log).byId, helpers(app.log.roles ?? []));
export const isHelper = () => rights().isHelper;
export const mayManage = () => rights().mayManage;
export const mayChange = (entry) => rights().mayChange(entry);
/** "Added by Mum. Only Mum and Dad can change it." */
export const whyNot = (entry) => whoMayChange(marks(app.log).of(entry)?.name ?? null, parents());
/** "Mum and Dad" */
export const managers = () => listed(parents()) || 'a parent';
