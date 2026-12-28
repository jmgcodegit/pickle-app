// More than two may share a log: how their names are listed, and what marks them. As in People.kt on Android; shared cases: test/people-cases.json.

/** "Mum", "Mum and Grandma", "Mum, Grandma and Grandad", then "Mum, Grandma and 3 others". */
export function listed(names, most = 3) {
  const shown = names.length <= most ? names : [...names.slice(0, most - 1), `${names.length - most + 1} others`]
  return shown.length < 2 ? shown.join('') : `${shown.slice(0, -1).join(', ')} and ${shown.at(-1)}`
}

const plain = (name) => name.trim().toLowerCase()

/** Someone other than [me] already goes by [name]. It may still be the same person, on another phone. [people] are { id, name }. */
export const isTaken = (people, name, me) => Boolean(name.trim()) && [...people].some((it) => it.id !== me && plain(it.name) === plain(name))

const LETTER = /[\p{L}\p{Nd}]/u
const initial = (name) => name.match(LETTER)?.[0].toUpperCase() ?? '?'
function sameStart(a, b) {
  let n = 0
  while (n < a.length && n < b.length && a[n].toLowerCase() === b[n].toLowerCase()) n++
  return n
}

/**
 * What marks each of these names, no two the same: "M", or with someone whose name begins the same also the first letter that differs, "Dd" and
 * "Dv" for Dad and Dave. If that is taken as well, the next letter that isn't, or a number.
 */
export function markLetters(names) {
  const used = new Set()
  return names.map((name, i) => {
    const first = initial(name)
    const trimmed = name.trim()
    const alike = names.filter((other, j) => j !== i && initial(other) === first).map((other) => sameStart(trimmed, other.trim()))
    const usual = first + (alike.length ? trimmed.slice(Math.max(1, ...alike)).match(LETTER)?.[0].toLowerCase() ?? '' : '')
    const more = [...trimmed.slice(1)].filter((it) => LETTER.test(it)).map((it) => first + it.toLowerCase())
    let letters = [usual, ...more].find((it) => !used.has(it))
    for (let n = 2; !letters; n++) if (!used.has(`${first}${n}`)) letters = `${first}${n}`
    used.add(letters)
    return letters
  })
}
