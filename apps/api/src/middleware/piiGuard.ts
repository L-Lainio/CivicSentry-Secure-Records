import { Request, Response, NextFunction } from 'express';

/** PII patterns for scrubbing sensitive data from strings */
const PII_PATTERNS: Array<{ name: string; pattern: RegExp }> = [
  { name: 'SSN',         pattern: /\b\d{3}-\d{2}-\d{4}\b/g },
  { name: 'SSN_COMPACT', pattern: /\b\d{9}\b/g },
  { name: 'EMAIL',       pattern: /\b[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}\b/g },
  { name: 'PHONE_US',    pattern: /\b(\+1[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}\b/g },
  { name: 'DOB_ISO',     pattern: /\b(19|20)\d{2}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])\b/g },
  { name: 'CREDIT_CARD', pattern: /\b(?:\d[ -]?){13,16}\b/g },
];

const REDACTED = '[REDACTED]';

/** Replace any recognised PII patterns in a string with [REDACTED]. */
export function redactPii(input: string): string {
  let output = input;
  for (const { pattern } of PII_PATTERNS) {
    output = output.replace(pattern, REDACTED);
  }
  return output;
}

/** Recursively redact PII from any value (string, array, or plain object). */
export function redactObject(obj: unknown): unknown {
  if (typeof obj === 'string') return redactPii(obj);
  if (Array.isArray(obj)) return obj.map(redactObject);
  if (obj !== null && typeof obj === 'object') {
    return Object.fromEntries(
      Object.entries(obj as Record<string, unknown>).map(([k, v]) => [k, redactObject(v)])
    );
  }
  return obj;
}

/**
 * Express middleware that scrubs PII from:
 *  - Incoming request bodies (before they reach route handlers)
 *  - Outgoing JSON responses (intercepted via res.json)
 */
export function piiGuard(req: Request, res: Response, next: NextFunction): void {
  if (req.body && typeof req.body === 'object') {
    req.body = redactObject(req.body);
  }

  const originalJson = res.json.bind(res);
  res.json = (body: unknown) => originalJson(redactObject(body));

  next();
}
