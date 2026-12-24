/** T10 belongs after T2, which plain text order gets wrong. */
export const sortTables = <T extends { label: string }>(tables: T[]) =>
  tables.toSorted((a, b) => a.label.localeCompare(b.label, 'en', { numeric: true }));
