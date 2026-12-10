import { desc, eq, inArray, sql } from 'drizzle-orm';
import { db } from './index.ts';
import { INITIAL_JAVA_PROBLEMS } from './seedProblems.ts';
import {
  problems,
  submissions,
  users,
  type ProblemTestCase,
} from './schema.ts';
import {
  calculateCompletionPercent,
  calculateUpdatedStreak,
  getUtcDateString,
  sortLeaderboardByStreak,
} from '../utils/streak.ts';
import {
  getMemberIdLookupCandidates,
  memberIdsMatch,
  normalizeMemberId,
} from '../utils/envAdmin.ts';

export type UserRole = 'admin' | 'teacher' | 'student';

export interface PublicUser {
  id: number;
  memberId: string;
  name: string;
  role: UserRole;
  email: string | null;
  streakCount: number;
  longestStreak: number;
  lastSolvedDate: string | null;
  createdAt: Date;
}

export function toPublicUser(row: typeof users.$inferSelect): PublicUser {
  return {
    id: row.id,
    memberId: row.memberId,
    name: row.name,
    role: row.role as UserRole,
    email: row.email,
    streakCount: row.streakCount,
    longestStreak: row.longestStreak,
    lastSolvedDate: row.lastSolvedDate,
    createdAt: row.createdAt,
  };
}

let starterProblemsEnsured = false;
let starterProblemsPromise: Promise<void> | null = null;

export async function countAdmins(): Promise<number> {
  try {
    const rows = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(users)
      .where(eq(users.role, 'admin'));
    return rows[0]?.count ?? 0;
  } catch (error) {
    console.error('Database query failed (countAdmins):', error);
    throw new Error('Failed to verify academy setup status.', { cause: error });
  }
}

export async function ensureStarterProblems(): Promise<void> {
  if (starterProblemsEnsured) {
    return;
  }
  if (starterProblemsPromise) {
    return starterProblemsPromise;
  }

  starterProblemsPromise = (async () => {
    try {
      const existing = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(problems);
      if ((existing[0]?.count ?? 0) === 0) {
        for (const item of INITIAL_JAVA_PROBLEMS) {
          await db
            .insert(problems)
            .values({
              slug: item.slug,
              title: item.title,
              difficulty: item.difficulty,
              topic: item.topic,
              description: item.description,
              starterCode: item.starterCode,
              testCases: item.testCases,
            })
            .onConflictDoNothing({ target: problems.slug });
        }
      }
      starterProblemsEnsured = true;
    } catch (error) {
      console.error('Database query failed (ensureStarterProblems):', error);
      throw new Error('Failed to initialize Java problem bank.', { cause: error });
    } finally {
      starterProblemsPromise = null;
    }
  })();

  return starterProblemsPromise;
}

export async function findUserByMemberId(memberId: string) {
  try {
    const candidates = getMemberIdLookupCandidates(memberId);
    if (candidates.length === 0) {
      return null;
    }
    const rows =
      candidates.length === 1
        ? await db
            .select()
            .from(users)
            .where(eq(users.memberId, candidates[0]))
            .limit(1)
        : await db
            .select()
            .from(users)
            .where(inArray(users.memberId, candidates))
            .limit(1);
    if (rows[0]) {
      return rows[0];
    }

    // Fallback for hyphen/separator variants (e.g. "admtest" matching "ADM-TEST")
    const allUsers = await db.select().from(users);
    return (
      allUsers.find((user) => memberIdsMatch(user.memberId, memberId)) ?? null
    );
  } catch (error) {
    console.error('Database query failed (findUserByMemberId):', error);
    throw new Error('Failed to look up member account.', { cause: error });
  }
}

export async function findUserById(id: number): Promise<PublicUser | null> {
  try {
    const rows = await db.select().from(users).where(eq(users.id, id)).limit(1);
    return rows[0] ? toPublicUser(rows[0]) : null;
  } catch (error) {
    console.error('Database query failed (findUserById):', error);
    throw new Error('Failed to load user profile.', { cause: error });
  }
}

