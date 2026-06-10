import { Router, Response } from 'express';
import { AuthenticatedRequest } from '../middleware/auth';
import { AlertService } from '../services/AlertService';

const alertsRouter = Router();

alertsRouter.get('/', async (req, res: Response) => {
  const includeAcknowledged = req.query.includeAcknowledged === 'true';
  const alerts = includeAcknowledged
    ? await AlertService.getAll()
    : await AlertService.getOpen();

  res.json({ alerts });
});

alertsRouter.post('/', async (req: AuthenticatedRequest, res: Response) => {
  const actorId = req.user?.sub;
  if (!actorId) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }

  const body = req.body as {
    severity?: 'low' | 'medium' | 'high' | 'critical';
    title?: string;
    detail?: string;
    resourceId?: string;
    recordId?: string;
  };

  if (!body.severity || !body.title || !body.detail || !body.resourceId) {
    res.status(400).json({ error: 'severity, title, detail, and resourceId are required' });
    return;
  }

  const alert = await AlertService.raise(
    body.severity,
    body.title,
    body.detail,
    body.resourceId,
    { recordId: body.recordId ?? null, actorId }
  );

  res.status(201).json({ alert });
});

alertsRouter.post('/:id/acknowledge', async (_req, res: Response) => {
  const acknowledged = await AlertService.acknowledge(_req.params.id);
  if (!acknowledged) {
    res.status(404).json({ error: 'Alert not found' });
    return;
  }

  res.json({ acknowledged: true });
});

export { alertsRouter };
