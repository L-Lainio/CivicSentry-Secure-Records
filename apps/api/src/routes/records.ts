import { Router, Response } from 'express';
import { LedgerService } from '../audit/LedgerService';
import { AuthenticatedRequest } from '../middleware/auth';
import { AlertService } from '../services/AlertService';
import { AIService } from '../services/AIService';
import { VerificationService, computeChecksum } from '../services/VerificationService';

const recordsRouter = Router();

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

recordsRouter.get('/', async (_req, res: Response) => {
  const records = await LedgerService.listRecords();
  res.json({ records });
});

recordsRouter.get('/audit/chain/verify', async (_req, res: Response) => {
  const chain = await LedgerService.verify();
  res.json(chain);
});

recordsRouter.get('/:id', async (req, res: Response) => {
  const record = await LedgerService.getRecordById(req.params.id);
  if (!record) {
    res.status(404).json({ error: 'Record not found' });
    return;
  }
  res.json({ record });
});

recordsRouter.post('/', async (req: AuthenticatedRequest, res: Response) => {
  const actorId = req.user?.sub;
  if (!actorId) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }

  const body = req.body as {
    resourceType?: string;
    resourceId?: string;
    payload?: unknown;
  };

  if (!isPlainObject(body.payload)) {
    res.status(400).json({ error: 'payload must be an object' });
    return;
  }

  const resourceType = body.resourceType ?? 'municipal_record';
  const checksum = computeChecksum(body.payload);
  const created = await LedgerService.createRecordWithAudit(
    actorId,
    resourceType,
    body.payload,
    body.resourceId ?? null,
    checksum
  );

  const ai = await AIService.analyzeRecordPayload(body.payload);
  let alert = null;

  if (ai.hasAnomaly) {
    alert = await AlertService.raise(
      ai.severity,
      'Record anomaly detected by local AI',
      `${ai.summary}${ai.issues.length > 0 ? ` | issues: ${ai.issues.join('; ')}` : ''}`,
      created.record.id,
      { recordId: created.record.id, actorId }
    );
  }

  res.status(201).json({
    record: created.record,
    auditLog: created.auditLog,
    checksum,
    ai,
    alert,
  });
});

recordsRouter.post('/:id/verify', async (req: AuthenticatedRequest, res: Response) => {
  const actorId = req.user?.sub;
  if (!actorId) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }

  const record = await LedgerService.getRecordById(req.params.id);
  if (!record) {
    res.status(404).json({ error: 'Record not found' });
    return;
  }

  if (!isPlainObject(record.payload)) {
    res.status(500).json({ error: 'Stored record payload is invalid' });
    return;
  }

  const expectedChecksum = typeof req.body?.expectedChecksum === 'string'
    ? req.body.expectedChecksum
    : record.checksum;

  const verification = await VerificationService.verify(
    actorId,
    record.resourceType,
    record.id,
    record.payload,
    expectedChecksum
  );

  if (!verification.verified) {
    await AlertService.raise(
      'high',
      'Checksum verification failed',
      'Record checksum mismatch detected during verification.',
      record.id,
      { recordId: record.id, actorId }
    );
  }

  res.json({ verification });
});

export { recordsRouter };
