// The built-in search rule that the Select family, Tree search, and the
// Inspector share, so a query matches the same text in each. Framework-free.

/** The built-in filter regex: case-insensitive, with each run of whitespace in the
 *  query matching any gap (`\s+`). Returns null for an empty query — the signal to
 *  match everything and to skip match-highlighting. */
export function matchQueryRegex(query: string): RegExp | null {
  const q = query.trim()
  if (!q) return null
  const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return new RegExp(q.split(/\s+/).map(escape).join('\\s+'), 'i')
}
