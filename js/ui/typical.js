/** "A typical day": example days at each age, one of them beside her own day, and how two people can share a night. The numbers, rules and words are in js/typical.js. */
import { h } from './dom.js';
import { icon } from './pictures.js';
import { choices, pill } from './bits.js';
import { app, openSheet } from './shell.js';
import { away, openGuide } from './guide.js';
import { tracksSleep } from './prefs.js';
import { clock, dateOf, dayOfLife, guideNotes, guideSources, guideWords } from '../domain.js';
import {
  AGES, HANDOVER, LONGEST, MORNING, STEP, WHOLE_DAY, ageOn, bigNumbers, exampleDay, exampleNappies, guideOf, halves, herDay, hourLines, longestSleep, nearestAge, nhsPages, nightAt, onNight, shareNight,
  sharesOf, spread, studies, words,
} from '../typical.js';

const NIGHT = WHOLE_DAY / 2;
const LONGEST_AXIS = 9.4; // Hours: up to 8, and room for the words after the longest.
const TALL = 26; // Points for an hour.
const LEAST = 5; // For a feed, or a bottle couldn't be seen.
const MARK = 17;

/** The page's own rules forbid style="…", but not this. */
const put = (node, style) => { Object.assign(node.style, style); return node; };
const share = (part, whole) => `${Math.round((part / whole) * 1e4) / 100}%`;
const px = (minutes) => (minutes / 60) * TALL;
const swatch = (kind) => h('i', { class: `swatch ${kind}`, 'aria-hidden': 'true' });
const legend = (...of) => h('p', { class: 'legend', 'aria-hidden': 'true' }, of.map(([kind, name]) => h('span', null, swatch(kind), name)));
const KINDS = [['sleep', words.asleep], ['feed', words.feeding], ['awake', words.awake]];
const count = (number, one, many) => `${number} ${number === 1 ? one : many}`;
const hours = (minutes) => [Math.floor(minutes / 60) > 0 && count(Math.floor(minutes / 60), 'hour', 'hours'), minutes % 60 > 0 && count(minutes % 60, 'minute', 'minutes')].filter(Boolean).join(' ') || '0 minutes';
const small = (...text) => h('p', { class: 'muted small' }, ...text);
const heading = (text) => h('h2', { class: 'title accent' }, text);
const card = ([title, ...texts], more = null) => h('div', { class: 'card tight', key: title }, h('h3', null, title), texts.map((it) => small(it)), more);

/** The row that opens it, for the pages that lead here. */
export const typicalRow = () => h('button', { class: 'typical-row', key: 'typical', onclick: () => openTypical() }, h('span', null, h('span', { class: 'strong line' }, words.name), h('span', { class: 'muted small line' }, words.about)), icon('chevron-right', 'muted'));

/** [page] is where to begin: 'ages', 'one' or 'night'. */
export function openTypical(page = 'ages') {
  let age = nearestAge(app.log.baby, dateOf(Date.now()));
  let which = 'LAST_DAY';
  let handover = HANDOVER;
  let swapped = false;

  const show = (name) => { page = name; sheet.draw(); sheet.dialog.querySelector('.body').scrollTop = 0; };
  const sheet = openSheet(words.name, () => {
    const today = dateOf(Date.now());
    const now = ageOn(app.log.baby, today);
    const isFirstWeek = (dayOfLife(app.log.baby, today) ?? 7) < 7;
    return [
      h('div', { class: 'body typical', key: page },
        page === 'ages' ? allAges(now, isFirstWeek, (it) => { age = it; show('one'); })
          : page === 'one' ? oneAge(age, now, today, isFirstWeek, which, (it) => { age = it; sheet.draw(); }, (it) => { which = it; sheet.draw(); })
            : sleep(now, isFirstWeek, handover, swapped, (it) => { handover = it; sheet.draw(); }, () => { swapped = !swapped; sheet.draw(); })),
      h('div', { class: 'foot typical-foot' },
        h('div', { class: 'links' }, h('button', { onclick: () => openGuide(true) }, words.help), h('button', { onclick: openHow }, words.how)),
        h('div', { class: 'pages' }, choices(words.name, Object.entries(words.pages), page, show), h('button', { class: 'round', 'aria-label': 'Close', onclick: () => sheet.close() }, icon('x')))),
    ];
  }, { whole: true });
  return sheet;
}

const top = (title, isFirstWeek) => [h('h1', { class: 'large-title', key: 'title' }, title), isFirstWeek && h('p', { class: 'first-days small', key: 'first' }, words.firstDays)];

