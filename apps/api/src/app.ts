import express, { Request, Response, NextFunction } from 'express';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { requireAuth } from './middleware/auth';
import { piiGuard } from './middleware/piiGuard';
import { alertsRouter } from './routes/alerts';
import { recordsRouter } from './routes/records';
import { logger } from './services/logger';

export const app = express();

app.use(helmet());
app.use(express.json({ limit: '1mb' }));
app.use(rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
}));
app.use(piiGuard);

app.get('/health', (_req: Request, res: Response) => {
  res.json({ ok: true, service: 'civicsentry-api' });
});

app.use('/records', requireAuth, recordsRouter);
app.use('/alerts', requireAuth, alertsRouter);

app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  logger.error('Unhandled API error', { error: String(err) });
  res.status(500).json({ error: 'Internal server error' });
});
