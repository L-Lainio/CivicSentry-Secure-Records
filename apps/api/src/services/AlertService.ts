import { prisma } from '../db/prisma';
import { logger } from './logger';

export type AlertSeverity = 'low' | 'medium' | 'high' | 'critical';

export interface Alert {
  id: string;
  severity: AlertSeverity;
  title: string;
  detail: string;
  resourceId: string;   // opaque reference — no raw PII
  raisedAt: string;     // ISO 8601
  acknowledged: boolean;
}

type AlertRow = {
  id: string;
  severity: AlertSeverity;
  title: string;
  detail: string;
  resourceId: string;
  raisedAt: Date;
  acknowledged: boolean;
};

function toAlert(alert: AlertRow): Alert {
  return {
    id: alert.id,
    severity: alert.severity,
    title: alert.title,
    detail: alert.detail,
    resourceId: alert.resourceId,
    raisedAt: alert.raisedAt.toISOString(),
    acknowledged: alert.acknowledged,
  };
}

async function ensureUser(actorId: string | null | undefined): Promise<void> {
  if (!actorId) return;
  await prisma.user.upsert({
    where: { id: actorId },
    update: {},
    create: { id: actorId },
  });
}

/** Raises and records a security or data-integrity alert. */
export const AlertService = {
  async raise(
    severity: AlertSeverity,
    title: string,
    detail: string,
    resourceId: string,
    options?: { recordId?: string | null; actorId?: string | null }
  ): Promise<Alert> {
    await ensureUser(options?.actorId);
    const alert = await prisma.alert.create({
      data: {
        severity,
        title,
        detail,
        resourceId,
        recordId: options?.recordId ?? null,
        createdById: options?.actorId ?? null,
      },
    });

    // Log at warn+ so critical alerts surface in monitoring
    logger.warn('Alert raised', { alertId: alert.id, severity: alert.severity, title, resourceId });
    return toAlert(alert);
  },

  async acknowledge(alertId: string): Promise<boolean> {
    const alert = await prisma.alert.findUnique({ where: { id: alertId } });
    if (!alert) return false;

    await prisma.alert.update({
      where: { id: alertId },
      data: { acknowledged: true, acknowledgedAt: new Date() },
    });

    logger.info('Alert acknowledged', { alertId });
    return true;
  },

  async getOpen(): Promise<ReadonlyArray<Alert>> {
    const alerts = await prisma.alert.findMany({
      where: { acknowledged: false },
      orderBy: { raisedAt: 'desc' },
    });
    return alerts.map(toAlert);
  },

  async getAll(): Promise<ReadonlyArray<Alert>> {
    const alerts = await prisma.alert.findMany({
      orderBy: { raisedAt: 'desc' },
    });
    return alerts.map(toAlert);
  },
};
