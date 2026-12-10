import type { UserRole } from '../types';

export interface RoleSelectionOption {
  role: UserRole;
  title: string;
  subtitle: string;
  idPlaceholder: string;
  idLabel: string;
}

export const ROLE_SELECTION_OPTIONS: RoleSelectionOption[] = [
  {
    role: 'student',
    title: 'Student',
    subtitle: 'Solve Java challenges, track daily streaks, and view the leaderboard.',
    idPlaceholder: 'STU-101',
    idLabel: 'Student Member ID',
  },
  {
    role: 'teacher',
    title: 'Teacher',
    subtitle: 'Review student progress, completion rates, and submitted Java code.',
    idPlaceholder: 'TCH-101',
    idLabel: 'Teacher Member ID',
  },
  {
    role: 'admin',
    title: 'Admin',
    subtitle: 'Generate Student & Teacher IDs, manage PINs, and author problems.',
    idPlaceholder: 'ADM-001',
    idLabel: 'Admin Member ID',
  },
];

export function getRoleSelectionOption(role: UserRole): RoleSelectionOption {
  return (
    ROLE_SELECTION_OPTIONS.find((item) => item.role === role) ??
    ROLE_SELECTION_OPTIONS[0]
  );
}

export function getRoleMismatchError(
  actualRole: UserRole,
  expectedRole?: string
): string | null {
  if (
    expectedRole !== 'student' &&
    expectedRole !== 'teacher' &&
    expectedRole !== 'admin'
  ) {
    return null;
  }
  if (actualRole === expectedRole) {
    return null;
  }
  const label =
    actualRole === 'admin'
      ? 'Admin'
      : actualRole === 'teacher'
        ? 'Teacher'
        : 'Student';
  const article = actualRole === 'admin' ? 'an' : 'a';
  return `This ID belongs to ${article} ${actualRole} account. Switch to ${label} to sign in.`;
}
