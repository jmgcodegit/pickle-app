/** A made-up log, kept only until the page is closed: for a look round before installing, and for trying out the screens. The same promises as js/log.js. */
import { PretendPrivate } from './pretendprivate.js';
import { PretendSpace } from '../space.js';
import { madeUpTasks } from './pretendtasks.js';
import { DAY, HOUR, MINUTE, addDays, dateOf, entry, running } from '../domain.js';

class PretendLog extends EventTarget {
  #rows = new Map();
  #waiting = 0;
  #faces = new PretendSpace(() => this.me.id, () => this.#tell());
  #tasks = new PretendSpace(() => this.me.id, () => this.#tell());
  constructor(query) {
    super();
    const kind = query.get('pretend');
    const day = Number(query.get('day') ?? 4);
    this.people = new Map([['mum', { id: 'mum', name: 'Mum' }], ['dad', { id: 'dad', name: 'Dad' }]]);
    this.me = { id: 'mum', name: 'Mum' };
    this.baby = { name: 'Pickle', born: addDays(dateOf(Date.now()), -day) };
    this.roles = [];
    // Grandma's phone, who can change only what she adds.
    if (query.has('helper')) {
      this.me = { id: 'gran', name: 'Grandma' };
      this.people.set('gran', this.me);
      this.roles = [{ person: 'gran', can: 'own', by: 'mum', updatedAt: 1 }];
    }
    // 'mum', 'dad' or 'gran', whose phone was last heard of ?silent days ago. Dad's app can be ?older.
    this.admin = { person: query.get('admin') ?? '', heard: Date.now() - Number(query.get('silent') ?? 0) * DAY, claim: query.get('admin') ?? '', told: true, knows: new Set(query.has('older') ? ['mum', 'gran'] : ['mum', 'dad', 'gran']) };
    this.state = query.get('state') ?? 'live';
    this.#waiting = Number(query.get('waiting') ?? 0);
    this.trouble = query.get('trouble');
    this.privately = new PretendPrivate(this, query, () => this.#tell());
    if (kind === 'first') Object.assign(this, { people: new Map(), me: { id: null, name: '' }, baby: { name: '', born: null }, state: 'off' });
    else if (kind !== 'empty') for (const it of days(Date.now(), day)) this.#rows.set(it.id, it);
    if (query.has('tasks')) madeUpTasks(this, this.#tasks);
  }
  space(topic) { return topic === 'private' ? this.privately : topic === 'faces' ? this.#faces : this.#tasks; }
  get entries() { return [...this.#rows.values()].sort((a, b) => b.start - a.start || (a.id < b.id ? -1 : 1)); }
  byId(id) { return this.#rows.get(id) ?? null; }
  get running() { return running(this.entries); }
  get sharing() { return { on: this.state !== 'off', state: this.state, message: null, waiting: this.#waiting }; }
  #tell() { this.dispatchEvent(new Event('change')); }
  async save(it) { return this.saveAll([it]); }
  async saveAll(list) {
    if (this.trouble) throw new Error(this.trouble);
    for (const it of list) this.#rows.set(it.id, { ...it, addedBy: it.addedBy ?? this.me.id, updatedAt: Date.now() });
    if (this.state === 'offline') this.#waiting += list.length;
    this.#tell();
  }
  async remove(id) { this.#rows.delete(id); this.#tell(); }
  async setBaby(baby) { Object.assign(this.baby, baby); this.#tell(); }
  async setMyName(name) { this.me = { id: this.me.id ?? 'mum', name }; this.people.set(this.me.id, this.me); this.#tell(); }
  async readInvite(text) { return /PICKLE\d+:.+\./.test(text) ? { ok: true, helper: /PICKLE2:/.test(text) } : { ok: false, message: 'That isn’t an invite from Pickle Tracker. Scan or copy the one the other parent’s app shows.' }; }
  async join(text, name) {
    const read = await this.readInvite(text);
    if (!read.ok) return read;
    this.people.set('dad', { id: 'dad', name: 'Dad' });
    await this.setMyName(name);
    this.baby = { name: 'Pickle', born: addDays(dateOf(Date.now()), -4) };
    this.state = 'live';
    this.#tell();
    return { ok: true };
  }
  /** Nobody can join with it: there is nothing there. */
  async inviteAdmin() { return `PICKLE1:${'MADEUP'.repeat(26)}.`; }
  async makeAdmin(person) { this.admin = { ...this.admin, person, heard: Date.now(), claim: String(Date.now()), told: true }; this.#tell(); return { ok: true }; }
  async toldAdmin() { this.admin = { ...this.admin, told: true }; }
  async invite(helper = false) { return this.me.id === 'gran' ? null : `PICKLE${helper ? 2 : 1}:${'MADEUP'.repeat(26)}.`; }
  async allow(ids, can) { this.roles = [...this.roles.filter((it) => !ids.includes(it.person)), ...ids.map((person) => ({ person, can, by: this.me.id, updatedAt: Date.now() }))]; this.#tell(); }
  async move() { this.away = [...this.people.keys()].filter((id) => id !== this.me.id); this.#tell(); return { ok: true }; }
  async leave() { this.state = 'off'; this.#tell(); }
  async backup() { return { name: 'pickle-made-up.json', text: JSON.stringify({ entries: this.entries }, null, 1) }; }
}

/** The last few days, as they often go. */
function days(now, age) {
  const list = [];
  const by = (i) => (i % 3 ? 'mum' : 'dad');
  const add = (parts, i) => list.push(entry({ addedBy: by(i), updatedAt: parts.start, ...parts }));
  const feed = (ago, sides, i) => {
    let at = now - ago;
    const start = at;
    const segments = sides.map(([side, minutes]) => ({ side, start: at, end: (at += minutes * MINUTE) }));
    add({ kind: 'BREAST', start, end: at, segments }, i);
  };
  const stools = ['YELLOW', 'YELLOW', 'TRANSITIONAL', 'TRANSITIONAL', 'MECONIUM'];
  for (let i = 0, ago = 1.7 * HOUR; ago < Math.min(age, 4) * DAY; i++, ago += (2.35 + ((i * 7) % 5) * 0.22) * HOUR) {
    if (i % 7 === 3) add({ kind: 'BOTTLE', start: now - ago, amountMl: 20 + (i % 3) * 5, milk: 'EXPRESSED' }, 0);
    else feed(ago, i % 2 ? [['LEFT', 10 + (i % 4)], ['RIGHT', 6 + (i % 5)]] : [['RIGHT', 12 + (i % 3)], ['LEFT', 7 + (i % 6)]], i + 1);
    add({ kind: 'SLEEP', start: now - ago + 32 * MINUTE, end: now - ago + (i ? 105 + ((i * 11) % 25) : 78) * MINUTE }, i);
    if (i % 5 !== 4) add({ kind: 'NAPPY', start: now - ago - 9 * MINUTE, wet: i % 4 !== 2, dirty: i % 4 === 2 || i % 4 === 3, stool: i % 4 >= 2 ? stools[Math.min(Math.floor(ago / DAY), 4)] : null }, i + 2);
  }
  add({ kind: 'NOTE', start: now - 5.4 * HOUR, note: 'Midwife happy with the latch' }, 1);
  return list;
}

export const openLog = async (query) => new PretendLog(query);
