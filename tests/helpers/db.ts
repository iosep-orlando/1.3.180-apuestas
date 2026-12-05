import { memoryDb } from "./memory-db";

// Los mismos índices únicos que crea lib/db.ts.
export const UNIQUE = {
  users: [["email"]],
  magic_links: [["tokenHash"]],
  bets: [["order"]],
};

export function freshCollections() {
  const db = memoryDb(UNIQUE);
  return {
    users: db.collection("users"),
    magicLinks: db.collection("magic_links"),
    matches: db.collection("matches"),
    bets: db.collection("bets"),
    outbox: db.collection("outbox"),
  };
}
