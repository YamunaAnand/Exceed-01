export type UserRole = 'admin' | 'teacher' | 'student';

export interface AuthUser {
  id: number;
  memberId: string;
  name: string;
  role: UserRole;
  email: string | null;
  streakCount: number;
  longestStreak: number;
  lastSolvedDate: string | null;
  createdAt: string;
}

export interface SampleTestCase {
  input: string;
  expectedOutput: string;
}

export interface StudentProblem {
  id: number;
  slug: string;
  title: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  topic: string;
  description: string;
  starterCode: string;
  sampleCases: SampleTestCase[];
  totalTestCount: number;
  solved: boolean;
}

export interface SubmissionRecord {
  id: number;
  userId: number;
  problemId: number;
  code: string;
  status: string;
  passedTests: number;
  totalTests: number;
  executionTimeMs: number | null;
  memoryKb: number | null;
  outputLog: string | null;
  submittedAt: string;
}

export interface StreakLeaderboardEntry {
  rank: number;
  id: number;
  memberId: string;
  name: string;
  streakCount: number;
  longestStreak: number;
  lastSolvedDate: string | null;
}

export interface StudentDashboardData {
  student: AuthUser;
  progress: {
    solvedCount: number;
    totalProblems: number;
    completionPercent: number;
  };
  problems: StudentProblem[];
  recentSubmissions: SubmissionRecord[];
  streakLeaderboard: StreakLeaderboardEntry[];
}

export interface TestCaseExecutionSummary {
  index: number;
  isHidden: boolean;
  passed: boolean;
  verdict: string;
  inputPreview: string | null;
  expectedPreview: string | null;
  actualOutputPreview: string | null;
  errorOutput: string;
  timeMs: number | null;
  memoryKb: number | null;
}

export interface RunExecutionResponse {
  submission: SubmissionRecord;
  user: AuthUser;
  execution: {
    overallStatus: string;
    passedTests: number;
    totalTests: number;
    executionTimeMs: number | null;
    memoryKb: number | null;
    outputLog: string;
    caseResults: TestCaseExecutionSummary[];
  };
}

export interface TeacherStudentSubmission {
  id: number;
  problemId: number;
  problemTitle: string;
  problemDifficulty: string;
  code: string;
  status: string;
  passedTests: number;
  totalTests: number;
  executionTimeMs: number | null;
  memoryKb: number | null;
  outputLog: string | null;
  submittedAt: string;
}

export interface TeacherStudentRecord {
  id: number;
  memberId: string;
  name: string;
  streakCount: number;
  longestStreak: number;
  lastSolvedDate: string | null;
  solvedCount: number;
  totalProblems: number;
  completionPercent: number;
  totalSubmissions: number;
  lastSubmittedAt: string | null;
  submissions: TeacherStudentSubmission[];
}

export interface TeacherAnalyticsData {
  summary: {
    totalStudents: number;
    totalProblems: number;
    totalSubmissions: number;
    averageCompletion: number;
  };
  students: TeacherStudentRecord[];
}

export interface AdminTestCase {
  input: string;
  expectedOutput: string;
  isHidden: boolean;
}

export interface AdminProblem {
  id: number;
  slug: string;
  title: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  topic: string;
  description: string;
  starterCode: string;
  testCases: AdminTestCase[];
  createdAt: string;
}
