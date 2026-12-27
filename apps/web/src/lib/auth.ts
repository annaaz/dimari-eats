import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';

export const AUTH_COOKIE_NAME = 'dimari_session';
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 12;
export type UserRole = 'owner' | 'employee';
export type AuthSession = { role: UserRole; expiresAt: number };

function getAuthSecret() {
  const secret = process.env.AUTH_SECRET;
  return secret && Buffer.byteLength(secret, 'utf8') >= 32 ? secret : null;
}

export function isAuthConfigured() {
  return Boolean(
    process.env.OWNER_PASSWORD &&
    process.env.EMPLOYEE_PASSWORD &&
    getAuthSecret(),
  );
}

export function passwordMatches(role: UserRole, password: string) {
  const expected = role === 'owner' ? process.env.OWNER_PASSWORD : process.env.EMPLOYEE_PASSWORD;
  if (!expected) return false;

  const actualHash = createHash('sha256').update(password).digest();
  const expectedHash = createHash('sha256').update(expected).digest();
  return timingSafeEqual(actualHash, expectedHash);
}

export function safeRedirectPath(path: string | null) {
  if (!path || !path.startsWith('/') || path.startsWith('//') || path.includes('\\') || path === '/login') {
    return '/';
  }
  return path;
}

export function createSessionToken(role: UserRole) {
  const secret = getAuthSecret();
  if (!secret) throw new Error('AUTH_SECRET must contain at least 32 bytes.');

  const payload = Buffer.from(JSON.stringify({
    role,
    expiresAt: Date.now() + SESSION_MAX_AGE_SECONDS * 1000,
  })).toString('base64url');
  const signature = createHmac('sha256', secret).update(payload).digest('base64url');
  return `${payload}.${signature}`;
}

export function verifySessionToken(token: string | undefined): AuthSession | null {
  const secret = getAuthSecret();
  if (!secret || !token || token.length > 2048) return null;

  const parts = token.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;

  const expectedSignature = createHmac('sha256', secret).update(parts[0]).digest();
  const actualSignature = Buffer.from(parts[1], 'base64url');
  if (actualSignature.length !== expectedSignature.length || !timingSafeEqual(actualSignature, expectedSignature)) {
    return null;
  }

  let payload: unknown;
  try {
    payload = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
  } catch {
    return null;
  }

  if (typeof payload !== 'object' || payload === null) return null;
  const session = payload as Partial<AuthSession>;
  if (
    (session.role !== 'owner' && session.role !== 'employee') ||
    typeof session.expiresAt !== 'number' ||
    !Number.isSafeInteger(session.expiresAt) ||
    session.expiresAt <= Date.now()
  ) {
    return null;
  }

  return { role: session.role, expiresAt: session.expiresAt };
}

export async function getSession() {
  const cookieStore = await cookies();
  return verifySessionToken(cookieStore.get(AUTH_COOKIE_NAME)?.value);
}