// A day as a column

/** [heads] over [columns], with [start], a minute of the day, at the top. The hours are for the eyes: each column is read out as one sentence. */
const calendar = (start, heads, columns) => [
  h('div', { class: 'heads', 'aria-hidden': 'true', key: 'heads' }, h('span'), heads),
  put(h('div', { class: 'calendar', key: 'calendar' },
    h('div', { class: 'hours', 'aria-hidden': 'true' }, hourLines(start).map(([at, name]) => put(h('span', { key: name + at }, name), { top: share(at, WHOLE_DAY) }))),
    h('div', { class: 'columns' }, nightAt(start).map(({ at, length }) => put(h('i', { class: 'dark', 'aria-hidden': 'true' }), { top: share(at, WHOLE_DAY), height: share(length, WHOLE_DAY) })),
      hourLines(start).map(([at]) => put(h('i', { class: 'rule', 'aria-hidden': 'true' }), { top: share(at, WHOLE_DAY) })), columns)),
  { height: `${24 * TALL}px` }),
];

function block({ kind, at, length }, i) {
  const height = Math.max(px(length) - 2, LEAST);
  return put(h('i', { class: kind, key: i }), { top: `${Math.min(px(at), 24 * TALL - height)}px`, height: `${height}px` });
}

function marks(nappies) {
  const tops = spread(nappies.map((it) => px(it.at) - MARK / 2), MARK, 24 * TALL - MARK);
  return nappies.map((it, i) => put(h('b', { class: 'nappy', key: `n${i}` }, it.wet && icon('droplet', 'wet', 'tiny'), it.dirty && icon('dirty', 'dirty', 'tiny')), { top: `${tops[i]}px` }));
}

// The three screens

function allAges(now, isFirstWeek, onPick) {
  const shares = AGES.map(sharesOf);
  const said = (it, i) => `${it.name}${it === now ? ', your baby’s age now' : ''}. In this example day, asleep ${shares[i].asleep} percent, feeding ${shares[i].feeding} percent, awake ${shares[i].awake} percent, with ${it.cycles.length} feeds. The longest sleep is ${hours(longestSleep(it))}. Double tap to open.`;
  const row = (name, cells) => h('div', { role: 'row', key: name }, h('span', { role: 'rowheader' }, name), cells);
  return [
    top(words.agesTitle, isFirstWeek),
    h('p', { class: 'muted', key: 'about' }, words.agesAbout),
    legend(...KINDS),
    h('div', { key: 'ages' }, calendar(MORNING, AGES.map((it) => h('span', { key: it.id }, it.name, it === now && h('small', null, words.now))),
      AGES.map((it, i) => h('button', { class: `column${it === now ? ' now' : ''}`, key: it.id, 'aria-label': said(it, i), onclick: () => onPick(it) }, exampleDay(it).map(block))))),
    h('p', { class: 'muted small', key: 'hint' }, words.hint),
    h('div', { class: 'section', key: 'shares' }, heading(words.shares), h('div', { class: 'shares', role: 'table', 'aria-label': words.shares },
      h('div', { role: 'row' }, h('span', { role: 'columnheader' }, h('span', { class: 'said' }, 'Age')), AGES.map((it) => h('span', { role: 'columnheader' }, it.name))),
      row(words.asleep, shares.map((it) => h('span', { role: 'cell' }, h('b', null, `${it.asleep}%`)))), row(words.feeding, shares.map((it) => h('span', { role: 'cell' }, h('b', null, `${it.feeding}%`)))),
      row(words.breastfeeds, [h('span', { role: 'cell' }, words.early), h('span', { role: 'cell', class: 'rest-of-them', 'aria-colspan': '3' }, words.later)])),
      words.notes.map((it) => small(it))),
  ].flat();
}

const FACTS = [['feeds', 'Feeds', 'baby', 'feed'], ['wet', 'Wet nappies', 'droplet', 'wet'], ['poos', 'Poos', 'dirty', 'dirty']];

