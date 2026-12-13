import { createHash } from "node:crypto";

export const GENESIS_HASH = "0".repeat(64);

type EntryToHash = {
  seq: number;
  eventType: string;
  toolCallId: string | null;
  payload: unknown;
  prevHash: string;
};

// JSON with keys in a fixed order, so the same data always gives the same hash.
// (Postgres jsonb may reorder keys, so we must not depend on key order.)
export function toStableJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(toStableJson).join(",")}]`;

  const object = value as Record<string, unknown>;
  const sortedKeys = Object.keys(object).sort();
  const parts = sortedKeys.map((key) => `${JSON.stringify(key)}:${toStableJson(object[key])}`);
  return `{${parts.join(",")}}`;
}

// entry_hash = SHA256( prev_hash + the entry's own data )
export function computeEntryHash(entry: EntryToHash): string {
  const text = [
    entry.prevHash,
    entry.seq,
    entry.eventType,
    entry.toolCallId ?? "",
    toStableJson(entry.payload),
  ].join("|");
  return createHash("sha256").update(text).digest("hex");
}

type StoredEntry = EntryToHash & { entryHash: string };

export type ChainCheckResult =
  | { valid: true; checkedEntries: number }
  | { valid: false; brokenAtSeq: number; reason: string };

// Walks the whole chain and recomputes every hash. Any edit anywhere is detected.
export function verifyChain(entries: StoredEntry[]): ChainCheckResult {
  let expectedPrevHash = GENESIS_HASH;
  let expectedSeq = 1;

  for (const entry of entries) {
    if (entry.seq !== expectedSeq) {
      return { valid: false, brokenAtSeq: entry.seq, reason: `sequence gap: expected ${expectedSeq}` };
    }
    if (entry.prevHash !== expectedPrevHash) {
      return { valid: false, brokenAtSeq: entry.seq, reason: "prev_hash does not match the previous entry" };
    }
    if (computeEntryHash(entry) !== entry.entryHash) {
      return { valid: false, brokenAtSeq: entry.seq, reason: "entry data was changed (hash mismatch)" };
    }
    expectedPrevHash = entry.entryHash;
    expectedSeq += 1;
  }
  return { valid: true, checkedEntries: entries.length };
}
