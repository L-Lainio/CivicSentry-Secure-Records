import crypto from 'crypto';
import { Prisma } from '@prisma/client';
import { prisma } from '../db/prisma';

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

export interface StoredRecord {
  id: string;
  resourceType: string;
  resourceId: string | null;
  payload: unknown;
  checksum: string;
  createdById: string | null;
  createdAt: string;
  updatedAt: string;
}

type AuditLogRow = {
  sequence: number;
  timestamp: Date;
  actorId: string | null;
  action: string;
  resourceType: string;
  resourceId: string;
  previousHash: string;
  hash: string;
};

type RecordRow = {
  id: string;
  resourceType: string;
  resourceId: string | null;
  payload: unknown;
  checksum: string;
  createdById: string | null;
  createdAt: Date;
  updatedAt: Date;
};

function toLedgerEntry(row: AuditLogRow): LedgerEntry {
  return {
    sequence: row.sequence,
    timestamp: row.timestamp.toISOString(),
    actor: row.actorId ?? 'system',
    action: row.action,
    resourceType: row.resourceType,
    resourceId: row.resourceId,
    previousHash: row.previousHash,
    hash: row.hash,
  };
}

function toStoredRecord(row: RecordRow): StoredRecord {
  return {
    id: row.id,
    resourceType: row.resourceType,
    resourceId: row.resourceId,
    payload: row.payload,
    checksum: row.checksum,
    createdById: row.createdById,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function computeHash(entry: Omit<LedgerEntry, 'hash'>): string {
  return crypto
    .createHash('sha256')
    .update(JSON.stringify(entry))
    .digest('hex');
}

async function ensureUserInTx(tx: Prisma.TransactionClient, actorId: string): Promise<void> {
  await tx.user.upsert({
    where: { id: actorId },
    update: {},
    create: { id: actorId },
  });
}

async function appendWithTx(
  tx: Prisma.TransactionClient,
  actor: string,
  action: string,
  resourceType: string,
  resourceId: string,
  recordId: string | null = null
): Promise<LedgerEntry> {
  await ensureUserInTx(tx, actor);

  const previous = await tx.auditLog.findFirst({
    orderBy: { sequence: 'desc' },
  });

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

  const row = await tx.auditLog.create({
    data: {
      sequence,
      timestamp: new Date(partial.timestamp),
      actorId: actor,
      action,
      resourceType,
      resourceId,
      previousHash,
      hash: computeHash(partial),
      recordId,
    },
  });

  return toLedgerEntry(row);
}

/**
 * Immutable, hash-chained audit ledger.
 * Each entry is linked to the previous one via SHA-256,
 * making undetected tampering computationally infeasible.
 */
export const LedgerService = {
  async append(
    actor: string,
    action: string,
    resourceType: string,
    resourceId: string
  ): Promise<LedgerEntry> {
    return prisma.$transaction((tx: Prisma.TransactionClient) =>
      appendWithTx(tx, actor, action, resourceType, resourceId)
    );
  },

  async createRecordWithAudit(
    actor: string,
    resourceType: string,
    payload: Record<string, unknown>,
    resourceId: string | null,
    checksum: string
  ): Promise<{ record: StoredRecord; auditLog: LedgerEntry }> {
    return prisma.$transaction(async (tx: Prisma.TransactionClient) => {
      await ensureUserInTx(tx, actor);

      const normalizedPayload = JSON.parse(JSON.stringify(payload));

      const record = await tx.record.create({
        data: {
          resourceType,
          resourceId,
          payload: normalizedPayload,
          checksum,
          createdById: actor,
        },
      });

      const auditLog = await appendWithTx(
        tx,
        actor,
        'RECORD_CREATED',
        resourceType,
        record.id,
        record.id
      );

      return {
        record: toStoredRecord(record),
        auditLog,
      };
    });
  },

  async listRecords(): Promise<ReadonlyArray<StoredRecord>> {
    const records = await prisma.record.findMany({
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    return records.map(toStoredRecord);
  },

  async getRecordById(id: string): Promise<StoredRecord | null> {
    const record = await prisma.record.findUnique({ where: { id } });
    return record ? toStoredRecord(record) : null;
  },

  /** Walk the chain and verify every hash. Returns false with the index of first broken link. */
  async verify(): Promise<{ valid: boolean; brokenAt?: number }> {
    const ledgerRows = await prisma.auditLog.findMany({
      orderBy: { sequence: 'asc' },
    });
    const ledger = ledgerRows.map(toLedgerEntry);

    for (let i = 0; i < ledger.length; i++) {
      const { hash, ...partial } = ledger[i];
      if (hash !== computeHash(partial)) return { valid: false, brokenAt: i };
      if (i > 0 && ledger[i].previousHash !== ledger[i - 1].hash) {
        return { valid: false, brokenAt: i };
      }
    }
    return { valid: true };
  },

  async getEntries(): Promise<ReadonlyArray<LedgerEntry>> {
    const ledgerRows = await prisma.auditLog.findMany({
      orderBy: { sequence: 'asc' },
      take: 1000,
    });
    return Object.freeze(ledgerRows.map(toLedgerEntry));
  },
};
