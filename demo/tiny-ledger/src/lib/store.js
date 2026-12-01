// An in-memory store. Amounts are whole cents everywhere.
export const store = { members: [], expenses: [], settlements: [], auditLog: [] };

export function resetStore() {
  for (const k of Object.keys(store)) store[k] = [];
}
