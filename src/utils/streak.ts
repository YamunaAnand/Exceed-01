export interface StreakInput {
  currentStreak: number;
  longestStreak: number;
  lastSolvedDate: string | null;
  todayDate: string; // YYYY-MM-DD (UTC)
}

export interface StreakResult {
  streakCount: number;
  longestStreak: number;
  lastSolvedDate: string;
}

export function getUtcDateString(date: Date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

export function getPreviousUtcDateString(todayDate: string): string {
  const [year, month, day] = todayDate.split('-').map(Number);
  const utc = new Date(Date.UTC(year, month - 1, day));
  utc.setUTCDate(utc.getUTCDate() - 1);
  return utc.toISOString().slice(0, 10);
}

export function calculateUpdatedStreak(input: StreakInput): StreakResult {
  const { currentStreak, longestStreak, lastSolvedDate, todayDate } = input;

  if (lastSolvedDate === todayDate) {
    const maintained = Math.max(currentStreak, 1);
    return {
      streakCount: maintained,
      longestStreak: Math.max(longestStreak, maintained),
      lastSolvedDate: todayDate,
    };
  }

  const yesterdayDate = getPreviousUtcDateString(todayDate);
  const nextStreak = lastSolvedDate === yesterdayDate ? currentStreak + 1 : 1;

  return {
    streakCount: nextStreak,
    longestStreak: Math.max(longestStreak, nextStreak),
    lastSolvedDate: todayDate,
  };
}

export interface LeaderboardStudent {
  id: number;
  memberId: string;
  name: string;
  streakCount: number;
  longestStreak: number;
  lastSolvedDate: string | null;
}

export interface RankedLeaderboardEntry extends LeaderboardStudent {
  rank: number;
}

/**
 * Ranks students strictly from highest to lowest current daily streak.
 * Ties break by longest streak, then alphabetically by name and memberId.
 */
export function sortLeaderboardByStreak(
  students: LeaderboardStudent[]
): RankedLeaderboardEntry[] {
  const sorted = [...students].sort((a, b) => {
    if (b.streakCount !== a.streakCount) {
      return b.streakCount - a.streakCount;
    }
    if (b.longestStreak !== a.longestStreak) {
      return b.longestStreak - a.longestStreak;
    }
    const nameDiff = a.name.localeCompare(b.name);
    if (nameDiff !== 0) {
      return nameDiff;
    }
    return a.memberId.localeCompare(b.memberId);
  });

  return sorted.map((student, index) => ({
    ...student,
    rank: index + 1,
  }));
}

export function calculateCompletionPercent(
  solvedCount: number,
  totalProblems: number
): number {
  if (totalProblems <= 0 || solvedCount <= 0) {
    return 0;
  }
  return Math.min(100, Math.round((solvedCount / totalProblems) * 100));
}