export async function findUserByFirebaseIdentity(
  firebaseUid: string,
  email?: string
): Promise<PublicUser | null> {
  try {
    const byUid = await db
      .select()
      .from(users)
      .where(eq(users.firebaseUid, firebaseUid))
      .limit(1);
    if (byUid[0]) {
      return toPublicUser(byUid[0]);
    }
    if (email) {
      const byEmail = await db
        .select()
        .from(users)
        .where(eq(users.email, email.toLowerCase()))
        .limit(1);
      if (byEmail[0]) {
        const updated = await db
          .update(users)
          .set({ firebaseUid })
          .where(eq(users.id, byEmail[0].id))
          .returning();
        return toPublicUser(updated[0]);
      }
    }
    return null;
  } catch (error) {
    console.error('Database query failed (findUserByFirebaseIdentity):', error);
    throw new Error('Failed to verify linked Google account.', { cause: error });
  }
}

export async function createUserRecord(input: {
  memberId: string;
  name: string;
  pinHash: string;
  role: UserRole;
  email?: string | null;
  streakCount?: number;
  longestStreak?: number;
  lastSolvedDate?: string | null;
}): Promise<PublicUser> {
  try {
    const normalizedId = normalizeMemberId(input.memberId);
    const rows = await db
      .insert(users)
      .values({
        memberId: normalizedId,
        name: input.name.trim(),
        pinHash: input.pinHash,
        role: input.role,
        email: input.email ? input.email.trim().toLowerCase() : null,
        streakCount: input.streakCount ?? 0,
        longestStreak: input.longestStreak ?? 0,
        lastSolvedDate: input.lastSolvedDate ?? null,
      })
      .returning();
    return toPublicUser(rows[0]);
  } catch (error) {
    console.error('Database query failed (createUserRecord):', error);
    throw new Error('Failed to create member record.', { cause: error });
  }
}

export async function upsertEnvAdminUser(input: {
  memberId: string;
  name: string;
  pinHash: string;
}): Promise<PublicUser> {
  try {
    const normalizedId = normalizeMemberId(input.memberId);
    const rows = await db
      .insert(users)
      .values({
        memberId: normalizedId,
        name: input.name,
        pinHash: input.pinHash,
        role: 'admin',
      })
      .onConflictDoUpdate({
        target: users.memberId,
        set: {
          pinHash: input.pinHash,
          role: 'admin',
        },
      })
      .returning();
    return toPublicUser(rows[0]);
  } catch (error) {
    console.error('Database query failed (upsertEnvAdminUser):', error);
    throw new Error('Failed to synchronize admin account.', { cause: error });
  }
}

export async function deleteUserById(id: number): Promise<boolean> {
  try {
    const deleted = await db
      .delete(users)
      .where(eq(users.id, id))
      .returning({ id: users.id });
    return deleted.length > 0;
  } catch (error) {
    console.error('Database query failed (deleteUserById):', error);
    throw new Error('Failed to remove member.', { cause: error });
  }
}

export async function findExistingMemberIds(
  memberIds: string[]
): Promise<string[]> {
  const normalized = Array.from(
    new Set(memberIds.map((id) => normalizeMemberId(id)).filter(Boolean))
  );
  if (normalized.length === 0) {
    return [];
  }
  try {
    const rows = await db
      .select({ memberId: users.memberId })
      .from(users)
      .where(inArray(users.memberId, normalized));
    return rows.map((row) => row.memberId);
  } catch (error) {
    console.error('Database query failed (findExistingMemberIds):', error);
    throw new Error('Failed to validate member IDs.', { cause: error });
  }
}

