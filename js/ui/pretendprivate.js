/** The private space of the made-up log: the same promises as js/privately.js, kept only until the page is closed. */
import { HOUR } from '../domain.js';

const CODES = ['7350 0418 6629', '1183 9004 5276'];

export class PretendPrivate {
  #log;
  #tell;
  #rows = new Map();
  #inside;
  version = 0;
  /** ?private=everyone, in, deciding (elsewhere), new (someone has a new phone), changed (a new key) or out. Otherwise nobody has been chosen. */
  constructor(log, query, tell) {
    this.#log = log;
    this.#tell = () => { this.version++; tell(); };
    const how = query.get('private');
    this.within = how === 'out' ? 'OUT' : how ? 'IN' : 'ALONE';
    this.everyone = how === 'everyone';
    this.#inside = new Set(this.within === 'IN' ? ['mum', 'dad'] : []);
    this.pumping = query.has('kept');
    this.mayChoose = how !== 'deciding' && how !== 'out' && this.#log.me.id !== 'gran';
    this.waiting = how === 'new' || how === 'changed' ? [{ id: 'one', name: 'Dad', changed: how === 'changed', code: CODES[1], since: Date.now() - HOUR }] : [];
    /** What [look] says: ?unsure is as if there were no connection. */
    this.isSure = !query.has('unsure');
  }
  get people() {
    if (!this.#log.sharing.on) return [];
    return [...this.#log.people.values()].map((it) => ({ name: it.name, ids: new Set([it.id]), isMe: it.id === this.#log.me.id, isIn: this.everyone || this.#inside.has(it.id), phones: it.id === 'gran' ? 0 : 1 })).sort((a, b) => b.isMe - a.isMe || (a.name < b.name ? -1 : 1));
  }
  get state() {
    const { within, waiting, pumping, everyone } = this;
    return { within, everyone, isOpen: within !== 'OUT', names: this.people.filter((it) => it.isIn).map((it) => it.name), mayChoose: this.mayChoose && this.#log.sharing.on, waiting, pumping, code: this.#log.sharing.on ? CODES[0] : '', problem: null };
  }
  async chooseEveryone() { this.everyone = true; this.within = 'IN'; this.#tell(); return null; }
  async choose(ids) { this.everyone = false; this.#inside = new Set([this.#log.me.id, ...ids]); this.within = 'IN'; this.#tell(); return null; }
  async answer(phone) { this.waiting = this.waiting.filter((it) => it.id !== phone.id); this.#tell(); return null; }
  async keepPumping(only) { this.pumping = only; this.#tell(); return null; }
  async look() { return this.isSure; }
  get hearing() { return { others: this.within === 'IN', heard: this.isSure ? Date.now() : Date.now() - 1.5 * HOUR }; }

  all(type) { return [...this.#rows.values()].filter((it) => it.type === type).sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1)).map((it) => structuredClone(it)); }
  byId(id) { return structuredClone(this.#rows.get(id) ?? null); }
  get count() { return this.#rows.size; }
  #put(id, next) {
    const before = this.#rows.get(id) ?? null;
    const version = Math.max(Date.now(), (before?.updatedAt ?? 0) + 1);
    if (next) this.#rows.set(id, { ...next, id, updatedAt: version, addedBy: before?.addedBy ?? next.addedBy ?? this.#log.me.id });
    else this.#rows.delete(id);
    this.#tell();
    return { document: this.byId(id), undo: { id, before, version } };
  }
  async save(type, json, at, id = crypto.randomUUID()) { return this.#put(id, { type, json: structuredClone(json), at }); }
  async change(id, change, at = null) {
    const old = this.byId(id);
    const json = old && change(old);
    return json ? this.#put(id, { ...old, json: structuredClone(json), at: at ?? old.at }) : null;
  }
  async delete(id) { return this.#rows.has(id) ? this.#put(id, null) : null; }
  async undo({ id, before, version }) {
    const now = this.#rows.get(id);
    if (now && now.updatedAt !== version) return false;
    this.#put(id, before);
    return true;
  }
}
