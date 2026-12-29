// More than two may share a log: how their names are listed, and what marks them. As in People.kt on Android; shared cases: test/people-cases.json.

/** "Mum", "Mum and Grandma", "Mum, Grandma and Grandad", then "Mum, Grandma and 3 others". */
export function listed(names, most = 3) {
  const shown = names.length <= most ? names : [...names.slice(0, most - 1), `${names.length - most + 1} others`]
  return shown.length < 2 ? shown.join('') : `${shown.slice(0, -1).join(', ')} and ${shown.at(-1)}`
}

const plain = (name) => name.trim().toLowerCase()

/** Someone other than [me] already goes by [name]. It may still be the same person, on another phone. [people] are { id, name }. */
export const isTaken = (people, name, me) => Boolean(name.trim()) && [...people].some((it) => it.id !== me && plain(it.name) === plain(name))
