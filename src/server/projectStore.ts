import fs from 'node:fs';
import path from 'node:path';
import type { Collaborator, ReviewProject } from '../types/review.ts';
import type { AppUser } from '../types/user.ts';
import { isAdminRole } from './authStore.ts';

const DATA_DIR = path.resolve(process.cwd(), '.data');
const PROJECT_STORE_FILE = path.resolve(DATA_DIR, 'projects.json');

if (!PROJECT_STORE_FILE.startsWith(DATA_DIR + path.sep)) {
  throw new Error('Invalid project store path boundary');
}

const VALID_COLLAB_ROLES: ReadonlySet<Collaborator['role']> = new Set([
  'Owner',
  'Lead Researcher',
  'Reviewer',
  'Extractor',
  'Viewer',
]);

export function isProjectStoreInitialized(): boolean {
  return fs.existsSync(PROJECT_STORE_FILE);
}

export function readStoredProjects(): ReviewProject[] {
  try {
    if (!fs.existsSync(PROJECT_STORE_FILE)) return [];
    const raw = fs.readFileSync(PROJECT_STORE_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function writeStoredProjects(projects: ReviewProject[]): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(PROJECT_STORE_FILE, JSON.stringify(projects, null, 2), 'utf8');
}

export function isUserAssignedToProject(project: ReviewProject, user: AppUser): boolean {
  if (isAdminRole(user.role)) return true;
  if (project.ownerUserId && project.ownerUserId === user.id) return true;

  const cleanUsername = user.username.trim().toLowerCase();
  const cleanEmail = (user.email || '').trim().toLowerCase();
  const collabs = Array.isArray(project.collaborators) ? project.collaborators : [];

  return collabs.some((c) => {
    if (c.userId && c.userId === user.id) return true;
    if (c.username && c.username.trim().toLowerCase() === cleanUsername) return true;
    if (cleanEmail && c.email && c.email.trim().toLowerCase() === cleanEmail) return true;
    return false;
  });
}

export function sanitizeCollaborators(
  collaborators: unknown,
  fallbackAddedBy?: string
): Collaborator[] {
  if (!Array.isArray(collaborators)) return [];
  const seen = new Set<string>();
  const cleaned: Collaborator[] = [];

  for (const item of collaborators) {
    if (!item || typeof item !== 'object') continue;
    const raw = item as Partial<Collaborator>;
    const name = typeof raw.name === 'string' ? raw.name.trim() : '';
    if (!name) continue;

    const id = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : `collab-${Date.now()}`;
    if (seen.has(id)) continue;
    seen.add(id);

    const role: Collaborator['role'] =
      raw.role && VALID_COLLAB_ROLES.has(raw.role) ? raw.role : 'Reviewer';
    const email = typeof raw.email === 'string' ? raw.email.trim() : '';
    const username = typeof raw.username === 'string' && raw.username.trim()
      ? raw.username.trim().toLowerCase()
      : undefined;
    const userId = typeof raw.userId === 'string' && raw.userId.trim() ? raw.userId.trim() : undefined;
    const initials =
      typeof raw.initials === 'string' && raw.initials.trim()
        ? raw.initials.trim().toUpperCase().slice(0, 2)
        : name
            .split(/\s+/)
            .map((part) => part[0])
            .join('')
            .toUpperCase()
            .slice(0, 2) || 'CR';

    cleaned.push({
      id,
      userId,
      username,
      name,
      email,
      initials,
      role,
      addedBy: typeof raw.addedBy === 'string' && raw.addedBy.trim() ? raw.addedBy.trim() : fallbackAddedBy,
      addedAt: typeof raw.addedAt === 'string' && raw.addedAt.trim() ? raw.addedAt.trim() : new Date().toISOString(),
    });
  }

  return cleaned;
}

export function sanitizeProjectUpdateForActor(
  existing: ReviewProject,
  incoming: Partial<ReviewProject>,
  actor: AppUser
): ReviewProject {
  const now = new Date().toISOString();

  if (isAdminRole(actor.role)) {
    return {
      ...existing,
      ...incoming,
      id: existing.id,
      ownerUserId: existing.ownerUserId || actor.id,
      collaborators:
        incoming.collaborators !== undefined
          ? sanitizeCollaborators(incoming.collaborators, actor.name)
          : existing.collaborators,
      updatedAt: now,
    };
  }

  // Non-admin assigned collaborators cannot change ownership, collaborators, workflow properties, or title
  return {
    ...existing,
    ...incoming,
    id: existing.id,
    title: existing.title,
    ownerUserId: existing.ownerUserId,
    collaborators: existing.collaborators,
    properties: existing.properties,
    createdAt: existing.createdAt,
    updatedAt: now,
  };
}
