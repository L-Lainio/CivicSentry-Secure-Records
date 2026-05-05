import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';

const JWT_SECRET = process.env.JWT_SECRET;
const JWT_ALGORITHM = 'HS256' as const; // pin algorithm — never allow 'none'

if (!JWT_SECRET) {
  throw new Error('JWT_SECRET environment variable is not set');
}

export interface AuthenticatedRequest extends Request {
  user?: {
    sub: string;
    role: string;
    iat: number;
    exp: number;
  };
}

/**
 * Verifies the Bearer JWT in Authorization header.
 * - Algorithm is pinned to HS256 (prevents algorithm confusion / 'none' attacks)
 * - Error messages never reveal why validation failed
 */
export function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }

  const token = authHeader.slice(7);

  try {
    const payload = jwt.verify(token, JWT_SECRET!, {
      algorithms: [JWT_ALGORITHM],
    }) as AuthenticatedRequest['user'];

    req.user = payload;
    next();
  } catch {
    // Generic message — do not leak whether token is expired, malformed, or forged
    res.status(401).json({ error: 'Unauthorized' });
  }
}

/** Role-based access control guard — use after requireAuth. */
export function requireRole(...roles: string[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.user || !roles.includes(req.user.role)) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }
    next();
  };
}
