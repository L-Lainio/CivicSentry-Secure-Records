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

// In production, persist alerts to the database
const alerts: Alert[] = [];
let sequence = 0;

/** Raises and records a security or data-integrity alert. */
export const AlertService = {
  raise(
    severity: AlertSeverity,
    title: string,
    detail: string,
    resourceId: string
  ): Alert {
    const alert: Alert = {
      id: `alert-${++sequence}`,
      severity,
      title,
      detail,
      resourceId,
      raisedAt: new Date().toISOString(),
      acknowledged: false,
    };
    alerts.push(alert);
    // Log at warn+ so critical alerts surface in monitoring
    logger.warn('Alert raised', { alertId: alert.id, severity, title, resourceId });
    return alert;
  },

  acknowledge(alertId: string): boolean {
    const alert = alerts.find((a) => a.id === alertId);
    if (!alert) return false;
    alert.acknowledged = true;
    logger.info('Alert acknowledged', { alertId });
    return true;
  },

  getOpen(): ReadonlyArray<Alert> {
    return alerts.filter((a) => !a.acknowledged);
  },
};
