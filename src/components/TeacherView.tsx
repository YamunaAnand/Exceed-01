import { useCallback, useEffect, useMemo, useState } from 'react';
import { Code2, Flame, Search, X } from 'lucide-react';
import { apiRequest, ApiError } from '../api/client';
import type {
  AuthUser,
  TeacherAnalyticsData,
  TeacherStudentRecord,
  TeacherStudentSubmission,
} from '../types';
import { TopBar } from './TopBar';

interface TeacherAnalyticsPanelProps {
  token: string;
}

export function TeacherAnalyticsPanel({ token }: TeacherAnalyticsPanelProps) {
  const [analytics, setAnalytics] = useState<TeacherAnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [inspectedStudent, setInspectedStudent] =
    useState<TeacherStudentRecord | null>(null);
  const [selectedSubmission, setSelectedSubmission] =
    useState<TeacherStudentSubmission | null>(null);

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const data = await apiRequest<TeacherAnalyticsData>('/api/teacher/analytics', {
        token,
      });
      setAnalytics(data);
    } catch (err) {
      setErrorMessage(
        err instanceof ApiError
          ? err.message
          : 'Failed to load student analytics.'
      );
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadAnalytics();
  }, [loadAnalytics]);

  const filteredStudents = useMemo(() => {
    if (!analytics) return [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return analytics.students;
    return analytics.students.filter(
      (s) =>
        s.name.toLowerCase().includes(q) || s.memberId.toLowerCase().includes(q)
    );
  }, [analytics, searchQuery]);

  const openInspector = (student: TeacherStudentRecord) => {
    setInspectedStudent(student);
    setSelectedSubmission(student.submissions[0] ?? null);
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="cosmic-panel h-24 animate-pulse rounded-xl" />
        <div className="cosmic-panel h-72 animate-pulse rounded-xl" />
      </div>
    );
  }

  if (errorMessage) {
    return (
      <div className="cosmic-panel rounded-xl p-6 text-sm text-rose-200">
        <p>{errorMessage}</p>
        <button
          type="button"
          onClick={() => void loadAnalytics()}
          className="mt-4 rounded-lg bg-indigo-500 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-400"
        >
          Retry
        </button>
      </div>
    );
  }

  if (!analytics) return null;

  return (
    <div className="space-y-6">
      {/* Summary Strip */}
      <section
        aria-label="Cohort summary metrics"
        className="grid grid-cols-2 gap-4 lg:grid-cols-4"
      >
        <div className="cosmic-panel rounded-xl p-5">
          <div className="text-xs text-slate-400">Enrolled Students</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-slate-50">
            {analytics.summary.totalStudents}
          </div>
        </div>
        <div className="cosmic-panel rounded-xl p-5">
          <div className="text-xs text-slate-400">Average Completion</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-sky-300">
            {analytics.summary.averageCompletion}%
          </div>
        </div>
        <div className="cosmic-panel rounded-xl p-5">
          <div className="text-xs text-slate-400">Java Problems</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-slate-50">
            {analytics.summary.totalProblems}
          </div>
        </div>
        <div className="cosmic-panel rounded-xl p-5">
          <div className="text-xs text-slate-400">Recorded Submissions</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-indigo-300">
            {analytics.summary.totalSubmissions}
          </div>
        </div>
      </section>

      {/* Student Roster Analytics Table */}
      <section
        aria-label="Read-only student analytics"
        className="cosmic-panel rounded-xl p-6"
      >
        <div className="flex flex-col gap-4 border-b border-slate-800/80 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-100">
              Student Progress & Code Review
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Read-only cohort completion overview. Inspect any student to review
              submitted Java code.
            </p>
          </div>

          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500"
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label="Filter students"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search student or ID..."
              className="cosmic-input w-56 rounded-lg py-1.5 pl-8 pr-3 text-xs"
            />
          </div>
        </div>

        {filteredStudents.length === 0 ? (
          <p className="py-12 text-center text-sm text-slate-400">
            No students found matching your filter.
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-800/80 text-xs text-slate-400">
                  <th className="py-3 pr-4 font-medium">Member ID</th>
                  <th className="py-3 px-4 font-medium">Student</th>
                  <th className="py-3 px-4 font-medium text-right">Solved</th>
                  <th className="py-3 px-4 font-medium">Completion</th>
                  <th className="py-3 px-4 font-medium text-right">Streak</th>
                  <th className="py-3 px-4 font-medium text-right">Runs</th>
                  <th className="py-3 pl-4 font-medium text-right">Submissions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {filteredStudents.map((student) => (
                  <tr
                    key={student.id}
                    className="transition-colors hover:bg-slate-800/30"
                  >
                    <td className="py-3.5 pr-4 font-mono text-xs text-slate-300 tabular-nums">
                      {student.memberId}
                    </td>
                    <td className="py-3.5 px-4 font-medium text-slate-100">
                      {student.name}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-xs tabular-nums text-slate-300">
                      {student.solvedCount} / {student.totalProblems}
                    </td>
                    <td className="py-3.5 px-4 min-w-[160px]">
                      <div className="flex items-center gap-3">
                        <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-900">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-sky-400"
                            style={{ width: `${student.completionPercent}%` }}
                          />
                        </div>
                        <span className="w-10 text-right font-mono text-xs tabular-nums text-sky-300">
                          {student.completionPercent}%
                        </span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-xs tabular-nums text-amber-300">
                      <span className="inline-flex items-center gap-1">
                        <Flame
                          className={`h-3.5 w-3.5 ${
                            student.streakCount > 0
                              ? 'text-amber-400'
                              : 'text-slate-600'
                          }`}
                          aria-hidden="true"
                        />
                        {student.streakCount}d
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-xs tabular-nums text-slate-400">
                      {student.totalSubmissions}
                    </td>
                    <td className="py-3.5 pl-4 text-right">
                      <button
                        type="button"
                        onClick={() => openInspector(student)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900/70 px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-indigo-400/50 hover:text-sky-200 whitespace-nowrap"
                      >
                        <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Inspect Code</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Code Inspection Modal */}
      {inspectedStudent && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Code submissions for ${inspectedStudent.name}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
        >
          <div className="cosmic-panel flex max-h-[88vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
              <div>
                <h3 className="font-display text-lg font-semibold text-slate-50">
                  {inspectedStudent.name} ·{' '}
                  <span className="font-mono text-sm text-sky-300">
                    {inspectedStudent.memberId}
                  </span>
                </h3>
                <p className="text-xs text-slate-400 tabular-nums">
                  {inspectedStudent.solvedCount} / {inspectedStudent.totalProblems}{' '}
                  solved ({inspectedStudent.completionPercent}%) · Current streak{' '}
                  {inspectedStudent.streakCount}d
                </p>
              </div>
              <button
                type="button"
                aria-label="Close code inspector"
                onClick={() => setInspectedStudent(null)}
                className="rounded-lg p-2 text-slate-400 transition-colors hover:bg-slate-800 hover:text-slate-100"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {inspectedStudent.submissions.length === 0 ? (
              <div className="p-12 text-center text-sm text-slate-400">
                This student has not submitted any Java code yet.
              </div>
            ) : (
              <div className="grid flex-1 grid-cols-1 overflow-hidden lg:grid-cols-12">
                <div className="overflow-y-auto border-b border-slate-800 lg:col-span-4 lg:border-b-0 lg:border-r divide-y divide-slate-800/70">
                  {inspectedStudent.submissions.map((sub) => {
                    const isSelected = selectedSubmission?.id === sub.id;
                    return (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() => setSelectedSubmission(sub)}
                        className={`w-full px-4 py-3.5 text-left transition-colors ${
                          isSelected
                            ? 'bg-indigo-500/15'
                            : 'hover:bg-slate-800/40'
                        }`}
                      >
                        <div className="text-sm font-medium text-slate-100">
                          {sub.problemTitle}
                        </div>
                        <div className="mt-1 flex items-center justify-between text-xs">
                          <span
                            className={
                              sub.status === 'Accepted'
                                ? 'text-emerald-300 font-medium'
                                : 'text-rose-300 font-medium'
                            }
                          >
                            {sub.status}
                          </span>
                          <span className="font-mono text-slate-400 tabular-nums">
                            {sub.passedTests}/{sub.totalTests}
                          </span>
                        </div>
                        <div className="mt-1 text-[11px] text-slate-500 tabular-nums">
                          {new Date(sub.submittedAt).toLocaleString()}
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-col overflow-hidden bg-[#060811] lg:col-span-8">
                  {selectedSubmission && (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 bg-[#0b1020] px-5 py-3 text-xs">
                        <span className="font-medium text-slate-200">
                          {selectedSubmission.problemTitle} ·{' '}
                          <span className="font-mono text-slate-400">Main.java</span>
                        </span>
                        <span className="font-mono text-slate-400 tabular-nums">
                          {selectedSubmission.status} · {selectedSubmission.passedTests}/
                          {selectedSubmission.totalTests} tests
                          {selectedSubmission.executionTimeMs !== null
                            ? ` · ${selectedSubmission.executionTimeMs}ms`
                            : ''}
                        </span>
                      </div>
                      <pre className="flex-1 overflow-auto p-5 font-mono text-[13px] leading-6 text-slate-100">
                        {selectedSubmission.code}
                      </pre>
                      {selectedSubmission.outputLog && (
                        <div className="border-t border-slate-800/80 bg-[#080c18] px-5 py-3">
                          <div className="text-[11px] font-medium text-slate-400">
                            Judge0 Execution Log
                          </div>
                          <pre className="mt-1 max-h-28 overflow-auto whitespace-pre-wrap font-mono text-xs text-slate-300">
                            {selectedSubmission.outputLog}
                          </pre>
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

interface TeacherViewProps {
  token: string;
  user: AuthUser;
  onSignOut: () => void;
}

export function TeacherView({ token, user, onSignOut }: TeacherViewProps) {
  return (
    <div className="relative z-10 min-h-screen flex flex-col">
      <TopBar
        user={user}
        navItems={[{ id: 'analytics', label: 'Analytics' }]}
        activeNavId="analytics"
        onSelectNav={() => {}}
        onSignOut={onSignOut}
      />
      <main className="mx-auto w-full max-w-[1440px] flex-1 px-6 py-7">
        <div className="mb-6">
          <h1 className="font-display text-2xl font-semibold text-slate-50">
            Teacher Analytics Dashboard
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Read-only overview of student completion rates, active streaks, and
            submitted Java solutions.
          </p>
        </div>
        <TeacherAnalyticsPanel token={token} />
      </main>
    </div>
  );
}
