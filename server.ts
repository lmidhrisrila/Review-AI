import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type NextFunction, type Request, type Response } from 'express';
import pdfParse from 'pdf-parse';
import { GoogleGenAI } from '@google/genai';
import { evaluateStudyWithKeywords } from './src/utils/keywordMatcher.ts';
import { resolveAndDownloadDoiPdf } from './src/server/doiPdfResolver.ts';
import {
  extractStudyDataFromText,
  buildDefaultRiskOfBiasAssessment,
  buildDefaultLimitationsSynthesis,
} from './src/utils/studyDataExtractor.ts';
import {
  claimFirstAdmin,
  createSessionToken,
  getDefaultAdminUser,
  getEnvAdminPasscode,
  hasClaimedAdmin,
  hashPassword,
  isAdminRole,
  isValidRole,
  readStoredUsers,
  resolveAuthenticatedUser,
  revokeSessionToken,
  type StoredAuthUser,
  toPublicUser,
  verifyConstantTimeSecret,
  verifyPasswordHash,
  verifySessionToken,
  writeStoredUsers,
} from './src/server/authStore.ts';
import {
  isProjectStoreInitialized,
  isUserAssignedToProject,
  readStoredProjects,
  sanitizeCollaborators,
  sanitizeProjectUpdateForActor,
  writeStoredProjects,
} from './src/server/projectStore.ts';
import { sampleProjects } from './src/data/sampleProjects.ts';
import type { AppUser, UserRole } from './src/types/user.ts';
import type { ReviewProject } from './src/types/review.ts';

interface AuthenticatedRequest extends Request {
  authUser?: AppUser;
  authToken?: string;
}

function getBearerToken(req: Request): string {
  const authHeader = req.headers.authorization;
  if (!authHeader || typeof authHeader !== 'string') return '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : '';
}

function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const token = getBearerToken(req);
  if (!token) {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  const payload = verifySessionToken(token);
  if (!payload) {
    return res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
  }
  const user = resolveAuthenticatedUser(payload);
  if (!user) {
    return res.status(401).json({ error: 'Account no longer active.' });
  }
  req.authUser = user;
  req.authToken = token;
  next();
}

function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  requireAuth(req, res, () => {
    if (!req.authUser || !isAdminRole(req.authUser.role)) {
      return res.status(403).json({ error: 'Administrator privileges required.' });
    }
    next();
  });
}

const app = express();
const port = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

app.get('/healthz', (_req: Request, res: Response) => {
  return res.status(200).json({ ok: true });
});

// 0. Authentication & User Provisioning Endpoints
app.get('/api/auth/status', (_req: Request, res: Response) => {
  const envConfigured = Boolean(getEnvAdminPasscode());
  const claimed = hasClaimedAdmin();
  const users = readStoredUsers();
  return res.json({
    needsAdminSetup: !envConfigured && !claimed,
    envPasscodeConfigured: envConfigured,
    hasUsers: users.some((u) => !isAdminRole(u.role)),
  });
});

app.post('/api/auth/setup-admin', (req: Request, res: Response) => {
  const { password, name } = req.body || {};
  const cleanPassword = typeof password === 'string' ? password.trim() : '';
  if (cleanPassword.length < 3 || cleanPassword.length > 128) {
    return res.status(400).json({ error: 'Administrator password must be between 3 and 128 characters.' });
  }

  const claim = claimFirstAdmin(cleanPassword, typeof name === 'string' ? name : undefined);
  if (!claim.ok || !claim.user) {
    return res.status(claim.status || 400).json({ error: claim.error || 'Admin setup failed.' });
  }

  const token = createSessionToken(claim.user);
  return res.status(201).json({ token, user: claim.user });
});

app.post('/api/auth/login', (req: Request, res: Response) => {
  const { portal, username, password } = req.body || {};
  const cleanPortal = portal === 'admin' ? 'admin' : 'user';
  const cleanUsername = typeof username === 'string' ? username.trim().toLowerCase() : '';
  const cleanPassword = typeof password === 'string' ? password.trim() : '';

  if (!cleanUsername || !cleanPassword) {
    return res.status(400).json({ error: 'Please enter both username and password.' });
  }

  const envPasscode = getEnvAdminPasscode();
  const users = readStoredUsers();
  const storedMatch = users.find(
    (u) =>
      u.username.toLowerCase() === cleanUsername ||
      (u.email && u.email.toLowerCase() === cleanUsername)
  );

  if (cleanPortal === 'admin') {
    if (cleanUsername === 'admin' || storedMatch?.id === 'user_admin') {
      if (envPasscode) {
        if (!verifyConstantTimeSecret(cleanPassword, envPasscode)) {
          return res.status(401).json({ error: 'Invalid administrator credentials.' });
        }
        const adminUser = getDefaultAdminUser(storedMatch);
        const token = createSessionToken(adminUser);
        return res.json({ token, user: adminUser });
      }

      if (!storedMatch || !storedMatch.passwordHash) {
        return res.status(400).json({
          error: 'Administrator password has not been configured yet. Complete first-time setup above.',
        });
      }

      if (!verifyPasswordHash(cleanPassword, storedMatch.passwordHash)) {
        return res.status(401).json({ error: 'Invalid administrator credentials.' });
      }

      const adminUser = toPublicUser(storedMatch);
      const token = createSessionToken(adminUser);
      return res.json({ token, user: adminUser });
    }

    if (storedMatch && verifyPasswordHash(cleanPassword, storedMatch.passwordHash)) {
      if (!isAdminRole(storedMatch.role)) {
        return res.status(403).json({
          error: 'This account does not have Administrator privileges. Please use the User login tab.',
        });
      }
      const adminUser = toPublicUser(storedMatch);
      const token = createSessionToken(adminUser);
      return res.json({ token, user: adminUser });
    }

    return res.status(401).json({ error: 'Invalid administrator credentials.' });
  }

  // Portal: 'user'
  if (cleanUsername === 'admin' && envPasscode && verifyConstantTimeSecret(cleanPassword, envPasscode)) {
    return res.status(403).json({
      error: 'Administrator accounts must sign in using the Admin login tab.',
    });
  }

  if (!storedMatch || !verifyPasswordHash(cleanPassword, storedMatch.passwordHash)) {
    return res.status(401).json({ error: 'Invalid username or password.' });
  }

  if (isAdminRole(storedMatch.role)) {
    return res.status(403).json({
      error: 'Administrator accounts must sign in using the Admin login tab.',
    });
  }

  const publicUser = toPublicUser(storedMatch);
  const token = createSessionToken(publicUser);
  return res.json({ token, user: publicUser });
});