export async function createMembersBatch(
  entries: Array<{
    memberId: string;
    name: string;
    pinHash: string;
    role: UserRole;
    email?: string | null;
  }>
): Promise<PublicUser[]> {
  if (entries.length === 0) {
    return [];
  }
  try {
    const inserted = await db.transaction(async (tx) => {
      const rows = await tx
        .insert(users)
        .values(
          entries.map((entry) => ({
            memberId: normalizeMemberId(entry.memberId),
            name: entry.name.trim(),
            pinHash: entry.pinHash,
            role: entry.role,
            email: entry.email ? entry.email.trim().toLowerCase() : null,
          }))
        )
        .returning();
      return rows;
    });
    return inserted.map(toPublicUser);
  } catch (error) {
    console.error('Database query failed (createMembersBatch):', error);
    throw new Error('Failed to create batch member records.', { cause: error });
  }
}

export async function updateMemberPinHash(
  id: number,
  pinHash: string
): Promise<PublicUser | null> {
  try {
    const updated = await db
      .update(users)
      .set({ pinHash })
      .where(eq(users.id, id))
      .returning();
    return updated[0] ? toPublicUser(updated[0]) : null;
  } catch (error) {
    console.error('Database query failed (updateMemberPinHash):', error);
    throw new Error('Failed to update member PIN.', { cause: error });
  }
}

export async function updateAdminCredentials(input: {
  id: number;
  memberId: string;
  name?: string;
  pinHash?: string;
}): Promise<
  { status: 'updated'; user: PublicUser } | { status: 'not_found' } | { status: 'conflict'; existingMemberId: string }
> {
  try {
    const normalizedId = normalizeMemberId(input.memberId);
    const allUsers = await db.select().from(users);
    const target = allUsers.find(
      (row) => row.id === input.id && row.role === 'admin'
    );
    if (!target) {
      return { status: 'not_found' };
    }

    const conflict = allUsers.find(
      (row) => row.id !== input.id && memberIdsMatch(row.memberId, normalizedId)
    );
    if (conflict) {
      return { status: 'conflict', existingMemberId: conflict.memberId };
    }

    const patch: { memberId: string; name?: string; pinHash?: string } = {
      memberId: normalizedId,
    };
    if (typeof input.name === 'string' && input.name.trim().length >= 2) {
      patch.name = input.name.trim();
    }
    if (typeof input.pinHash === 'string' && input.pinHash.length > 0) {
      patch.pinHash = input.pinHash;
    }

    const updated = await db
      .update(users)
      .set(patch)
      .where(eq(users.id, input.id))
      .returning();

    if (!updated[0]) {
      return { status: 'not_found' };
    }
    return { status: 'updated', user: toPublicUser(updated[0]) };
  } catch (error) {
    console.error('Database query failed (updateAdminCredentials):', error);
    throw new Error('Failed to update administrator credentials.', {
      cause: error,
    });
  }
}

export async function listAllMembers(): Promise<PublicUser[]> {
  try {
    const rows = await db.select().from(users).orderBy(users.role, users.memberId);
    return rows.map(toPublicUser);
  } catch (error) {
    console.error('Database query failed (listAllMembers):', error);
    throw new Error('Failed to fetch member directory.', { cause: error });
  }
}

export async function listAllProblemsFull() {
  try {
    return await db.select().from(problems).orderBy(problems.id);
  } catch (error) {
    console.error('Database query failed (listAllProblemsFull):', error);
    throw new Error('Failed to load problems.', { cause: error });
  }
}

export async function getProblemById(problemId: number) {
  try {
    const rows = await db
      .select()
      .from(problems)
      .where(eq(problems.id, problemId))
      .limit(1);
    return rows[0] ?? null;
  } catch (error) {
    console.error('Database query failed (getProblemById):', error);
    throw new Error('Failed to load problem details.', { cause: error });
  }
}

export async function createProblemRecord(input: {
  title: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  topic: string;
  description: string;
  starterCode: string;
  testCases: ProblemTestCase[];
  createdBy: number | null;
}) {
  try {
    const baseSlug = input.title
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
    const uniqueSlug = `${baseSlug || 'java-problem'}-${Date.now().toString(36)}`;
    const rows = await db
      .insert(problems)
      .values({
        slug: uniqueSlug,
        title: input.title.trim(),
        difficulty: input.difficulty,
        topic: input.topic.trim(),
        description: input.description.trim(),
        starterCode: input.starterCode,
        testCases: input.testCases,
        createdBy: input.createdBy,
      })
      .returning();
    return rows[0];
  } catch (error) {
    console.error('Database query failed (createProblemRecord):', error);
    throw new Error('Failed to create Java problem.', { cause: error });
  }
}