function oneAge(age, now, today, isFirstWeek, which, onAge, onWhich) {
  const { baby, entries } = app.log;
  const shares = sharesOf(age);
  const guide = guideOf(age, baby, today);
  const isHersInFirstWeek = isFirstWeek && age === now;
  const numbers = bigNumbers(age, isHersInFirstWeek);
  const sleep = tracksSleep();
  const hers = herDay(entries, which, Date.now(), sleep);
  const name = baby.name?.trim() || words.yourBaby;
  const nappies = exampleNappies(age);
  const ofNappies = (wet, poos) => `${count(wet, 'wet nappy', 'wet nappies')}, ${count(poos, 'poo', 'poos')}`;
  const own = hers.isEmpty ? words.nothing : `${count(hers.feeds, 'feed', 'feeds')}, ${ofNappies(hers.wet, hers.dirty)}${hers.slept === null ? '' : `, slept ${hours(Math.round(hers.slept))}`}.`;
  return [
    top([age.name, age === now && h('small', { class: 'muted' }, ` (${words.now})`)], isFirstWeek),
    h('div', { key: 'chips', class: 'chips' }, choices('Age', AGES.map((it) => [it.id, it.name]), age.id, (id) => onAge(AGES.find((it) => it.id === id)))),
    h('div', { class: 'section', key: 'shares' },
      h('div', { class: 'day-bar', 'aria-hidden': 'true' }, [['sleep', shares.asleep], ['feed', shares.feeding], ['awake', shares.awake]].map(([kind, part]) => put(h('i', { class: kind, key: kind }), { flexGrow: String(part) }))),
      h('div', { class: 'parts' }, KINDS.map(([kind, label], i) => h('p', { key: kind }, h('b', null, `${[shares.asleep, shares.feeding, shares.awake][i]}%`), h('span', null, swatch(kind), label)))),
      small(`${words.shareCaption} ${words.studies[age.id]}`, age.id === 'first' && ` ${words.hardToWake}`), small(words.bottles)),
    h('div', { class: 'card', key: 'facts' }, FACTS.map(([fact, label, picture, tint]) => h('div', { class: 'fact', key: fact }, icon(picture, tint), h('div', null, h('p', { class: 'muted small' }, label),
      numbers[fact] ? h('p', null, h('b', { class: 'number' }, numbers[fact][0]), ' ', numbers[fact][1]) : guide[fact].short.split(/(?<=\.) /).map((line) => h('p', null, line))))),
      isHersInFirstWeek && guideNotes(guide, dayOfLife(baby, today)).map((it) => h('p', { class: 'small', key: it }, it))),
    h('div', { class: 'section', key: 'beside' }, heading(words.beside), choices(words.beside, [['LAST_DAY', words.lastDay], ['YESTERDAY', words.yesterday]], which, onWhich)),
    legend(...KINDS),
    h('div', { key: 'days' }, calendar(hers.start, [h('span', { key: 'example' }, words.example), h('span', { key: 'hers' }, name)], [
      h('div', { class: 'column', role: 'img', key: 'example', 'aria-label': `Example day: ${age.cycles.length} feeds, ${ofNappies(nappies.filter((it) => it.wet).length, nappies.filter((it) => it.dirty).length)}, asleep ${shares.asleep} percent of the time.` },
        exampleDay(age, hers.start).map(block), marks(exampleNappies(age, hers.start))),
      h('div', { class: 'column', role: 'img', key: 'hers', 'aria-label': `${name}, ${(which === 'LAST_DAY' ? words.lastDay : words.yesterday).toLowerCase()}: ${own}` },
        hers.isEmpty ? h('p', { class: 'muted small nothing' }, words.nothing) : [hers.blocks.map(block), marks(hers.nappies)]),
    ])),
    h('div', { class: 'section', key: 'notes' }, small(words.besideNote), !sleep && small(words.noSleep(baby.name?.trim() || 'your baby')),
      age.id === 'first' && small(words.besideFirst), age.id === 'six' && small(words.besideSix),
      h('p', { class: 'muted small' }, words.worried, ' ', h('button', { class: 'inline', onclick: () => openGuide(true) }, words.help))),
  ].flat();
}

