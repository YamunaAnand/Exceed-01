import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import * as dotenv from 'dotenv';
import {
  countAdmins,
  createMembersBatch,
  createProblemRecord,
  createUserRecord,
  deleteProblemById,
  deleteUserById,
  ensureStarterProblems,
  findExistingMemberIds,
  findUserById,
  findUserByMemberId,
  getProblemById,
  getStudentDashboardData,
  getTeacherAnalyticsData,
  listAllMembers,
  listAllProblemsFull,
  listUserSubmissionsForProblem,
  recordSubmissionAndUpdateStreak,
  toPublicUser,
  updateAdminCredentials,
  updateMemberPinHash,
  upsertEnvAdminUser,
  type UserRole,
} from './src/db/repository.ts';
import {
  clearSessionCookie,
  hashPinAsync,
  readSessionCookie,
  requireAuth,
  requireRole,
  setSessionCookie,
  signSessionToken,
  verifyMemberPinAsync,
  verifyPinAsync,
  verifySessionToken,
  type AuthenticatedRequest,
} from './src/server/auth.ts';
import { adminAuth } from './src/lib/firebase-admin.ts';
import { runJavaAgainstTestCases } from './src/server/judge0.ts';
import type { ProblemTestCase } from './src/db/schema.ts';
import { getRoleMismatchError } from './src/utils/roleSelection.ts';
import {
  cleanPinInput,
  envPinsMatch,
  memberIdsMatch,
  normalizeMemberId,
  parseEnvAdminConfig,
} from './src/utils/envAdmin.ts';

dotenv.config();

const PORT = Number(process.env.PORT || 3000);

function getEnvAdminConfig() {
  return parseEnvAdminConfig(process.env);
}