export async function deleteProblemById(problemId: number): Promise<boolean> {
  try {
    const deleted = await db
      .delete(problems)
      .where(eq(problems.id, problemId))
      .returning({ id: problems.id });
    return deleted.length > 0;
  } catch (error) {
    console.error('Database query failed (deleteProblemById):', error);
    throw new Error('Failed to delete problem.', { cause: error });
  }
}

export async function getStudentDashboardData(userId: number) {
  try {
    const [student, allProblems, userSubmissions, allStudents] = await Promise.all([
      findUserById(userId),
      db.select().from(problems).orderBy(problems.id),
      db
        .select()
        .from(submissions)
        .where(eq(submissions.userId, userId))
        .orderBy(desc(submissions.submittedAt)),
      db.select().from(users).where(eq(users.role, 'student')),
    ]);

    if (!student) {
      throw new Error('Student record not found.');
    }

    const solvedProblemIds = Array.from(
      new Set(
        userSubmissions
          .filter((s) => s.status === 'Accepted')
          .map((s) => s.problemId)
      )
    );

    const visibleProblems = allProblems.map((problem) => ({
      id: problem.id,
      slug: problem.slug,
      title: problem.title,
      difficulty: problem.difficulty as 'Easy' | 'Medium' | 'Hard',
      topic: problem.topic,
      description: problem.description,
      starterCode: problem.starterCode,
      sampleCases: problem.testCases
        .filter((tc) => !tc.isHidden)
        .map((tc) => ({
          input: tc.input,
          expectedOutput: tc.expectedOutput,
        })),
      totalTestCount: problem.testCases.length,
      solved: solvedProblemIds.includes(problem.id),
    }));

    const streakLeaderboard = sortLeaderboardByStreak(
      allStudents.map((s) => ({
        id: s.id,
        memberId: s.memberId,
        name: s.name,
        streakCount: s.streakCount,
        longestStreak: s.longestStreak,
        lastSolvedDate: s.lastSolvedDate,
      }))
    );

    const solvedCount = solvedProblemIds.length;
    const totalProblems = allProblems.length;

    return {
      student,
      progress: {
        solvedCount,
        totalProblems,
        completionPercent: calculateCompletionPercent(solvedCount, totalProblems),
      },
      problems: visibleProblems,
      recentSubmissions: userSubmissions.slice(0, 20),
      streakLeaderboard,
    };
  } catch (error) {
    console.error('Database query failed (getStudentDashboardData):', error);
    throw new Error('Failed to load student dashboard.', { cause: error });
  }
}

export async function listUserSubmissionsForProblem(
  userId: number,
  problemId: number
) {
  try {
    const rows = await db
      .select()
      .from(submissions)
      .where(eq(submissions.userId, userId))
      .orderBy(desc(submissions.submittedAt));
    return rows.filter((row) => row.problemId === problemId).slice(0, 15);
  } catch (error) {
    console.error('Database query failed (listUserSubmissionsForProblem):', error);
    throw new Error('Failed to load submission history.', { cause: error });
  }
}

