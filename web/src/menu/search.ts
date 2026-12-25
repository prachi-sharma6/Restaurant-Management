const wordsOf = (text: string) =>
  text
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);

/**
 * How well a name fits what someone typed. Lower is better, and null means not at all.
 * "but ch" and "bc" both find Butter Chicken.
 */
function rank(typed: string, name: string): number | null {
  const query = wordsOf(typed);
  const words = wordsOf(name);
  if (query.length === 0) return null;
  if (query.every((part) => words.some((word) => word.startsWith(part)))) {
    return words[0]!.startsWith(query[0]!) ? 0 : 1;
  }
  const initials = words.map((word) => word[0]).join('');
  if (query.length === 1 && initials.startsWith(query[0]!)) return 2;
  return name.toLowerCase().includes(typed.trim().toLowerCase()) ? 3 : null;
}

export const searchByName = <T extends { name: string }>(typed: string, items: T[]) =>
  items
    .map((item) => ({ item, rank: rank(typed, item.name) }))
    .filter((found): found is { item: T; rank: number } => found.rank !== null)
    .sort((a, b) => a.rank - b.rank)
    .map(({ item }) => item);
