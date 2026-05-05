import crypto from 'crypto';

export interface LedgerEntry {
  sequence: number;
  timestamp: string;    // ISO 8601
  actor: string;        // user ID (sub claim) — never a name or email
  action: string;
  resourceType: string;
  resourceId: string;
  previousHash: string;
  hash: string;
  // IMPORTANT: never store raw PII in ledger entries — reference resource IDs only
}

// In production, replace with a persistent, append-only datastore
const ledger: LedgerEntry[] = [];

function computeHash(entry: Omit<LedgerEntry, 'hash'>): string {
  return crypto
    .createHash('sha256')
    .update(JSON.stringify(entry))
    .digest('hex');
}

/**
 * Immutable, hash-chained audit ledger.
 * Each entry is linked to the previous one via SHA-256,
 * making undetected tampering computationally infeasible.
 */
export const LedgerService = {
  append(
    actor: string,
    action: string,
    resourceType: string,
    resourceId: string
  ): LedgerEntry {
    const previous = ledger[ledger.length - 1];
    const previousHash = previous?.hash ?? '0'.repeat(64);
    const sequence = (previous?.sequence ?? -1) + 1;

    const partial: Omit<LedgerEntry, 'hash'> = {
      sequence,
      timestamp: new Date().toISOString(),
      actor,
      action,
      resourceType,
      resourceId,
      previousHash,
    };

    const entry: LedgerEntry = { ...partial, hash: computeHash(partial) };
    ledger.push(entry);
    return entry;
  },

  /** Walk the chain and verify every hash. Returns false with the index of first broken link. */
  verify(): { valid: boolean; brokenAt?: number } {
    for (let i = 0; i < ledger.length; i++) {
      const { hash, ...partial } = ledger[i];
      if (hash !== computeHash(partial)) return { valid: false, brokenAt: i };
      if (i > 0 && ledger[i].previousHash !== ledger[i - 1].hash) {
        return { valid: false, brokenAt: i };
      }
    }
    return { valid: true };
  },

  getEntries(): ReadonlyArray<LedgerEntry> {
    return Object.freeze([...ledger]);
  },
};