export async function recordSubmissionAndUpdateStreak(input: {
  userId: number;
  problemId: number;
  code: string;
  status: string;
  passedTests: number;
  totalTests: number;
  executionTimeMs: number | null;
  memoryKb: number | null;
  outputLog: string;
}) {
  try {
    const inserted = await db
      .insert(submissions)
      .values({
        userId: input.userId,
        problemId: input.problemId,
        code: input.code,
        status: input.status,
        passedTests: input.passedTests,
        totalTests: input.totalTests,
        executionTimeMs: input.executionTimeMs,
        memoryKb: input.memoryKb,
        outputLog: input.outputLog,
      })
      .returning();

    let updatedUser: PublicUser | null = null;
    if (input.status === 'Accepted') {
      const currentRows = await db
        .select()
        .from(users)
        .where(eq(users.id, input.userId))
        .limit(1);

      const currentUser = currentRows[0];
      if (currentUser) {
        const nextStreak = calculateUpdatedStreak({
          currentStreak: currentUser.streakCount,
          longestStreak: currentUser.longestStreak,
          lastSolvedDate: currentUser.lastSolvedDate,
          todayDate: getUtcDateString(),
        });

        const updatedRows = await db
          .update(users)
          .set({
            streakCount: nextStreak.streakCount,
            longestStreak: nextStreak.longestStreak,
            lastSolvedDate: nextStreak.lastSolvedDate,
          })
          .where(eq(users.id, input.userId))
          .returning();

        updatedUser = updatedRows[0] ? toPublicUser(updatedRows[0]) : null;
      }
    } else {
      updatedUser = await findUserById(input.userId);
    }

    return {
      submission: inserted[0],
      user: updatedUser,
    };
  } catch (error) {
    console.error('Database query failed (recordSubmissionAndUpdateStreak):', error);
    throw new Error('Failed to save submission result.', { cause: error });
  }
}

export async function getTeacherAnalyticsData() {
  try {
    const [students, allProblems] = await Promise.all([
      db
        .select()
        .from(users)
        .where(eq(users.role, 'student'))
        .orderBy(users.memberId),
      db.select().from(problems).orderBy(problems.id),
    ]);

    const studentIds = students.map((s) => s.id);
    const allSubmissions =
      studentIds.length > 0
        ? await db
            .select()
            .from(submissions)
            .where(inArray(submissions.userId, studentIds))
            .orderBy(desc(submissions.submittedAt))
        : [];

    const problemMap = new Map(allProblems.map((p) => [p.id, p]));
    const totalProblems = allProblems.length;

    const studentAnalytics = students.map((student) => {
      const studentSubs = allSubmissions.filter((s) => s.userId === student.id);
      const solvedIds = new Set(
        studentSubs.filter((s) => s.status === 'Accepted').map((s) => s.problemId)
      );
      const solvedCount = solvedIds.size;
      const completionPercent = calculateCompletionPercent(
        solvedCount,
        totalProblems
      );

      return {
        id: student.id,
        memberId: student.memberId,
        name: student.name,
        streakCount: student.streakCount,
        longestStreak: student.longestStreak,
        lastSolvedDate: student.lastSolvedDate,
        solvedCount,
        totalProblems,
        completionPercent,
        totalSubmissions: studentSubs.length,
        lastSubmittedAt: studentSubs[0]?.submittedAt ?? null,
        submissions: studentSubs.slice(0, 30).map((sub) => ({
          id: sub.id,
          problemId: sub.problemId,
          problemTitle: problemMap.get(sub.problemId)?.title ?? 'Deleted Problem',
          problemDifficulty: problemMap.get(sub.problemId)?.difficulty ?? 'Easy',
          code: sub.code,
          status: sub.status,
          passedTests: sub.passedTests,
          totalTests: sub.totalTests,
          executionTimeMs: sub.executionTimeMs,
          memoryKb: sub.memoryKb,
          outputLog: sub.outputLog,
          submittedAt: sub.submittedAt,
        })),
      };
    });

    const averageCompletion =
      studentAnalytics.length > 0
        ? Math.round(
            studentAnalytics.reduce((acc, s) => acc + s.completionPercent, 0) /
              studentAnalytics.length
          )
        : 0;

    return {
      summary: {
        totalStudents: studentAnalytics.length,
        totalProblems,
        totalSubmissions: allSubmissions.length,
        averageCompletion,
      },
      students: studentAnalytics,
    };
  } catch (error) {
    console.error('Database query failed (getTeacherAnalyticsData):', error);
    throw new Error('Failed to load teacher analytics.', { cause: error });
  }
}
