import { redactPii, redactObject } from '../middleware/piiGuard';

type LogLevel = 'info' | 'warn' | 'error' | 'debug';

function sanitize(value: unknown): unknown {
  if (typeof value === 'string') return redactPii(value);
  if (value !== null && typeof value === 'object') return redactObject(value);
  return value;
}

function log(level: LogLevel, message: string, meta?: Record<string, unknown>): void {
  const entry: Record<string, unknown> = {
    level,
    timestamp: new Date().toISOString(),
    message: redactPii(message),
  };
  if (meta) entry['meta'] = sanitize(meta);

  // Structured JSON to stdout — integrate with any log aggregator
  process.stdout.write(JSON.stringify(entry) + '\n');
}

/** Structured logger that automatically scrubs PII before writing. */
export const logger = {
  info:  (msg: string, meta?: Record<string, unknown>) => log('info',  msg, meta),
  warn:  (msg: string, meta?: Record<string, unknown>) => log('warn',  msg, meta),
  error: (msg: string, meta?: Record<string, unknown>) => log('error', msg, meta),
  debug: (msg: string, meta?: Record<string, unknown>) => log('debug', msg, meta),
};
