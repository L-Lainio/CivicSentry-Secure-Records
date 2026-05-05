import crypto from 'crypto';
import { LedgerService } from '../audit/LedgerService';

export interface VerificationResult {
  resourceId: string;
  resourceType: string;
  checksum: string;
  verified: boolean;
  verifiedAt: string;
}

/**
 * Computes a deterministic SHA-256 checksum for a record payload.
 * Keys are sorted for canonical serialisation so field order never affects the hash.
 * Do NOT include mutable metadata (timestamps, version counters) in the payload.
 */
export function computeChecksum(payload: Record<string, unknown>): string {
  const canonical = JSON.stringify(
    Object.fromEntries(
      Object.entries(payload).sort(([a], [b]) => a.localeCompare(b))
    )
  );
  return crypto.createHash('sha256').update(canonical).digest('hex');
}

/** Verifies a record against its stored checksum and writes the result to the audit ledger. */
export const VerificationService = {
  verify(
    actorId: string,
    resourceType: string,
    resourceId: string,
    payload: Record<string, unknown>,
    expectedChecksum: string
  ): VerificationResult {
    const checksum = computeChecksum(payload);
    const verified = crypto.timingSafeEqual(
      Buffer.from(checksum, 'hex'),
      Buffer.from(expectedChecksum, 'hex')
    );

    LedgerService.append(
      actorId,
      verified ? 'VERIFY_PASS' : 'VERIFY_FAIL',
      resourceType,
      resourceId
    );

    return {
      resourceId,
      resourceType,
      checksum,
      verified,
      verifiedAt: new Date().toISOString(),
    };
  },
};