async function createApp() {
  const app = express();
  app.use(express.json({ limit: '512kb' }));

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Public auth status check (never leaks credentials)
  app.get('/api/auth/status', async (_req, res) => {
    try {
      const envAdmin = getEnvAdminConfig();
      const adminCount = await countAdmins();
      res.json({
        needsAdminSetup: adminCount === 0 && !envAdmin,
        envAdminConfigured: Boolean(envAdmin),
      });
    } catch (error) {
      console.error('Auth status error:', error);
      res.status(500).json({ error: 'Unable to check portal setup status.' });
    }
  });

  // Single-roundtrip session hydration + setup status check
  app.get('/api/auth/session', async (req, res) => {
    try {
      const envAdmin = getEnvAdminConfig();
      const cookieToken = readSessionCookie(req);
      const session = cookieToken ? verifySessionToken(cookieToken) : null;

      const [adminCount, user] = await Promise.all([
        countAdmins(),
        session ? findUserById(session.userId) : Promise.resolve(null),
      ]);

      const needsAdminSetup = adminCount === 0 && !envAdmin;
      if (needsAdminSetup || !user) {
        if (cookieToken) {
          clearSessionCookie(req, res);
        }
        return res.json({
          needsAdminSetup,
          envAdminConfigured: Boolean(envAdmin),
          token: null,
          user: null,
        });
      }

      const freshToken = signSessionToken(user);
      setSessionCookie(req, res, freshToken);
      return res.json({
        needsAdminSetup: false,
        envAdminConfigured: Boolean(envAdmin),
        token: freshToken,
        user,
      });
    } catch (error) {
      console.error('Auth session check error:', error);
      return res.status(500).json({
        error:
          'Unable to connect to PostgreSQL or load the users table. Verify SQL_HOST, SQL_USER, SQL_PASSWORD, SQL_DB_NAME, and push the database schema.',
      });
    }
  });

  app.post('/api/auth/logout', (req, res) => {
    if (req.headers['x-requested-with'] !== 'Exceed') {
      return res.status(403).json({ error: 'Invalid logout request header.' });
    }
    clearSessionCookie(req, res);
    return res.json({ ok: true });
  });

  // One-time initial admin claim (permanently locked once an admin exists or env admin is set)
  app.post('/api/auth/bootstrap-admin', async (req, res) => {
    try {
      const envAdmin = getEnvAdminConfig();
      const adminCount = await countAdmins();
      if (adminCount > 0 || envAdmin) {
        return res.status(403).json({
          error: 'Initial setup is locked because an administrator already exists.',
        });
      }

      const {
        memberId,
        name,
        pin,
        seedSampleCohort,
        cohortPin,
      } = req.body as {
        memberId?: string;
        name?: string;
        pin?: string;
        seedSampleCohort?: boolean;
        cohortPin?: string;
      };

      const cleanedAdminPin =
        typeof pin === 'string' ? cleanPinInput(pin) : '';
      const cleanedCohortPin =
        typeof cohortPin === 'string' ? cleanPinInput(cohortPin) : '';

      if (
        typeof memberId !== 'string' ||
        memberId.trim().length < 3 ||
        typeof name !== 'string' ||
        name.trim().length < 2 ||
        cleanedAdminPin.length < 4
      ) {
        return res.status(400).json({
          error:
            'Provide a valid Admin Member ID (min 3 chars), Name (min 2 chars), and PIN (min 4 chars).',
        });
      }

      if (seedSampleCohort && cleanedCohortPin.length < 4) {
        return res.status(400).json({
          error: 'Cohort PIN must be at least 4 characters when seeding sample members.',
        });
      }

      await ensureStarterProblems();

      const adminHash = await hashPinAsync(cleanedAdminPin);
      const adminUser = await createUserRecord({
        memberId: memberId.trim().toUpperCase(),
        name: name.trim(),
        pinHash: adminHash,
        role: 'admin',
      });

      if (seedSampleCohort && cleanedCohortPin) {
        const sharedCohortHash = await hashPinAsync(cleanedCohortPin);
        const today = new Date().toISOString().slice(0, 10);
        const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);

        await Promise.all([
          createUserRecord({
            memberId: 'TCH-101',
            name: 'Prof. Elena Vance',
            pinHash: sharedCohortHash,
            role: 'teacher',
          }),
          createUserRecord({
            memberId: 'STU-101',
            name: 'Aarav Patel',
            pinHash: sharedCohortHash,
            role: 'student',
            streakCount: 5,
            longestStreak: 7,
            lastSolvedDate: today,
          }),
          createUserRecord({
            memberId: 'STU-102',
            name: 'Maya Lin',
            pinHash: sharedCohortHash,
            role: 'student',
            streakCount: 3,
            longestStreak: 4,
            lastSolvedDate: yesterday,
          }),
          createUserRecord({
            memberId: 'STU-103',
            name: 'Julian Mercer',
            pinHash: sharedCohortHash,
            role: 'student',
            streakCount: 1,
            longestStreak: 2,
            lastSolvedDate: today,
          }),
        ]);
      }

      const token = signSessionToken(adminUser);
      setSessionCookie(req, res, token);
      res.status(201).json({ token, user: adminUser });
    } catch (error) {
      console.error('Bootstrap admin failed:', error);
      res.status(500).json({ error: 'Failed to initialize administrator account.' });
    }
  });

  // Private ID + PIN login (no public sign-up)
  app.post('/api/auth/login', async (req, res) => {
    try {
      const { memberId, pin, expectedRole } = req.body as {
        memberId?: string;
        pin?: string;
        expectedRole?: string;
      };
      if (
        typeof memberId !== 'string' ||
        !memberId.trim() ||
        typeof pin !== 'string' ||
        !pin.trim()
      ) {
        return res.status(400).json({ error: 'Member ID and PIN are required.' });
      }

      const normalizedId = normalizeMemberId(memberId);
      const trimmedPin = cleanPinInput(pin);

      const envAdmin = getEnvAdminConfig();
      if (
        envAdmin &&
        memberIdsMatch(normalizedId, envAdmin.memberId) &&
        envPinsMatch(trimmedPin, envAdmin.pin)
      ) {
        const mismatch = getRoleMismatchError('admin', expectedRole);
        if (mismatch) {
          return res.status(403).json({ error: mismatch });
        }
        const adminHash = await hashPinAsync(envAdmin.pin);
        const adminUser = await upsertEnvAdminUser({
          memberId: envAdmin.memberId,
          name: 'Portal Administrator',
          pinHash: adminHash,
        });
        const token = signSessionToken(adminUser);
        setSessionCookie(req, res, token);
        return res.json({ token, user: adminUser });
      }

      const record = await findUserByMemberId(normalizedId);
      if (!record) {
        return res.status(401).json({ error: 'Invalid Member ID or PIN.' });
      }

      const valid = await verifyMemberPinAsync(trimmedPin, record.pinHash);
      if (!valid) {
        return res.status(401).json({ error: 'Invalid Member ID or PIN.' });
      }

      const user = toPublicUser(record);
      const mismatch = getRoleMismatchError(user.role, expectedRole);
      if (mismatch) {
        return res.status(403).json({ error: mismatch });
      }

      const token = signSessionToken(user);
      setSessionCookie(req, res, token);
      return res.json({ token, user });
    } catch (error) {
      console.error('Login failed:', error);
      const message =
        error instanceof Error &&
        /Failed to (look up|synchronize|verify)/i.test(error.message)
          ? 'Database connection failed. Check SQL_HOST, SQL_USER, SQL_PASSWORD, SQL_DB_NAME and ensure schema tables exist.'
          : 'Sign-in failed. Please try again.';
      return res.status(500).json({ error: message });
    }
  });

  // Optional Google Sign-In verification for pre-invited members with linked email
  app.post('/api/auth/firebase', async (req, res) => {
    try {
      const { idToken } = req.body as { idToken?: string };
      if (typeof idToken !== 'string' || !idToken.trim()) {
        return res.status(400).json({ error: 'Missing Google ID token.' });
      }

      const decoded = await adminAuth.verifyIdToken(idToken);
      const { findUserByFirebaseIdentity } = await import('./src/db/repository.ts');
      const linked = await findUserByFirebaseIdentity(decoded.uid, decoded.email);
      if (!linked) {
        return res.status(403).json({
          error:
            'No private member account is linked to this Google email. Ask an administrator to add your ID.',
        });
      }

      const token = signSessionToken(linked);
      setSessionCookie(req, res, token);
      return res.json({ token, user: linked });
    } catch (error) {
      console.error('Firebase auth error:', error);
      return res.status(401).json({ error: 'Unable to verify Google Sign-In token.' });
    }
  });

  app.get('/api/auth/me', requireAuth, async (req: AuthenticatedRequest, res) => {
    res.json({ user: req.authUser });
  });

  // Student workspace data (progress, problems without hidden test cases, streak leaderboard)
  app.get(
    '/api/student/dashboard',
    requireAuth,
    requireRole(['student', 'teacher', 'admin']),
    async (req: AuthenticatedRequest, res) => {
      try {
        await ensureStarterProblems();
        const data = await getStudentDashboardData(req.authUser!.id);
        res.json(data);
      } catch (error) {
        console.error('Student dashboard error:', error);
        res.status(500).json({ error: 'Failed to load student workspace.' });
      }
    }
  );

  app.get(
    '/api/student/problems/:id/submissions',
    requireAuth,
    requireRole(['student', 'teacher', 'admin']),
    async (req: AuthenticatedRequest, res) => {
      try {
        const problemId = Number(req.params.id);
        if (!Number.isInteger(problemId) || problemId <= 0) {
          return res.status(400).json({ error: 'Invalid problem ID.' });
        }
        const history = await listUserSubmissionsForProblem(
          req.authUser!.id,
          problemId
        );
        return res.json({ submissions: history });
      } catch (error) {
        console.error('Submission history error:', error);
        return res.status(500).json({ error: 'Failed to fetch submission history.' });
      }
    }
  );

  // Run & Submit Java code via Judge0 / OnlineCompiler
  app.post(
    '/api/submissions/run',
    requireAuth,
    requireRole(['student', 'teacher', 'admin']),
    async (req: AuthenticatedRequest, res) => {
      try {
        const { problemId, code } = req.body as {
          problemId?: number;
          code?: string;
        };

        if (
          !Number.isInteger(problemId) ||
          !problemId ||
          problemId <= 0 ||
          typeof code !== 'string' ||
          code.trim().length === 0
        ) {
          return res
            .status(400)
            .json({ error: 'Valid problemId and Java source code are required.' });
        }

        if (code.length > 50000) {
          return res
            .status(400)
            .json({ error: 'Source code exceeds maximum 50 KB limit.' });
        }

        const problem = await getProblemById(problemId);
        if (!problem) {
          return res.status(404).json({ error: 'Problem not found.' });
        }

        const testSuite = await runJavaAgainstTestCases(code, problem.testCases);
        const saved = await recordSubmissionAndUpdateStreak({
          userId: req.authUser!.id,
          problemId: problem.id,
          code,
          status: testSuite.overallStatus,
          passedTests: testSuite.passedTests,
          totalTests: testSuite.totalTests,
          executionTimeMs: testSuite.executionTimeMs,
          memoryKb: testSuite.memoryKb,
          outputLog: testSuite.outputLog,
        });

        return res.json({
          submission: saved.submission,
          user: saved.user,
          execution: testSuite,
        });
      } catch (error) {
        console.error('Run & Submit error:', error);
        return res
          .status(500)
          .json({ error: 'Failed to execute and record Java submission.' });
      }
    }
  );

  // Teacher read-only analytics (strictly teachers + admins)
  app.get(
    '/api/teacher/analytics',
    requireAuth,
    requireRole(['teacher', 'admin']),
    async (_req: AuthenticatedRequest, res) => {
      try {
        await ensureStarterProblems();
        const analytics = await getTeacherAnalyticsData();
        res.json(analytics);
      } catch (error) {
        console.error('Teacher analytics error:', error);
        res.status(500).json({ error: 'Failed to load student analytics.' });
      }
    }
  );

  // Admin member management
  app.get(
    '/api/admin/members',
    requireAuth,
    requireRole(['admin']),
    async (_req: AuthenticatedRequest, res) => {
      try {
        const members = await listAllMembers();
        res.json({ members });
      } catch (error) {
        console.error('List members error:', error);
        res.status(500).json({ error: 'Failed to load member roster.' });
      }
    }
  );

  app.post(
    '/api/admin/members',
    requireAuth,
    requireRole(['admin']),
    async (req: AuthenticatedRequest, res) => {
      try {
        const { memberId, name, pin, role, email } = req.body as {
          memberId?: string;
          name?: string;
          pin?: string;
          role?: UserRole;
          email?: string;
        };

        const cleanedMemberPin =
          typeof pin === 'string' ? cleanPinInput(pin) : '';

        if (
          typeof memberId !== 'string' ||
          normalizeMemberId(memberId).length < 3 ||
          typeof name !== 'string' ||
          name.trim().length < 2 ||
          cleanedMemberPin.length < 4 ||
          (role !== 'student' && role !== 'teacher')
        ) {
          return res.status(400).json({
            error:
              'Valid Member ID (min 3 chars), Name, PIN (min 4 chars), and Role (student or teacher) are required.',
          });
        }

        const normalizedMemberId = normalizeMemberId(memberId);
        const existing = await findUserByMemberId(normalizedMemberId);
        if (existing) {
          return res
            .status(409)
            .json({ error: `Member ID "${existing.memberId}" already exists.` });
        }

        const pinHash = await hashPinAsync(cleanedMemberPin);
        const created = await createUserRecord({
          memberId: normalizedMemberId,
          name,
          pinHash,
          role,
          email: typeof email === 'string' && email.trim() ? email.trim() : null,
        });

        return res.status(201).json({ member: created });
      } catch (error) {
        console.error('Create member error:', error);
        return res.status(500).json({ error: 'Failed to add member ID.' });
      }
    }
  );

  app.post(
    '/api/admin/members/batch',
    requireAuth,
    requireRole(['admin']),
    async (req: AuthenticatedRequest, res) => {
      try {
        const { members } = req.body as {
          members?: Array<{
            memberId?: string;
            name?: string;
            pin?: string;
            role?: UserRole;
            email?: string;
          }>;
        };

        if (!Array.isArray(members) || members.length === 0 || members.length > 50) {
          return res.status(400).json({
            error: 'Provide between 1 and 50 member records in a batch.',
          });
        }

        const seenIds = new Set<string>();
        const normalizedEntries: Array<{
          memberId: string;
          name: string;
          pin: string;
          role: 'student' | 'teacher';
          email?: string | null;
        }> = [];

        for (let i = 0; i < members.length; i += 1) {
          const item = members[i];
          const memberId =
            typeof item?.memberId === 'string'
              ? normalizeMemberId(item.memberId)
              : '';
          const name = typeof item?.name === 'string' ? item.name.trim() : '';
          const pin = typeof item?.pin === 'string' ? cleanPinInput(item.pin) : '';
          const role = item?.role;

          if (
            memberId.length < 3 ||
            name.length < 2 ||
            pin.length < 4 ||
            (role !== 'student' && role !== 'teacher')
          ) {
            return res.status(400).json({
              error: `Entry #${i + 1} has an invalid Member ID, Name, PIN, or Role.`,
            });
          }

          if (seenIds.has(memberId)) {
            return res.status(400).json({
              error: `Duplicate Member ID "${memberId}" in batch payload.`,
            });
          }
          seenIds.add(memberId);

          normalizedEntries.push({
            memberId,
            name,
            pin,
            role,
            email:
              typeof item?.email === 'string' && item.email.trim()
                ? item.email.trim()
                : null,
          });
        }

        const existingIds = await findExistingMemberIds(
          normalizedEntries.map((entry) => entry.memberId)
        );
        if (existingIds.length > 0) {
          return res.status(409).json({
            error: `Member ID(s) already exist: ${existingIds.join(', ')}`,
          });
        }

        const hashedEntries = await Promise.all(
          normalizedEntries.map(async (entry) => ({
            memberId: entry.memberId,
            name: entry.name,
            pinHash: await hashPinAsync(entry.pin),
            role: entry.role,
            email: entry.email,
          }))
        );

        const created = await createMembersBatch(hashedEntries);
        return res.status(201).json({ members: created });
      } catch (error) {
        console.error('Batch create members error:', error);
        return res.status(500).json({ error: 'Failed to generate member IDs.' });
      }
    }
  );

  app.patch(
    '/api/admin/members/:id/pin',
    requireAuth,
    requireRole(['admin']),
    async (req: AuthenticatedRequest, res) => {
      try {
        const targetId = Number(req.params.id);
        if (!Number.isInteger(targetId) || targetId <= 0) {
          return res.status(400).json({ error: 'Invalid member ID.' });
        }

        const { pin } = req.body as { pin?: string };
        const cleanedPin = typeof pin === 'string' ? cleanPinInput(pin) : '';
        if (cleanedPin.length < 4) {
          return res
            .status(400)
            .json({ error: 'New PIN must be at least 4 characters.' });
        }

        const targetUser = await findUserById(targetId);
        if (!targetUser) {
          return res.status(404).json({ error: 'Member not found.' });
        }
        if (targetUser.role === 'admin') {
          return res.status(403).json({
            error: 'Administrator PINs cannot be reset via roster controls.',
          });
        }

        const pinHash = await hashPinAsync(cleanedPin);
        const updated = await updateMemberPinHash(targetId, pinHash);
        if (!updated) {
          return res.status(404).json({ error: 'Member not found.' });
        }
        return res.json({ member: updated });
      } catch (error) {
        console.error('Reset member PIN error:', error);
        return res.status(500).json({ error: 'Failed to reset member PIN.' });
      }
    }
  );

  app.delete(
    '/api/admin/members/:id',
    requireAuth,
    requireRole(['admin']),
    async (req: AuthenticatedRequest, res) => {
      try {
        const targetId = Number(req.params.id);
        if (!Number.isInteger(targetId) || targetId <= 0) {
          return res.status(400).json({ error: 'Invalid member ID.' });
        }
        if (targetId === req.authUser!.id) {
          return res
            .status(400)
            .json({ error: 'You cannot delete your own active administrator account.' });
        }

        const targetUser = await findUserById(targetId);
        if (!targetUser) {
          return res.status(404).json({ error: 'Member not found.' });
        }
        if (targetUser.role === 'admin') {
          return res
            .status(403)
            .json({ error: 'Administrator accounts cannot be removed via roster delete.' });
        }

        await deleteUserById(targetId);
        return res.json({ deleted: true, id: targetId });
      } catch (error) {
        console.error('Delete member error:', error);
        return res.status(500).json({ error: 'Failed to remove member.' });
      }
    }
  );

  app.patch(
    '/api/admin/account',
    requireAuth,
    requireRole(['admin']),
    async (req: AuthenticatedRequest, res) => {
      try {
        const { memberId, name, pin } = req.body as {
          memberId?: string;
          name?: string;
          pin?: string;
        };

        const normalizedId =
          typeof memberId === 'string' ? normalizeMemberId(memberId) : '';
        if (normalizedId.length < 3) {
          return res.status(400).json({
            error: 'Admin Member ID must be at least 3 characters.',
          });
        }

        if (typeof name === 'string' && name.trim().length > 0 && name.trim().length < 2) {
          return res.status(400).json({
            error: 'Administrator name must be at least 2 characters.',
          });
        }

        let nextPinHash: string | undefined;
        if (typeof pin === 'string' && pin.trim().length > 0) {
          const cleanedPin = cleanPinInput(pin);
          if (cleanedPin.length < 4) {
            return res.status(400).json({
              error: 'Admin PIN must be at least 4 characters.',
            });
          }
          nextPinHash = await hashPinAsync(cleanedPin);
        }

        const result = await updateAdminCredentials({
          id: req.authUser!.id,
          memberId: normalizedId,
          name: typeof name === 'string' && name.trim() ? name.trim() : undefined,
          pinHash: nextPinHash,
        });

        if (result.status === 'not_found') {
          return res.status(404).json({ error: 'Administrator account not found.' });
        }
        if (result.status === 'conflict') {
          return res.status(409).json({
            error: `Member ID "${result.existingMemberId}" is already assigned to another member.`,
          });
        }

        const freshToken = signSessionToken(result.user);
        setSessionCookie(req, res, freshToken);
        return res.json({ token: freshToken, user: result.user });
      } catch (error) {
        console.error('Update admin credentials error:', error);
        return res.status(500).json({
          error: 'Failed to reset Admin Member ID.',
        });
      }
    }
  );

  // Admin problem authoring
  app.get(
    '/api/admin/problems',
    requireAuth,
    requireRole(['admin']),
    async (_req: AuthenticatedRequest, res) => {
      try {
        await ensureStarterProblems();
        const all = await listAllProblemsFull();
        res.json({ problems: all });
      } catch (error) {
        console.error('List admin problems error:', error);
        res.status(500).json({ error: 'Failed to load problem bank.' });
      }
    }
  );

  app.post(
    '/api/admin/problems',
    requireAuth,
    requireRole(['admin']),
    async (req: AuthenticatedRequest, res) => {
      try {
        const {
          title,
          difficulty,
          topic,
          description,
          starterCode,
          testCases,
        } = req.body as {
          title?: string;
          difficulty?: string;
          topic?: string;
          description?: string;
          starterCode?: string;
          testCases?: ProblemTestCase[];
        };

        if (
          typeof title !== 'string' ||
          title.trim().length < 3 ||
          (difficulty !== 'Easy' && difficulty !== 'Medium' && difficulty !== 'Hard') ||
          typeof topic !== 'string' ||
          topic.trim().length < 2 ||
          typeof description !== 'string' ||
          description.trim().length < 10 ||
          typeof starterCode !== 'string' ||
          !starterCode.includes('class Main') ||
          !Array.isArray(testCases) ||
          testCases.length === 0
        ) {
          return res.status(400).json({
            error:
              'Provide title, difficulty, topic, description, Java starterCode (containing class Main), and at least 1 test case.',
          });
        }

        const sanitizedCases: ProblemTestCase[] = [];
        for (const tc of testCases) {
          if (
            typeof tc?.input !== 'string' ||
            typeof tc?.expectedOutput !== 'string'
          ) {
            return res.status(400).json({
              error: 'Every test case must include string input and expectedOutput.',
            });
          }
          sanitizedCases.push({
            input: tc.input,
            expectedOutput: tc.expectedOutput,
            isHidden: Boolean(tc.isHidden),
          });
        }

        const created = await createProblemRecord({
          title,
          difficulty,
          topic,
          description,
          starterCode,
          testCases: sanitizedCases,
          createdBy: req.authUser!.id,
        });

        return res.status(201).json({ problem: created });
      } catch (error) {
        console.error('Create problem error:', error);
        return res.status(500).json({ error: 'Failed to create Java problem.' });
      }
    }
  );

  app.delete(
    '/api/admin/problems/:id',
    requireAuth,
    requireRole(['admin']),
    async (req: AuthenticatedRequest, res) => {
      try {
        const problemId = Number(req.params.id);
        if (!Number.isInteger(problemId) || problemId <= 0) {
          return res.status(400).json({ error: 'Invalid problem ID.' });
        }
        const removed = await deleteProblemById(problemId);
        if (!removed) {
          return res.status(404).json({ error: 'Problem not found.' });
        }
        return res.json({ deleted: true, id: problemId });
      } catch (error) {
        console.error('Delete problem error:', error);
        return res.status(500).json({ error: 'Failed to delete problem.' });
      }
    }
  );

  // Vite dev middleware or production static build
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Production build not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Exceed server listening on http://localhost:${PORT}`);
  });
}

createApp().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
