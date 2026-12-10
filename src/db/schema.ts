import { relations } from 'drizzle-orm';
import { integer, jsonb, pgTable, serial, text, timestamp } from 'drizzle-orm/pg-core';

export interface ProblemTestCase {
  input: string;
  expectedOutput: string;
  isHidden: boolean;
}

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  memberId: text('member_id').notNull().unique(),
  name: text('name').notNull(),
  pinHash: text('pin_hash').notNull(),
  role: text('role').notNull(), // 'admin' | 'teacher' | 'student'
  firebaseUid: text('firebase_uid').unique(),
  email: text('email'),
  streakCount: integer('streak_count').notNull().default(0),
  longestStreak: integer('longest_streak').notNull().default(0),
  lastSolvedDate: text('last_solved_date'), // YYYY-MM-DD (UTC)
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const problems = pgTable('problems', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  title: text('title').notNull(),
  difficulty: text('difficulty').notNull(), // 'Easy' | 'Medium' | 'Hard'
  topic: text('topic').notNull(),
  description: text('description').notNull(),
  starterCode: text('starter_code').notNull(),
  testCases: jsonb('test_cases').$type<ProblemTestCase[]>().notNull(),
  createdBy: integer('created_by').references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const submissions = pgTable('submissions', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  problemId: integer('problem_id')
    .references(() => problems.id, { onDelete: 'cascade' })
    .notNull(),
  code: text('code').notNull(),
  status: text('status').notNull(),
  passedTests: integer('passed_tests').notNull().default(0),
  totalTests: integer('total_tests').notNull().default(0),
  executionTimeMs: integer('execution_time_ms'),
  memoryKb: integer('memory_kb'),
  outputLog: text('output_log'),
  submittedAt: timestamp('submitted_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ many }) => ({
  submissions: many(submissions),
  problemsCreated: many(problems),
}));

export const problemsRelations = relations(problems, ({ one, many }) => ({
  author: one(users, {
    fields: [problems.createdBy],
    references: [users.id],
  }),
  submissions: many(submissions),
}));

export const submissionsRelations = relations(submissions, ({ one }) => ({
  user: one(users, {
    fields: [submissions.userId],
    references: [users.id],
  }),
  problem: one(problems, {
    fields: [submissions.problemId],
    references: [problems.id],
  }),
}));