app.post('/api/auth/logout', (req: Request, res: Response) => {
  const token = getBearerToken(req);
  if (token) {
    revokeSessionToken(token);
  }
  return res.json({ ok: true });
});

app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  return res.json({ user: req.authUser });
});

app.get('/api/users', requireAdmin, (_req: AuthenticatedRequest, res: Response) => {
  const users = readStoredUsers();
  const publicUsers = users.map(toPublicUser);
  const hasPrimaryAdmin = publicUsers.some((u) => u.id === 'user_admin' || u.username.toLowerCase() === 'admin');
  if (!hasPrimaryAdmin && getEnvAdminPasscode()) {
    publicUsers.unshift(getDefaultAdminUser());
  }
  return res.json({ users: publicUsers });
});

app.post('/api/users', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
  const { username, password, name, email, role } = req.body || {};
  const cleanUsername = typeof username === 'string' ? username.trim().toLowerCase() : '';
  const cleanPassword = typeof password === 'string' ? password.trim() : '';
  const cleanName = typeof name === 'string' ? name.trim() : '';
  const cleanEmail = typeof email === 'string' ? email.trim() : '';

  if (!cleanName || cleanName.length > 100) {
    return res.status(400).json({ error: 'Full name is required (max 100 characters).' });
  }
  if (!/^[a-z0-9._-]{2,64}$/.test(cleanUsername)) {
    return res.status(400).json({
      error: 'Username must be 2-64 characters using letters, numbers, dots, underscores, or hyphens.',
    });
  }
  if (cleanPassword.length < 3 || cleanPassword.length > 128) {
    return res.status(400).json({ error: 'Password must be between 3 and 128 characters.' });
  }
  if (!isValidRole(role)) {
    return res.status(400).json({ error: 'Invalid user role selected.' });
  }

  const users = readStoredUsers();
  if (
    cleanUsername === 'admin' ||
    users.some((u) => u.username.toLowerCase() === cleanUsername)
  ) {
    return res.status(409).json({ error: `Username "${cleanUsername}" is already taken.` });
  }
  if (
    cleanEmail &&
    users.some((u) => u.email && u.email.toLowerCase() === cleanEmail.toLowerCase())
  ) {
    return res.status(409).json({ error: `Email "${cleanEmail}" is already assigned to another user.` });
  }

  const roleColors: Record<UserRole, string> = {
    'Owner / Admin': 'bg-teal-700',
    'Lead Researcher': 'bg-teal-600',
    'Reviewer': 'bg-sky-700',
    'Extractor': 'bg-indigo-700',
    'Viewer': 'bg-slate-600',
  };

  const newUser: StoredAuthUser = {
    id: `usr_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    username: cleanUsername,
    name: cleanName,
    email: cleanEmail || undefined,
    role,
    avatarBg: roleColors[role] || 'bg-teal-700',
    createdAt: new Date().toISOString(),
    passwordHash: hashPassword(cleanPassword),
  };

  writeStoredUsers([...users, newUser]);
  return res.status(201).json({ user: toPublicUser(newUser) });
});

app.patch('/api/users/:id/password', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
  const { id } = req.params;
  const { password } = req.body || {};
  const cleanPassword = typeof password === 'string' ? password.trim() : '';

  if (cleanPassword.length < 3 || cleanPassword.length > 128) {
    return res.status(400).json({ error: 'New password must be between 3 and 128 characters.' });
  }

  if (id === 'user_admin' && getEnvAdminPasscode()) {
    return res.status(400).json({
      error: 'Primary admin password is managed by the ADMIN_PASSCODE environment secret.',
    });
  }

  const users = readStoredUsers();
  const idx = users.findIndex((u) => u.id === id);
  if (idx === -1) {
    return res.status(404).json({ error: 'User not found.' });
  }

  const updated: StoredAuthUser = {
    ...users[idx],
    passwordHash: hashPassword(cleanPassword),
  };
  users[idx] = updated;
  writeStoredUsers(users);
  return res.json({ user: toPublicUser(updated) });
});

app.delete('/api/users/:id', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
  const { id } = req.params;
  if (req.authUser && id === req.authUser.id) {
    return res.status(400).json({ error: 'You cannot delete your own active administrator account.' });
  }
  if (id === 'user_admin') {
    return res.status(400).json({ error: 'The primary administrator account cannot be deleted.' });
  }

  const users = readStoredUsers();
  const filtered = users.filter((u) => u.id !== id);
  if (filtered.length === users.length) {
    return res.status(404).json({ error: 'User not found.' });
  }
  writeStoredUsers(filtered);

  if (isProjectStoreInitialized()) {
    const removedUser = users.find((u) => u.id === id);
    const allProjects = readStoredProjects();
    const cleanedProjects = allProjects.map((proj) => {
      if (!Array.isArray(proj.collaborators)) return proj;
      const nextCollabs = proj.collaborators.filter(
        (c) =>
          c.userId !== id &&
          (!removedUser || !c.username || c.username.toLowerCase() !== removedUser.username.toLowerCase())
      );
      return nextCollabs.length === proj.collaborators.length ? proj : { ...proj, collaborators: nextCollabs };
    });
    writeStoredProjects(cleanedProjects);
  }

  return res.json({ ok: true });
});

// 0b. Systematic Review Projects & Collaborator-Scoped Access Endpoints
app.get('/api/projects', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const initialized = isProjectStoreInitialized();
  if (!initialized) {
    return res.json({ initialized: false, projects: [] });
  }
  const allProjects = readStoredProjects();
  if (req.authUser && isAdminRole(req.authUser.role)) {
    return res.json({ initialized: true, projects: allProjects });
  }
  const visible = req.authUser
    ? allProjects.filter((p) => isUserAssignedToProject(p, req.authUser!))
    : [];
  return res.json({ initialized: true, projects: visible });
});

app.post('/api/projects/bootstrap', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
  if (isProjectStoreInitialized()) {
    return res.json({ ok: true, projects: readStoredProjects() });
  }
  const incoming = Array.isArray(req.body?.projects) ? req.body.projects : sampleProjects;
  const adminUser = req.authUser!;
  const initialProjects: ReviewProject[] = (incoming as ReviewProject[])
    .filter((p) => p && typeof p.id === 'string' && typeof p.title === 'string')
    .map((p) => {
      const existingCollabs = sanitizeCollaborators(p.collaborators, adminUser.name);
      const hasOwner = existingCollabs.some((c) => c.role === 'Owner' || c.userId === adminUser.id);
      return {
        ...p,
        ownerUserId: p.ownerUserId || adminUser.id,
        collaborators: hasOwner
          ? existingCollabs
          : [
              {
                id: `collab-owner-${adminUser.id}`,
                userId: adminUser.id,
                username: adminUser.username,
                name: adminUser.name,
                email: adminUser.email || '',
                initials: adminUser.name
                  .split(/\s+/)
                  .map((part) => part[0])
                  .join('')
                  .toUpperCase()
                  .slice(0, 2) || 'AD',
                role: 'Owner',
                addedBy: adminUser.name,
                addedAt: p.createdAt || new Date().toISOString(),
              },
              ...existingCollabs,
            ],
      };
    });

  writeStoredProjects(initialProjects);
  return res.status(201).json({ ok: true, projects: initialProjects });
});

app.post('/api/projects/reset-sample', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
  const adminUser = req.authUser!;
  const reset = sampleProjects.map((p) => ({
    ...p,
    ownerUserId: adminUser.id,
    collaborators: [
      {
        id: `collab-owner-${adminUser.id}`,
        userId: adminUser.id,
        username: adminUser.username,
        name: adminUser.name,
        email: adminUser.email || '',
        initials:
          adminUser.name
            .split(/\s+/)
            .map((part) => part[0])
            .join('')
            .toUpperCase()
            .slice(0, 2) || 'AD',
        role: 'Owner' as const,
        addedBy: adminUser.name,
        addedAt: new Date().toISOString(),
      },
    ],
  }));
  writeStoredProjects(reset);
  return res.json({ projects: reset });
});

app.post('/api/projects', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
  const incoming = req.body?.project as Partial<ReviewProject> | undefined;
  if (!incoming || typeof incoming.title !== 'string' || !incoming.title.trim()) {
    return res.status(400).json({ error: 'A valid project title is required.' });
  }

  const adminUser = req.authUser!;
  const existingProjects = isProjectStoreInitialized() ? readStoredProjects() : [];
  const projectId =
    typeof incoming.id === 'string' && incoming.id.trim() ? incoming.id.trim() : `proj-${Date.now()}`;

  const collabs = sanitizeCollaborators(incoming.collaborators, adminUser.name);
  const hasOwner = collabs.some((c) => c.role === 'Owner' || c.userId === adminUser.id);
  const defaultOwner = {
    id: `collab-owner-${adminUser.id}`,
    userId: adminUser.id,
    username: adminUser.username,
    name: adminUser.name,
    email: adminUser.email || '',
    initials:
      adminUser.name
        .split(/\s+/)
        .map((part) => part[0])
        .join('')
        .toUpperCase()
        .slice(0, 2) || 'AD',
    role: 'Owner' as const,
    addedBy: adminUser.name,
    addedAt: new Date().toISOString(),
  };

  const newProject: ReviewProject = {
    ...(incoming as ReviewProject),
    id: projectId,
    title: incoming.title.trim(),
    ownerUserId: adminUser.id,
    collaborators: hasOwner ? collabs : [defaultOwner, ...collabs],
    createdAt: incoming.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  const updated = [newProject, ...existingProjects.filter((p) => p.id !== projectId)];
  writeStoredProjects(updated);
  return res.status(201).json({ project: newProject });
});

app.put('/api/projects/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const { id } = req.params;
  const incoming = req.body?.project as Partial<ReviewProject> | undefined;
  if (!incoming || typeof incoming !== 'object') {
    return res.status(400).json({ error: 'Valid project payload required.' });
  }

  const projects = isProjectStoreInitialized() ? readStoredProjects() : [];
  const idx = projects.findIndex((p) => p.id === id);
  if (idx === -1) {
    return res.status(404).json({ error: 'Systematic review project not found.' });
  }

  const actor = req.authUser!;
  if (!isUserAssignedToProject(projects[idx], actor)) {
    return res.status(403).json({ error: 'You do not have access to this systematic review.' });
  }
  if (actor.role === 'Viewer') {
    return res.status(403).json({ error: 'Viewer accounts have read-only access to assigned reviews.' });
  }

  const updatedProject = sanitizeProjectUpdateForActor(projects[idx], incoming, actor);
  projects[idx] = updatedProject;
  writeStoredProjects(projects);
  return res.json({ project: updatedProject });
});

app.delete('/api/projects/:id', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
  const { id } = req.params;
  const projects = isProjectStoreInitialized() ? readStoredProjects() : [];
  const filtered = projects.filter((p) => p.id !== id);
  if (filtered.length === projects.length) {
    return res.status(404).json({ error: 'Project not found.' });
  }
  writeStoredProjects(filtered);
  return res.json({ ok: true });
});

let aiClient: GoogleGenAI | null = null;
function getAiClient(): GoogleGenAI | null {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) return null;
  if (!aiClient) {
    aiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return aiClient;
}

async function evaluateFullTextWithGeminiOrRules(
  study: any,
  criteria: any,
  keywords: any,
  projectTitle: string,
  eligibilityCriteria: any
) {
  const ruleResult = evaluateStudyWithKeywords(
    study,
    criteria || {},
    keywords || {},
    projectTitle,
    'fulltext',
    eligibilityCriteria
  );

  // If no PDF text yet (FT09) or Gemini key is unavailable, return rule evaluation immediately
  const fullPdfText = String(study?.fullTextContent || '').trim();
  if (!process.env.GEMINI_API_KEY || fullPdfText.length < 60) {
    return ruleResult;
  }

  // Enforce deterministic exclusion keywords immediately if triggered
  if (ruleResult.matchedExclusionKeywords && ruleResult.matchedExclusionKeywords.length > 0) {
    return ruleResult;
  }

  const groupAList = Array.isArray(keywords?.inclusionGroupA) ? keywords.inclusionGroupA : [];
  const groupBList = Array.isArray(keywords?.inclusionGroupB) ? keywords.inclusionGroupB : [];
  const boolOp = keywords?.booleanOperator === 'OR' ? 'OR' : 'AND';
  const hasTwoAreas = groupAList.length > 0 && groupBList.length > 0;

  try {
    const prompt = `You are a systematic review full-text screening AI. Screen the ENTIRE PDF manuscript below against the active review protocol criteria.

CRITICAL RULES:
1. Evaluate these 8 core elements across the WHOLE PDF (Title, Abstract, Introduction, Methods, Results, Discussion, Conclusion):
   - Topic: Does it directly address the review topic? (Include when subject is relevant to the research question)
   - Population / Participants: Who or what is studied? (Include when participants match target population, IF APPLICABLE to protocol)
   - Concept / Phenomenon: What concept, issue, intervention, experience, or factor is studied? (Include when it covers the concept of interest)
   - Context / Setting: Where is the study conducted? (Include when setting is relevant, IF SPECIFIED in protocol)
   - Study type: Original research, qualitative study, survey, experiment, etc. (Include when study design is eligible per protocol)
   - Outcome / Findings: What results or information are reported? (Include when results provide information relevant to review objectives)
   - Publication type: Research article, conference paper, review, editorial, etc. (Include when publication type meets eligibility criteria)
   - Date / Language: Publication year and language (Include when within specified limits)
2. BOOLEAN OPERATOR INCLUSION & EXCLUSION RULE:
   ${
     hasTwoAreas
       ? boolOp === 'AND'
         ? `- Two Inclusion Keyword Areas are active with Boolean operator AND: the manuscript MUST address at least one concept/term from Inclusion Area 1 AND at least one concept/term from Inclusion Area 2, and MUST NOT trigger Exclusion (NOT) keywords. If it only meets one area and fails the other, EXCLUDE with FT02.`
         : `- Two Inclusion Keyword Areas are active with Boolean operator OR: the manuscript must address at least one concept/term from Inclusion Area 1 OR Inclusion Area 2, and MUST NOT trigger Exclusion (NOT) keywords.`
       : `- Check active protocol inclusion and exclusion keywords/criteria accurately.`
   }
3. IMPORTANT: Not every review requires all 8 criteria. Enforce ONLY the criteria relevant/specified in this review protocol! Mark unconfigured optional criteria as PASS with "applicable": false.
4. Do NOT exclude solely for small sample size, negative findings, or study quality unless required by the protocol.
5. Priority exclusion codes if any applicable rule fails: FT01 (Wrong population), FT02 (Wrong topic/concept/Boolean mismatch), FT03 (Wrong context), FT04 (Wrong study design), FT05 (Wrong publication type), FT06 (Wrong outcome/findings), FT07 (Outside date range), FT08 (Wrong language), FT10 (Duplicate), FT11 (Other protocol exclusion).

REVIEW PROTOCOL:
- Review Title: ${projectTitle || 'Systematic Review'}
- Boolean Inclusion Area 1: ${groupAList.join(', ') || (keywords?.inclusion || []).join(', ') || 'None'}
- Boolean Operator Between Areas: ${boolOp}
- Boolean Inclusion Area 2: ${groupBList.join(', ') || 'None'}
- Exclusion Keywords (NOT): ${(keywords?.exclusion || []).join(', ') || 'None'}
- Inclusion Criteria: ${(criteria?.inclusion || []).join(' | ') || 'None'}
- Exclusion Criteria: ${(criteria?.exclusion || []).join(' | ') || 'None'}
- Population Limit: ${eligibilityCriteria?.population || 'Not specified (optional)'}
- Intervention / Concept Limit: ${eligibilityCriteria?.interventionConcept || 'Not specified'}
- Outcomes Limit: ${eligibilityCriteria?.outcomes || 'Not specified'}
- Study Designs Permitted: ${(eligibilityCriteria?.studyDesigns || []).join(', ') || 'Any eligible empirical/original study'}
- Publication Types Permitted: ${(eligibilityCriteria?.publicationTypes || []).join(', ') || 'Peer-reviewed research articles (exclude editorials/letters/retractions)'}
- Context / Setting Limit: ${eligibilityCriteria?.geographySetting || 'Not specified (optional)'}
- Date Range Limit: ${eligibilityCriteria?.dateRange?.startYear || 'Any'} to ${eligibilityCriteria?.dateRange?.endYear || 'Any'}
- Language Limit: ${eligibilityCriteria?.language || 'Not specified (optional)'}

ARTICLE METADATA & WHOLE PDF CONTENT:
Title: ${study.title || ''}
Year: ${study.year || 'Unknown'}
Journal: ${study.journal || 'Unknown'}
Abstract: ${study.abstract || ''}

FULL PDF TEXT:
${fullPdfText.slice(0, 85000)}

Return strict JSON matching this schema:
{
  "recommendation": "INCLUDE" | "EXCLUDE",
  "exclusionCode": "FT01" | "FT02" | "FT03" | "FT04" | "FT05" | "FT06" | "FT07" | "FT08" | "FT10" | "FT11" | null,
  "confidence": number,
  "rationale": string,
  "matchedInclusionKeywords": string[],
  "matchedExclusionKeywords": string[],
  "inclusionReasons": string[],
  "checklist": [
    { "id": "topic" | "population" | "concept" | "context" | "design" | "outcomes" | "pubtype" | "date_language", "criterion": string, "status": "PASS" | "FAIL", "applicable": boolean, "evidence": string, "codeOnFail": string }
  ]
}`;

    const ai = getAiClient();
    if (!ai) {
      return ruleResult;
    }

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
      },
    });

    if (response?.text) {
      const parsed = JSON.parse(response.text.trim());
      if (parsed && (parsed.recommendation === 'INCLUDE' || parsed.recommendation === 'EXCLUDE')) {
        const checklist =
          Array.isArray(parsed.checklist) && parsed.checklist.length >= 6
            ? parsed.checklist
            : ruleResult.checklist;
        const failed = checklist.filter((c: any) => c.status === 'FAIL');
        return {
          ...ruleResult,
          recommendation: parsed.recommendation,
          decisionLabel: parsed.recommendation,
          stage: 'fulltext' as const,
          exclusionCode:
            parsed.recommendation === 'EXCLUDE'
              ? parsed.exclusionCode || failed[0]?.codeOnFail || ruleResult.exclusionCode || 'FT11'
              : undefined,
          confidence: typeof parsed.confidence === 'number' ? parsed.confidence : 93,
          rationale: parsed.rationale || ruleResult.rationale,
          matchedInclusionKeywords: Array.isArray(parsed.matchedInclusionKeywords)
            ? parsed.matchedInclusionKeywords
            : ruleResult.matchedInclusionKeywords,
          matchedExclusionKeywords: Array.isArray(parsed.matchedExclusionKeywords)
            ? parsed.matchedExclusionKeywords
            : ruleResult.matchedExclusionKeywords,
          inclusionReasons:
            parsed.recommendation === 'INCLUDE'
              ? Array.isArray(parsed.inclusionReasons) && parsed.inclusionReasons.length > 0
                ? parsed.inclusionReasons
                : ruleResult.inclusionReasons
              : undefined,
          satisfiedCriteria: checklist.filter((c: any) => c.status === 'PASS').map((c: any) => c.criterion),
          unmetCriteria: failed.map((c: any) => `${c.codeOnFail || 'FT11'}: ${c.evidence}`),
          checklist,
        };
      }
    }
    return ruleResult;
  } catch {
    return ruleResult;
  }
}

// 1. PDF Text Extraction Endpoint with bytecode / glyph corruption filter
app.post('/api/pdf/extract-text', async (req: Request, res: Response) => {
  try {
    const { base64Data, filename } = req.body;
    if (!base64Data) {
      return res.status(400).json({ error: 'No PDF data provided' });
    }

    const cleanBase64 = base64Data.replace(/^data:[^;]+;base64,/, '');
    const dataBuffer = Buffer.from(cleanBase64, 'base64');

    let text = '';
    let numPages = 1;

    const isReadableParsedPdfText = (str: string): boolean => {
      if (!str || str.trim().length < 25) return false;
      const lower = str.toLowerCase();
      if (
        lower.includes('endobj') ||
        lower.includes('startxref') ||
        lower.includes('endstream') ||
        lower.includes('%pdf-') ||
        /\b\d+\s+\d+\s+obj\b/i.test(str)
      ) {
        return false;
      }
      const alphaCount = (str.slice(0, 3000).match(/[a-zA-Z]/g) || []).length;
      return alphaCount >= 20;
    };

    try {
      const parsed = await pdfParse(dataBuffer);
      if (parsed) {
        numPages = parsed.numpages || 1;
        if (parsed.text && isReadableParsedPdfText(parsed.text)) {
          text = parsed.text.trim();
        }
      }
    } catch {
      // Ignore pdf-parse stream error
    }

    const cleanDocName = (filename || 'Uploaded Manuscript')
      .replace(/\.[^/.]+$/, '')
      .replace(/[-_]/g, ' ')
      .trim();

    if (!text) {
      text = `UPLOADED PDF DOCUMENT (${numPages} pages): ${cleanDocName}\nNote: This PDF contains scanned images or non-extractable font encoding. View all pages in Visual PDF Reader.`;
    }

    return res.json({
      text,
      numPages,
      filename: filename || 'document.pdf',
    });
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to extract text from PDF: ' + err.message });
  }
});

// 2. DOI-First Real Journal PDF Resolution & Download Endpoint
app.post('/api/pdf/auto-fetch', async (req: Request, res: Response) => {
  try {
    const { title, doi, pmid, abstract, journal, year, authors, pageUrl } = req.body || {};
    const result = await resolveAndDownloadDoiPdf({
      doi: typeof doi === 'string' ? doi : undefined,
      pmid: typeof pmid === 'string' || typeof pmid === 'number' ? String(pmid) : undefined,
      abstract: typeof abstract === 'string' ? abstract : undefined,
      title: typeof title === 'string' ? title : undefined,
      authors: typeof authors === 'string' ? authors : undefined,
      journal: typeof journal === 'string' ? journal : undefined,
      year,
      pageUrl: typeof pageUrl === 'string' ? pageUrl : undefined,
    });
    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      source: 'unavailable',
      reasonCode: 'DOWNLOAD_FAILED',
      message: err?.message || 'Failed to resolve DOI or download PDF from journal website.',
    });
  }
});

// 3. AI Screening Endpoints (Title/Abstract & Full-Text Two-Stage Screening)
app.post('/api/ai/screen-single', async (req: Request, res: Response) => {
  const { study, criteria, keywords, projectTitle, eligibilityCriteria } = req.body;
  if (!study) {
    return res.status(400).json({ error: 'Study payload required' });
  }
  const result = evaluateStudyWithKeywords(
    study,
    criteria || {},
    keywords || {},
    projectTitle,
    'abstract',
    eligibilityCriteria
  );
  return res.json(result);
});

app.post('/api/ai/screen-batch', async (req: Request, res: Response) => {
  const { studies, criteria, keywords, projectTitle, eligibilityCriteria } = req.body;
  const results: Record<string, any> = {};

  for (const study of (studies || [])) {
    results[study.id] = evaluateStudyWithKeywords(
      study,
      criteria || {},
      keywords || {},
      projectTitle,
      'abstract',
      eligibilityCriteria
    );
  }

  return res.json(results);
});

app.post('/api/ai/screen-fulltext', async (req: Request, res: Response) => {
  const { study, criteria, keywords, projectTitle, eligibilityCriteria } = req.body || {};
  if (!study) {
    return res.status(400).json({ error: 'Study payload required' });
  }
  const result = await evaluateFullTextWithGeminiOrRules(
    study,
    criteria || {},
    keywords || {},
    projectTitle,
    eligibilityCriteria
  );
  return res.json(result);
});

app.post('/api/ai/screen-fulltext-batch', async (req: Request, res: Response) => {
  const { studies, criteria, keywords, projectTitle, eligibilityCriteria } = req.body || {};
  const list = Array.isArray(studies) ? studies : [];
  const results: Record<string, any> = {};

  // Evaluate with concurrency 4 so Gemini whole-PDF screening stays responsive
  let cursor = 0;
  const workerCount = Math.min(4, Math.max(1, list.length));
  await Promise.all(
    Array.from({ length: workerCount }, async () => {
      while (cursor < list.length) {
        const study = list[cursor++];
        if (!study?.id) continue;
        results[study.id] = await evaluateFullTextWithGeminiOrRules(
          study,
          criteria || {},
          keywords || {},
          projectTitle,
          eligibilityCriteria
        );
      }
    })
  );

  return res.json(results);
});

// 4. Expert Systematic Review 8-Step Data Extraction Endpoint (Sheet 1, Sheet 2 RoB, Sheet 4 Limitations)
app.post('/api/ai/extract-study', async (req: Request, res: Response) => {
  try {
    const { study, reviewQuestion } = req.body || {};
    if (!study) {
      return res.status(400).json({ error: 'Study payload required' });
    }

    const fullText = String(study.fullTextContent || '').trim();
    const abstractText = String(study.abstract || '').trim();
    const sourceText = fullText.length > 60 ? fullText : abstractText;
    const baseExtracted = extractStudyDataFromText(
      sourceText,
      study.title || '',
      study.year,
      study.authors || '',
      study.journal || '',
      study.doi || ''
    );
    const baseRob = buildDefaultRiskOfBiasAssessment(study, baseExtracted);
    const baseLim = buildDefaultLimitationsSynthesis(study, baseExtracted);

    const hasGenuineFullText = fullText.length >= 120;
    if (!process.env.GEMINI_API_KEY || sourceText.length < 40) {
      return res.json({
        extracted: baseExtracted,
        riskOfBiasAssessment: baseRob,
        limitationsSynthesis: baseLim,
        usedAi: false,
      });
    }

    const prompt = `You are a Super-Expert Systematic Reviewer performing PRISMA / Cochrane / JBI / GRADE data extraction.

8-STEP READING ORDER TO APPLY TO THIS MANUSCRIPT:
1. Abstract -> objective, design, population, sample size, main findings
2. Methods -> setting, participants, recruitment, inclusion/exclusion, intervention, comparator, instruments, validity/reliability, outcomes, stats, confounding
3. Table 1 -> exact mean age, age range, gender/sex distribution, baseline characteristics, group sample sizes
4. Results -> baseline results, post-intervention results, per-arm results, effect sizes (MD/SMD/RR/OR/RD/HR/r), 95% CI, p-values, attrition
5. Figures -> forest plots, CONSORT flow diagrams, meta-analysis weights
6. Discussion -> authors' conclusion, authors' reported limitations, generalizability
7. Ethics / Funding / Protocol -> funding source, conflicts of interest, registration ID (PROSPERO/NCT/ISRCTN)
8. Independent Reviewer Appraisal -> reviewer-identified limitations, risk of bias domains (${baseRob.tool}), reviewer synthesis

STRICT EXTRACTION RULES (MANDATORY):
- NEVER invent or guess data. If not reported in the provided text, write exact string "NR".
- For fields that do not apply to the study design (e.g., intervention/comparator/weight for cross-sectional, qualitative, or prevalence studies), write exact string "NA".
- MEAN AGE RULE: NEVER calculate or guess Mean Age from an age range or category (e.g. "elderly" or "18-25"). If only a range/category exists, set "meanAge": "NR" and put the range in "ageRange".
- NEVER divide Total N by 2 to guess arm sample sizes. Only fill "sampleSizeIntervention" / "sampleSizeControl" if explicitly reported.
- Meta-analysis "weight": write "NA" unless a forest-plot weight % is explicitly given in the paper.
- Split "mainFindings" (authors' results), "processInterventionDelivery" (how intervention/study was conducted), and "reviewerSynthesis" (your concise reviewer synthesis).
- Keep "authorsLimitations" strictly separate from "reviewerIdentifiedLimitations" (small sample, convenience/single-center sampling, unvalidated tool, recall bias, social desirability, confounding, short follow-up, no control group).
- RISK OF BIAS RULE: ${
      hasGenuineFullText
        ? `Full text is available. Assess all 5 domains for ${baseRob.tool} using strictly "Low risk of bias", "Some concerns", or "High risk of bias", with evidence justification and exact supporting Page/Section.`
        : `ONLY title/abstract is available (no full PDF text). You MUST set all 5 domain judgments and overallRiskOfBias to "Requires Full-Text PDF (NR)" — never judge final RoB from abstract alone.`
    }

REVIEW CONTEXT: ${reviewQuestion || 'Systematic Review'}

ARTICLE METADATA:
Study ID: ${baseExtracted.studyIdLabel}
Authors: ${study.authors || 'NR'}
Year: ${study.year || 'NR'}
Journal: ${study.journal || 'NR'}
DOI: ${study.doi || 'NR'}
Title: ${study.title || 'NR'}
Abstract: ${abstractText}

MANUSCRIPT TEXT:
${sourceText.slice(0, 85000)}

Return strict JSON matching this structure:
{
  "sheet1": {
    "country": string,
    "studyDesign": string,
    "isInterventionStudy": boolean,
    "studySetting": string,
    "studyObjective": string,
    "population": string,
    "recruitmentMethod": string,
    "totalSampleSize": string,
    "sampleSizeIntervention": string,
    "sampleSizeControl": string,
    "meanAge": string,
    "ageRange": string,
    "genderSexDistribution": string,
    "participantCharacteristics": string,
    "inclusionCriteria": string,
    "exclusionCriteria": string,
    "interventionDetails": string,
    "interventionDuration": string,
    "interventionFrequency": string,
    "interventionProvider": string,
    "comparatorDetails": string,
    "controlGroupDetails": string,
    "followUpDuration": string,
    "attrition": string,
    "outcome": string,
    "outcomeDefinition": string,
    "outcomeInstrument": string,
    "instrumentValidityReliability": string,
    "measurementTimePoint": string,
    "baselineResults": string,
    "postInterventionResults": string,
    "interventionGroupResults": string,
    "controlGroupResults": string,
    "effectSize": string,
    "effectSizeType": string,
    "confidenceInterval95": string,
    "pValue": string,
    "weight": string,
    "adjustedUnadjusted": string,
    "confoundingFactors": string,
    "mainFindings": string,
    "processInterventionDelivery": string,
    "reviewerSynthesis": string,
    "authorsConclusion": string,
    "fundingSource": string,
    "conflictOfInterest": string,
    "studyRegistrationProtocol": string,
    "authorsLimitations": string,
    "reviewerIdentifiedLimitations": string,
    "extractionLocation": string,
    "reviewerNotes": string
  },
  "sheet2": {
    "tool": string,
    "domains": [
      { "domainName": string, "judgment": "Low risk of bias" | "Some concerns" | "High risk of bias" | "Requires Full-Text PDF (NR)" | "NA", "justification": string }
    ],
    "overallRiskOfBias": "Low risk of bias" | "Some concerns" | "High risk of bias" | "Requires Full-Text PDF (NR)",
    "supportingPageParagraph": string,
    "reviewerNotes": string
  },
  "sheet4": {
    "potentialBias": string,
    "generalizability": string,
    "strengthsOfStudy": string,
    "evidenceGaps": string,
    "reviewerInterpretation": string,
    "contributionToReviewQuestion": string,
    "includedInMetaAnalysis": "Yes" | "No" | "Pending",
    "reasonNotIncludedInMetaAnalysis": string,
    "contributionToNarrativeSynthesis": string,
    "finalReviewerNotes": string
  }
}`;

    try {
      const ai = getAiClient();
      if (!ai) {
        return res.json({
          extracted: baseExtracted,
          riskOfBiasAssessment: baseRob,
          limitationsSynthesis: baseLim,
          usedAi: false,
        });
      }
      const aiRes = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: { responseMimeType: 'application/json' },
      });

      if (aiRes?.text) {
        const parsed = JSON.parse(aiRes.text.trim());
        const s1 = parsed?.sheet1 || {};
        const mergedExtracted = {
          ...baseExtracted,
          ...Object.fromEntries(
            Object.entries(s1).filter(([, v]) => typeof v === 'string' && v.trim().length > 0)
          ),
          isInterventionStudy:
            typeof s1.isInterventionStudy === 'boolean'
              ? s1.isInterventionStudy
              : baseExtracted.isInterventionStudy,
        };
        mergedExtracted.objective = mergedExtracted.studyObjective;
        mergedExtracted.participantsTotalN =
          mergedExtracted.totalSampleSize !== 'NR' ? `N = ${mergedExtracted.totalSampleSize}` : 'NR';
        mergedExtracted.totalNIntervention = mergedExtracted.sampleSizeIntervention;
        mergedExtracted.totalNControl = mergedExtracted.sampleSizeControl;
        mergedExtracted.followUpTime = mergedExtracted.followUpDuration;
        mergedExtracted.outcomeMeasure =
          mergedExtracted.outcomeInstrument !== 'NR'
            ? mergedExtracted.outcomeInstrument
            : mergedExtracted.outcome;
        mergedExtracted.effectEstimate = mergedExtracted.effectSize;
        mergedExtracted.limitations = mergedExtracted.authorsLimitations;
        mergedExtracted.countrySetting =
          mergedExtracted.country !== 'NR' ? mergedExtracted.country : mergedExtracted.studySetting;

        const s2 = parsed?.sheet2 || {};
        const aiDomains =
          Array.isArray(s2.domains) && s2.domains.length === 5
            ? s2.domains.map((d: any, i: number) => ({
                domainName: d?.domainName || baseRob.domains[i].domainName,
                judgment: hasGenuineFullText
                  ? d?.judgment || baseRob.domains[i].judgment
                  : 'Requires Full-Text PDF (NR)',
                justification: d?.justification || baseRob.domains[i].justification,
              }))
            : baseRob.domains;

        const mergedRob = {
          studyIdLabel: mergedExtracted.studyIdLabel,
          studyDesign: mergedExtracted.studyDesign,
          tool: s2.tool || baseRob.tool,
          domains: aiDomains as typeof baseRob.domains,
          overallRiskOfBias: hasGenuineFullText
            ? s2.overallRiskOfBias || baseRob.overallRiskOfBias
            : 'Requires Full-Text PDF (NR)',
          supportingPageParagraph: s2.supportingPageParagraph || baseRob.supportingPageParagraph,
          reviewerNotes: s2.reviewerNotes || baseRob.reviewerNotes,
        };

        const s4 = parsed?.sheet4 || {};
        const mergedLim = {
          ...baseLim,
          authorsReportedLimitations: mergedExtracted.authorsLimitations,
          reviewerIdentifiedLimitations: mergedExtracted.reviewerIdentifiedLimitations,
          potentialBias: s4.potentialBias || baseLim.potentialBias,
          generalizability: s4.generalizability || baseLim.generalizability,
          strengthsOfStudy: s4.strengthsOfStudy || baseLim.strengthsOfStudy,
          evidenceGaps: s4.evidenceGaps || baseLim.evidenceGaps,
          reviewerInterpretation: s4.reviewerInterpretation || baseLim.reviewerInterpretation,
          reviewerSynthesis: mergedExtracted.reviewerSynthesis,
          contributionToReviewQuestion: s4.contributionToReviewQuestion || baseLim.contributionToReviewQuestion,
          includedInMetaAnalysis:
            s4.includedInMetaAnalysis === 'Yes' || s4.includedInMetaAnalysis === 'No'
              ? s4.includedInMetaAnalysis
              : baseLim.includedInMetaAnalysis,
          reasonNotIncludedInMetaAnalysis:
            s4.reasonNotIncludedInMetaAnalysis || baseLim.reasonNotIncludedInMetaAnalysis,
          contributionToNarrativeSynthesis:
            s4.contributionToNarrativeSynthesis || baseLim.contributionToNarrativeSynthesis,
          finalReviewerNotes: s4.finalReviewerNotes || baseLim.finalReviewerNotes,
        };

        return res.json({
          extracted: mergedExtracted,
          riskOfBiasAssessment: mergedRob,
          limitationsSynthesis: mergedLim,
          usedAi: true,
        });
      }
    } catch {
      // Fall back to deterministic Section 13 extraction rules when AI key/upstream is unavailable
    }

    return res.json({
      extracted: baseExtracted,
      riskOfBiasAssessment: baseRob,
      limitationsSynthesis: baseLim,
      usedAi: false,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Expert extraction failed' });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const rootDir = path.dirname(fileURLToPath(import.meta.url));
    const distDir = path.resolve(rootDir, 'dist');
    const indexHtml = path.join(distDir, 'index.html');
    app.use(express.static(distDir));
    app.use((req: Request, res: Response, next: NextFunction) => {
      if (req.method !== 'GET' || req.path.startsWith('/api/')) {
        return next();
      }
      if (fs.existsSync(indexHtml)) {
        return res.sendFile(indexHtml);
      }
      return res.status(200).send('OK');
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Server listening on port ${port}`);
  });
}

startServer();
