import { Flame, Trophy } from 'lucide-react';
import type { StreakLeaderboardEntry } from '../types';

interface StreakLeaderboardProps {
  entries: StreakLeaderboardEntry[];
  currentUserId: number;
}

export function StreakLeaderboard({
  entries,
  currentUserId,
}: StreakLeaderboardProps) {
  return (
    <section
      aria-label="Daily Streak Leaderboard"
      className="cosmic-panel rounded-xl p-5"
    >
      <div className="flex items-start justify-between gap-4 border-b border-slate-800/80 pb-4">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-100">
            Daily Streak Leaderboard
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Ranked highest to lowest active daily coding streak
          </p>
        </div>
        <Trophy className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
      </div>

      {entries.length === 0 ? (
        <p className="py-8 text-center text-xs text-slate-400">
          No students are enrolled yet.
        </p>
      ) : (
        <ol className="mt-3 divide-y divide-slate-800/70">
          {entries.map((entry) => {
            const isCurrentUser = entry.id === currentUserId;
            return (
              <li
                key={entry.id}
                data-testid={`leaderboard-row-${entry.memberId}`}
                className={`flex items-center justify-between gap-3 py-3 px-2.5 rounded-lg transition-colors ${
                  isCurrentUser
                    ? 'bg-indigo-500/12 ring-1 ring-indigo-400/35'
                    : 'hover:bg-slate-800/35'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`w-7 font-mono text-xs font-semibold tabular-nums shrink-0 ${
                      entry.rank === 1
                        ? 'text-amber-300'
                        : entry.rank === 2
                          ? 'text-slate-200'
                          : entry.rank === 3
                            ? 'text-amber-500'
                            : 'text-slate-500'
                    }`}
                  >
                    #{entry.rank}
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-sm font-medium text-slate-100">
                        {entry.name}
                      </span>
                      {isCurrentUser && (
                        <span className="text-xs font-medium text-sky-300 shrink-0">
                          · You
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 text-xs text-slate-400 font-mono tabular-nums">
                      <span>{entry.memberId}</span>
                      <span aria-hidden="true">·</span>
                      <span>Best {entry.longestStreak}d</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0 font-mono text-sm font-semibold tabular-nums text-amber-300">
                  <Flame
                    className={`h-4 w-4 ${
                      entry.streakCount > 0 ? 'text-amber-400' : 'text-slate-600'
                    }`}
                    aria-hidden="true"
                  />
                  <span>{entry.streakCount}d</span>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