function sleep(now, isFirstWeek, handover, swapped, onHandover, onSwap) {
  const people = [...app.log.people.values()].map((it) => it.name?.trim()).filter(Boolean);
  const pair = people.length === 2 ? people : ['Mum', 'Dad'];
  const names = swapped ? [pair[1], pair[0]] : pair;
  const step = (by, label) => h('button', { class: 'step', 'aria-label': `${label}: ${words.handover} ${clock(onNight(handover + by))}`, disabled: !shareNight(handover + by), onclick: () => onHandover(handover + by) }, label);
  return [
    top(words.nightTitle, isFirstWeek),
    h('div', { class: 'section', key: 'longest' }, heading(words.longest), small(words.longestAbout),
      h('div', { class: 'stretches' },
        LONGEST.map(([name, from, to]) => h('div', { key: name, role: 'img', 'aria-label': `${name}: longest stretch about ${halves(from)} hours by sensors, about ${halves(to)} hours by parents’ diaries.` }, h('span', null, name), h('div', { class: 'track' },
          [2, 4, 6, 8].map((it) => put(h('i', { class: 'tick' }), { left: share(it, LONGEST_AXIS) })),
          put(h('i', { class: 'sleep' }), { left: share(from, LONGEST_AXIS), width: share(to - from, LONGEST_AXIS) }),
          put(h('b', null, `${halves(from)}–${halves(to)}h`), { left: share(to, LONGEST_AXIS) })))),
        h('div', { 'aria-hidden': 'true', class: 'axis' }, h('span'), h('div', { class: 'track' }, [0, 2, 4, 6, 8].map((it) => put(h('small', null, `${it}h`), { left: share(it, LONGEST_AXIS) }))))),
      small(words.twoWays), small(words.nhsStretch)),
    (now === AGES[0] || dayOfLife(app.log.baby, dateOf(Date.now())) === null) && card(words.noNeed),
    h('div', { class: 'section', key: 'safer' }, h('p', null, words.safer), away(words.saferLink, nhsPages.SIDS[1])),
    h('div', { class: 'section', key: 'sharing' }, heading(words.sharing), small(words.sharingAbout),
      h('div', { class: 'turns' }, shareNight(handover).map(({ rest: [from, to], feeds }, i) => {
        const [off, on] = [clock(onNight(from)), clock(onNight(to))];
        return h('div', { key: i, role: 'img', 'aria-label': `${names[i]}: off duty from ${off} to ${on}. Up for ${count(feeds.length, 'feed', 'feeds')}, at about ${feeds.map(([at]) => clock(onNight(at))).join(', ').replace(/, ([^,]*)$/, ' and $1')}.` },
          h('p', null, h('b', null, names[i]), h('span', null, words.offDuty, ' ', h('span', { class: 'keep' }, `${off} – ${on}`))),
          h('div', { class: 'track' }, feeds.map(([at, length], n) => put(h('i', { class: 'feed', key: n }), { left: share(at, NIGHT), width: share(length, NIGHT) })),
            put(h('i', { class: 'rest', key: 'rest' }), { left: share(from, NIGHT), width: share(to - from, NIGHT) })));
      }), h('div', { class: 'axis', 'aria-hidden': 'true' }, h('div', { class: 'track' }, [0, 180, 360, 540, 720].map((at) => put(h('small', null, clock(onNight(at)).replace(':00', '')), { left: share(at, NIGHT) }))))),
      legend(['feed', words.feeds], ['rest', words.offDuty]),
      h('p', { class: 'sofa' }, words.sofa),
      h('div', { class: 'handover' }, step(-STEP, words.earlier), h('p', { 'aria-live': 'polite' }, h('span', { class: 'muted small' }, words.handover), ' ', h('b', null, clock(onNight(handover)))), step(STEP, words.after)),
      pill(words.swap, onSwap, { icon: 'arrow-left-right' }), small(words.plan)),
    card(words.breastfeeding),
    card(words.yourselves, away(words.yourselvesLink, nhsPages.TIRED[1])),
  ].flat();
}

function openHow() {
  const page = ([title, url, reviewed]) => away(title, url, `Page last reviewed ${reviewed}`);
  const guides = ['ENOUGH_MILK', 'NAPPIES', 'FORMULA', 'FORMULA_QUESTIONS'].map((it) => guideSources[it]);
  const sheet = openSheet(words.how, () => [
    h('div', { class: 'body' }, h('h1', { class: 'large-title' }, words.how),
      h('div', { class: 'section' }, h('h2', { class: 'title' }, words.measured[0]), words.measured.slice(1).map((it) => h('p', null, it))),
      h('div', { class: 'stack' }, h('h2', { class: 'title' }, words.nhsPages), small(words.checked), Object.values(nhsPages).map(page), guides.map((it) => page([it.title, it.url, it.reviewed]))),
      h('div', { class: 'stack' }, h('h2', { class: 'title' }, words.studiesPart), studies.map(([what, about, url]) => away(what, url, about))),
      h('div', { class: 'stack' }, small(guideWords.licence), away('Open Government Licence v3.0', guideWords.licenceUrl))),
    h('div', { class: 'foot' }, pill('Close', () => sheet.close(), { icon: 'x' })),
  ], { whole: true });
  sheet.dialog.classList.add('legible');
}
