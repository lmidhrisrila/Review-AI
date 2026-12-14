import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { AppUser, UserRole } from '../types/user.ts';

export interface StoredAuthUser extends AppUser {
  passwordHash: string;
}

export interface SessionPayload {
  sub: string;
  username: string;
  role: UserRole;
  jti: string;
  iat: number;
  exp: number;
}

const VALID_ROLES: ReadonlySet<UserRole> = new Set([
  'Owner / Admin',
  'Lead Researcher',
  'Reviewer',
  'Extractor',
  'Viewer',
]);

const DATA_DIR = path.resolve(process.cwd(), '.data');
const AUTH_STORE_FILE = path.resolve(DATA_DIR, 'auth_users.json');
if (!AUTH_STORE_FILE.startsWith(DATA_DIR + path.sep)) {
  throw new Error('Invalid auth store path boundary');
}

const SESSION_SECRET =
  process.env.AUTH_SESSION_SECRET || crypto.randomBytes(32).toString('hex');

const revokedTokens = new Set<string>();
let adminClaimLock = false;

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPasswordHash(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function verifyConstantTimeSecret(candidate: string, expectedSecret: string): boolean {
  const a = crypto.createHash('sha256').update(candidate).digest();
  const b = crypto.createHash('sha256').update(expectedSecret).digest();
  return crypto.timingSafeEqual(a, b);
}

export function getEnvAdminPasscode(): string {
  return (process.env.ADMIN_PASSCODE || '').trim();
}

export function readStoredUsers(): StoredAuthUser[] {
  try {
    if (!fs.existsSync(AUTH_STORE_FILE)) return [];
    const raw = fs.readFileSync(AUTH_STORE_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function writeStoredUsers(users: StoredAuthUser[]): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(AUTH_STORE_FILE, JSON.stringify(users, null, 2), 'utf8');
}

export function toPublicUser(user: StoredAuthUser): AppUser {
  return {
    id: user.id,
    username: user.username,
    name: user.name,
    email: user.email,
    role: user.role,
    avatarBg: user.avatarBg,
    createdAt: user.createdAt,
  };
}

export function isValidRole(role: unknown): role is UserRole {
  return typeof role === 'string' && VALID_ROLES.has(role as UserRole);
}

export function isAdminRole(role: UserRole): boolean {
  return role === 'Owner / Admin';
}

export function hasClaimedAdmin(): boolean {
  const users = readStoredUsers();
  return users.some((u) => u.role === 'Owner / Admin' && Boolean(u.passwordHash));
}

export function getDefaultAdminUser(existing?: StoredAuthUser): AppUser {
  if (existing) return toPublicUser(existing);
  return {
    id: 'user_admin',
    username: 'admin',
    name: 'Administrator',
    role: 'Owner / Admin',
    avatarBg: 'bg-teal-700',
    createdAt: new Date().toISOString(),
  };
}

export function claimFirstAdmin(password: string, name?: string): {
  ok: boolean;
  error?: string;
  status?: number;
  user?: AppUser;
} {
  if (adminClaimLock) {
    return { ok: false, status: 409, error: 'Admin setup already in progress.' };
  }
  adminClaimLock = true;
  try {
    if (getEnvAdminPasscode()) {
      return {
        ok: false,
        status: 409,
        error: 'Administrator passcode is already configured via environment secrets.',
      };
    }
    const users = readStoredUsers();
    if (users.some((u) => u.role === 'Owner / Admin' && Boolean(u.passwordHash))) {
      return {
        ok: false,
        status: 409,
        error: 'Administrator account has already been set up. Please sign in.',
      };
    }

    const adminUser: StoredAuthUser = {
      id: 'user_admin',
      username: 'admin',
      name: (name || '').trim() || 'Administrator',
      role: 'Owner / Admin',
      avatarBg: 'bg-teal-700',
      createdAt: new Date().toISOString(),
      passwordHash: hashPassword(password),
    };

    const filtered = users.filter((u) => u.username.toLowerCase() !== 'admin');
    writeStoredUsers([adminUser, ...filtered]);
    return { ok: true, user: toPublicUser(adminUser) };
  } finally {
    adminClaimLock = false;
  }
}

function toBase64Url(input: Buffer | string): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function fromBase64Url(input: string): Buffer {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLen), 'base64');
}

export function createSessionToken(user: AppUser): string {
  const nowSec = Math.floor(Date.now() / 1000);
  const payload: SessionPayload = {
    sub: user.id,
    username: user.username,
    role: user.role,
    jti: crypto.randomUUID(),
    iat: nowSec,
    exp: nowSec + 60 * 60 * 12,
  };
  const encodedPayload = toBase64Url(JSON.stringify(payload));
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encodedPayload)
    .digest();
  return `${encodedPayload}.${toBase64Url(sig)}`;
}

export function verifySessionToken(token: string): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encodedPayload, encodedSig] = parts;
  if (!encodedPayload || !encodedSig) return null;

  try {
    const expectedSig = crypto
      .createHmac('sha256', SESSION_SECRET)
      .update(encodedPayload)
      .digest();
    const providedSig = fromBase64Url(encodedSig);
    if (expectedSig.length !== providedSig.length) return null;
    if (!crypto.timingSafeEqual(expectedSig, providedSig)) return null;

    const payload = JSON.parse(fromBase64Url(encodedPayload).toString('utf8')) as SessionPayload;
    const nowSec = Math.floor(Date.now() / 1000);
    if (!payload?.sub || !payload?.jti || payload.exp <= nowSec) return null;
    if (revokedTokens.has(payload.jti)) return null;
    return payload;
  } catch {
    return null;
  }
}

export function revokeSessionToken(token: string): void {
  const payload = verifySessionToken(token);
  if (payload?.jti) {
    revokedTokens.add(payload.jti);
  }
}

export function resolveAuthenticatedUser(payload: SessionPayload): AppUser | null {
  const users = readStoredUsers();
  const stored = users.find((u) => u.id === payload.sub);
  if (stored) return toPublicUser(stored);

  // If admin authenticated via process.env.ADMIN_PASSCODE without a stored record
  if (payload.sub === 'user_admin' && getEnvAdminPasscode()) {
    return getDefaultAdminUser();
  }
  return null;
}
