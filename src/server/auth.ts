import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { adminAuth } from '../lib/firebase-admin.ts';
import {
  findUserByFirebaseIdentity,
  findUserById,
  type PublicUser,
  type UserRole,
} from '../db/repository.ts';
import { cleanPinInput } from '../utils/envAdmin.ts';

const SESSION_SECRET =
  process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

const TOKEN_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours

interface SessionPayload {
  userId: number;
  memberId: string;
  role: UserRole;
  exp: number;
}

export interface AuthenticatedRequest extends Request {
  authUser?: PublicUser;
}

const SESSION_COOKIE_NAME = 'exceed_session';

export function hashPin(pin: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(pin, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export async function hashPinAsync(pin: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = await new Promise<Buffer>((resolve, reject) => {
    crypto.scrypt(pin, salt, 64, (err, key) => {
      if (err) reject(err);
      else resolve(key);
    });
  });
  return `${salt}:${derived.toString('hex')}`;
}

export function verifyPin(pin: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) {
    return false;
  }
  const [salt, keyHex] = parts;
  const expectedBuffer = Buffer.from(keyHex, 'hex');
  const derivedBuffer = crypto.scryptSync(pin, salt, 64);
  if (expectedBuffer.length !== derivedBuffer.length) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuffer, derivedBuffer);
}

export async function verifyPinAsync(
  pin: string,
  storedHash: string
): Promise<boolean> {
  const parts = storedHash.split(':');
  if (parts.length !== 2) {
    return false;
  }
  const [salt, keyHex] = parts;
  const expectedBuffer = Buffer.from(keyHex, 'hex');
  const derivedBuffer = await new Promise<Buffer>((resolve, reject) => {
    crypto.scrypt(pin, salt, 64, (err, key) => {
      if (err) reject(err);
      else resolve(key);
    });
  });
  if (expectedBuffer.length !== derivedBuffer.length) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuffer, derivedBuffer);
}

export async function verifyMemberPinAsync(
  pin: string,
  storedHash: string
): Promise<boolean> {
  const cleaned = cleanPinInput(pin);
  if (!cleaned) {
    return false;
  }
  if (await verifyPinAsync(cleaned, storedHash)) {
    return true;
  }
  const compact = cleaned.replace(/\s+/g, '');
  if (compact && compact !== cleaned) {
    return verifyPinAsync(compact, storedHash);
  }
  return false;
}

function isSecureRequest(req: Request): boolean {
  const forwardedProto = req.headers['x-forwarded-proto'];
  const proto = Array.isArray(forwardedProto)
    ? forwardedProto[0]
    : forwardedProto;
  return (
    req.secure ||
    proto === 'https' ||
    process.env.NODE_ENV === 'production'
  );
}

export function setSessionCookie(req: Request, res: Response, token: string): void {
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    `Max-Age=${Math.floor(TOKEN_TTL_MS / 1000)}`,
    'HttpOnly',
  ];
  if (isSecureRequest(req)) {
    parts.push('SameSite=None', 'Secure', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

export function clearSessionCookie(req: Request, res: Response): void {
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'Max-Age=0',
    'HttpOnly',
  ];
  if (isSecureRequest(req)) {
    parts.push('SameSite=None', 'Secure', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

export function readSessionCookie(req: Request): string | null {
  const raw = req.headers.cookie;
  if (!raw) {
    return null;
  }
  const pairs = raw.split(';');
  for (const pair of pairs) {
    const idx = pair.indexOf('=');
    if (idx === -1) continue;
    const key = pair.slice(0, idx).trim();
    if (key === SESSION_COOKIE_NAME) {
      try {
        return decodeURIComponent(pair.slice(idx + 1).trim());
      } catch {
        return null;
      }
    }
  }
  return null;
}

export function signSessionToken(user: PublicUser): string {
  const payload: SessionPayload = {
    userId: user.id,
    memberId: user.memberId,
    role: user.role,
    exp: Date.now() + TOKEN_TTL_MS,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString(
    'base64url'
  );
  const signature = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encodedPayload)
    .digest('base64url');
  return `${encodedPayload}.${signature}`;
}

export function verifySessionToken(token: string): SessionPayload | null {
  const segments = token.split('.');
  if (segments.length !== 2) {
    return null;
  }
  const [encodedPayload, signature] = segments;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encodedPayload)
    .digest('base64url');

  const sigBuf = Buffer.from(signature);
  const expectedBuf = Buffer.from(expectedSig);
  if (
    sigBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(sigBuf, expectedBuf)
  ) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encodedPayload, 'base64url').toString('utf8')
    ) as SessionPayload;
    if (!parsed.exp || Date.now() > parsed.exp) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export const requireAuth = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized: Missing session token.' });
  }

  const token = authHeader.slice('Bearer '.length).trim();

  // First try app-signed HMAC session token
  const session = verifySessionToken(token);
  if (session) {
    try {
      const user = await findUserById(session.userId);
      if (!user) {
        return res.status(401).json({ error: 'Unauthorized: Account no longer active.' });
      }
      req.authUser = user;
      return next();
    } catch {
      return res.status(500).json({ error: 'Failed to verify user session.' });
    }
  }

  // Fallback: verify Firebase ID token for Google Sign-In users linked to an invited roster account
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    const linkedUser = await findUserByFirebaseIdentity(
      decoded.uid,
      decoded.email
    );
    if (!linkedUser) {
      return res.status(403).json({
        error: 'Access denied: No private academy member ID is linked to this Google account.',
      });
    }
    req.authUser = linkedUser;
    return next();
  } catch {
    return res.status(401).json({ error: 'Unauthorized: Invalid or expired session token.' });
  }
};

export function requireRole(allowedRoles: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.authUser) {
      return res.status(401).json({ error: 'Unauthorized.' });
    }
    if (!allowedRoles.includes(req.authUser.role)) {
      return res
        .status(403)
        .json({ error: 'Forbidden: Your role does not permit this action.' });
    }
    return next();
  };
}
