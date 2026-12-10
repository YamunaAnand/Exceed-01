import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateCompletionPercent,
  calculateUpdatedStreak,
  sortLeaderboardByStreak,
} from './streak';

test('first ever solve starts streak at 1', () => {
  const result = calculateUpdatedStreak({
    currentStreak: 0,
    longestStreak: 0,
    lastSolvedDate: null,
    todayDate: '2026-12-09',
  });
  assert.deepEqual(result, {
    streakCount: 1,
    longestStreak: 1,
    lastSolvedDate: '2026-12-09',
  });
});

test('consecutive day solve increments streak and updates longestStreak', () => {
  const result = calculateUpdatedStreak({
    currentStreak: 4,
    longestStreak: 4,
    lastSolvedDate: '2026-12-08',
    todayDate: '2026-12-09',
  });
  assert.deepEqual(result, {
    streakCount: 5,
    longestStreak: 5,
    lastSolvedDate: '2026-12-09',
  });
});

test('same day solve keeps current streak without double-counting', () => {
  const result = calculateUpdatedStreak({
    currentStreak: 3,
    longestStreak: 7,
    lastSolvedDate: '2026-12-09',
    todayDate: '2026-12-09',
  });
  assert.deepEqual(result, {
    streakCount: 3,
    longestStreak: 7,
    lastSolvedDate: '2026-12-09',
  });
});

test('gap of two or more days resets streak to 1 while preserving longestStreak', () => {
  const result = calculateUpdatedStreak({
    currentStreak: 6,
    longestStreak: 10,
    lastSolvedDate: '2026-12-05',
    todayDate: '2026-12-09',
  });
  assert.deepEqual(result, {
    streakCount: 1,
    longestStreak: 10,
    lastSolvedDate: '2026-12-09',
  });
});

test('leaderboard sorts strictly from highest to lowest streak', () => {
  const ranked = sortLeaderboardByStreak([
    { id: 1, memberId: 'STU-101', name: 'Ava', streakCount: 2, longestStreak: 5, lastSolvedDate: '2026-12-09' },
    { id: 2, memberId: 'STU-102', name: 'Leo', streakCount: 9, longestStreak: 9, lastSolvedDate: '2026-12-09' },
    { id: 3, memberId: 'STU-103', name: 'Maya', streakCount: 5, longestStreak: 12, lastSolvedDate: '2026-12-09' },
    { id: 4, memberId: 'STU-104', name: 'Zane', streakCount: 5, longestStreak: 6, lastSolvedDate: '2026-12-09' },
  ]);

  assert.deepEqual(
    ranked.map((r) => [r.rank, r.memberId, r.streakCount]),
    [
      [1, 'STU-102', 9],
      [2, 'STU-103', 5],
      [3, 'STU-104', 5],
      [4, 'STU-101', 2],
    ]
  );
});

test('completion percentage handles edge cases safely', () => {
  assert.equal(calculateCompletionPercent(0, 5), 0);
  assert.equal(calculateCompletionPercent(2, 0), 0);
  assert.equal(calculateCompletionPercent(3, 5), 60);
  assert.equal(calculateCompletionPercent(7, 5), 100);
});
