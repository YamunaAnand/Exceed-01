import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Circle,
  Flame,
  Play,
  Search,
  XCircle,
} from 'lucide-react';
import { apiRequest, ApiError } from '../api/client';
import type {
  AuthUser,
  RunExecutionResponse,
  StudentDashboardData,
  StudentProblem,
  SubmissionRecord,
} from '../types';
import { JavaCodeEditor } from './JavaCodeEditor';
import { StreakLeaderboard } from './StreakLeaderboard';
import { TopBar } from './TopBar';

interface StudentViewProps {
  token: string;
  user: AuthUser;
  onUserUpdated: (user: AuthUser) => void;
  onSignOut: () => void;
}

export function StudentView({
  token,
  user,
  onUserUpdated,
  onSignOut,
}: StudentViewProps) {
  const [dashboard, setDashboard] = useState<StudentDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [activeNav, setActiveNav] = useState<'problems' | 'leaderboard'>('problems');

  const [difficultyFilter, setDifficultyFilter] = useState<
    'All' | 'Easy' | 'Medium' | 'Hard' | 'Unsolved'
  >('All');
  const [searchQuery, setSearchQuery] = useState('');

  // Split-screen workspace state
  const [selectedProblem, setSelectedProblem] = useState<StudentProblem | null>(null);
  const [codeByProblem, setCodeByProblem] = useState<Record<number, string>>({});
  const [problemSubmissions, setProblemSubmissions] = useState<SubmissionRecord[]>([]);
  const [running, setRunning] = useState(false);
  const [runError, setRunError] = useState<string | null>(null);
  const [executionResult, setExecutionResult] =
    useState<RunExecutionResponse['execution'] | null>(null);

  const loadDashboard = useCallback(async () => {
    try {
      setErrorMessage(null);
      const data = await apiRequest<StudentDashboardData>('/api/student/dashboard', {
        token,
      });
      setDashboard(data);
      onUserUpdated(data.student);
      if (selectedProblem) {
        const refreshed = data.problems.find((p) => p.id === selectedProblem.id);
        if (refreshed) {
          setSelectedProblem(refreshed);
        }
      }
    } catch (err) {
      setErrorMessage(
        err instanceof ApiError ? err.message : 'Unable to load workspace.'
      );
    } finally {
      setLoading(false);
    }
  }, [token, onUserUpdated, selectedProblem]);

  useEffect(() => {
    void loadDashboard();
  }, [token]);

  const openProblemWorkspace = async (problem: StudentProblem) => {
    setSelectedProblem(problem);
    setExecutionResult(null);
    setRunError(null);
    setCodeByProblem((prev) => ({
      ...prev,
      [problem.id]: prev[problem.id] ?? problem.starterCode,
    }));

    try {
      const res = await apiRequest<{ submissions: SubmissionRecord[] }>(
        `/api/student/problems/${problem.id}/submissions`,
        { token }
      );
      setProblemSubmissions(res.submissions);
      if (res.submissions[0]?.code) {
        setCodeByProblem((prev) => ({
          ...prev,
          [problem.id]: res.submissions[0].code,
        }));
      }
    } catch {
      setProblemSubmissions([]);
    }
  };

  const handleRunAndSubmit = async () => {
    if (!selectedProblem) return;
    const sourceCode =
      codeByProblem[selectedProblem.id] ?? selectedProblem.starterCode;
    if (!sourceCode.trim()) {
      setRunError('Java code editor cannot be empty.');
      return;
    }

    setRunning(true);
    setRunError(null);
    try {
      const result = await apiRequest<RunExecutionResponse>('/api/submissions/run', {
        method: 'POST',
        token,
        body: {
          problemId: selectedProblem.id,
          code: sourceCode,
        },
      });
      setExecutionResult(result.execution);
      onUserUpdated(result.user);
      setProblemSubmissions((prev) => [result.submission, ...prev]);
      await loadDashboard();
    } catch (err) {
      setRunError(
        err instanceof ApiError
          ? err.message
          : 'Failed to submit code to the execution service.'
      );
    } finally {
      setRunning(false);
    }
  };

  const filteredProblems = useMemo(() => {
    if (!dashboard) return [];
    const query = searchQuery.trim().toLowerCase();
    return dashboard.problems.filter((problem) => {
      if (difficultyFilter === 'Unsolved' && problem.solved) return false;
      if (
        difficultyFilter !== 'All' &&
        difficultyFilter !== 'Unsolved' &&
        problem.difficulty !== difficultyFilter
      ) {
        return false;
      }
      if (
        query &&
        !problem.title.toLowerCase().includes(query) &&
        !problem.topic.toLowerCase().includes(query)
      ) {
        return false;
      }
      return true;
    });
  }, [dashboard, difficultyFilter, searchQuery]);

  const activeCode = selectedProblem
    ? (codeByProblem[selectedProblem.id] ?? selectedProblem.starterCode)
    : '';

  return (
    <div className="relative z-10 min-h-screen flex flex-col">
      <TopBar
        user={user}
        navItems={[
          { id: 'problems', label: 'Practice' },
          { id: 'leaderboard', label: 'Leaderboard' },
        ]}
        activeNavId={activeNav}
        onSelectNav={(id) => {
          setActiveNav(id as 'problems' | 'leaderboard');
          setSelectedProblem(null);
        }}
        onSignOut={onSignOut}
      />

      <main className="mx-auto w-full max-w-[1440px] flex-1 px-6 py-7">
        {loading ? (
          <div className="space-y-4">
            <div className="cosmic-panel h-28 animate-pulse rounded-xl" />
            <div className="cosmic-panel h-72 animate-pulse rounded-xl" />
          </div>
        ) : errorMessage ? (
          <div className="cosmic-panel rounded-xl p-6 text-sm text-rose-200">
            <p>{errorMessage}</p>
            <button
              type="button"
              onClick={() => void loadDashboard()}
              className="mt-4 rounded-lg bg-indigo-500 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-400"
            >
              Retry
            </button>
          </div>
        ) : selectedProblem ? (
          /* Split-Screen Problem Description + Java Code Editor */
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <button
                type="button"
                onClick={() => setSelectedProblem(null)}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-900/70 px-3 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:border-indigo-400/40 hover:text-slate-100 whitespace-nowrap"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Back to Problems</span>
              </button>

              <div className="flex items-center gap-3 text-xs text-slate-400 tabular-nums">
                <span>
                  Streak:{' '}
                  <strong className="font-mono text-amber-300">
                    {user.streakCount}d
                  </strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Solved:{' '}
                  <strong className="font-mono text-sky-300">
                    {dashboard?.progress.solvedCount ?? 0} /{' '}
                    {dashboard?.progress.totalProblems ?? 0}
                  </strong>
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 items-stretch">
              {/* Left Pane: Problem Description & Sample Cases */}
              <section
                aria-label="Problem description"
                className="cosmic-panel flex flex-col rounded-xl p-6 lg:col-span-5"
              >
                <div className="border-b border-slate-800/80 pb-4">
                  <div className="flex items-center gap-2 text-xs text-slate-400">
                    <span
                      className={
                        selectedProblem.difficulty === 'Easy'
                          ? 'text-emerald-300 font-medium'
                          : selectedProblem.difficulty === 'Medium'
                            ? 'text-amber-300 font-medium'
                            : 'text-rose-300 font-medium'
                      }
                    >
                      {selectedProblem.difficulty}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{selectedProblem.topic}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      {selectedProblem.totalTestCount} test cases
                    </span>
                    {selectedProblem.solved && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 text-emerald-300 font-medium">
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Solved</span>
                        </span>
                      </>
                    )}
                  </div>
                  <h1 className="mt-2 font-display text-2xl font-semibold text-slate-50">
                    {selectedProblem.title}
                  </h1>
                </div>

                <div className="mt-4 flex-1 space-y-5 overflow-y-auto pr-1 text-sm leading-relaxed text-slate-300">
                  <div className="whitespace-pre-wrap">{selectedProblem.description}</div>

                  {selectedProblem.sampleCases.length > 0 && (
                    <div className="space-y-3 pt-2">
                      <h2 className="font-display text-sm font-semibold text-slate-100">
                        Sample Test Cases
                      </h2>
                      {selectedProblem.sampleCases.map((sample, idx) => (
                        <div
                          key={idx}
                          className="rounded-lg border border-slate-800/90 bg-[#070913]/80 p-3.5 font-mono text-xs space-y-2"
                        >
                          <div>
                            <div className="text-slate-500">Input #{idx + 1}</div>
                            <pre className="mt-1 whitespace-pre-wrap text-slate-200">
                              {sample.input.trimEnd()}
                            </pre>
                          </div>
                          <div className="border-t border-slate-800/80 pt-2">
                            <div className="text-slate-500">Expected Output</div>
                            <pre className="mt-1 whitespace-pre-wrap text-sky-300">
                              {sample.expectedOutput.trimEnd()}
                            </pre>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {problemSubmissions.length > 0 && (
                    <div className="space-y-2 border-t border-slate-800/80 pt-4">
                      <h2 className="font-display text-sm font-semibold text-slate-100">
                        Your Recent Submissions
                      </h2>
                      <ul className="divide-y divide-slate-800/70">
                        {problemSubmissions.slice(0, 5).map((sub) => (
                          <li
                            key={sub.id}
                            className="flex items-center justify-between py-2 text-xs"
                          >
                            <span
                              className={`font-medium ${
                                sub.status === 'Accepted'
                                  ? 'text-emerald-300'
                                  : 'text-rose-300'
                              }`}
                            >
                              {sub.status}
                            </span>
                            <span className="font-mono text-slate-400 tabular-nums">
                              {sub.passedTests}/{sub.totalTests} passed
                              {sub.executionTimeMs !== null
                                ? ` · ${sub.executionTimeMs}ms`
                                : ''}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              </section>

              {/* Right Pane: Java Editor + Run & Submit + Results */}
              <section
                aria-label="Java editor and execution console"
                className="cosmic-panel flex flex-col gap-4 rounded-xl p-5 lg:col-span-7"
              >
                <JavaCodeEditor
                  value={activeCode}
                  onChange={(nextCode) =>
                    setCodeByProblem((prev) => ({
                      ...prev,
                      [selectedProblem.id]: nextCode,
                    }))
                  }
                  onReset={() =>
                    setCodeByProblem((prev) => ({
                      ...prev,
                      [selectedProblem.id]: selectedProblem.starterCode,
                    }))
                  }
                  disabled={running}
                />

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs text-slate-400">
                    Code runs against both sample and hidden test cases via Judge0 CE.
                  </p>
                  <button
                    type="button"
                    onClick={() => void handleRunAndSubmit()}
                    disabled={running}
                    className="inline-flex items-center gap-2 rounded-lg bg-indigo-500 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-indigo-400 disabled:opacity-60 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300"
                  >
                    <Play className="h-4 w-4" aria-hidden="true" />
                    <span>{running ? 'Running on Judge0...' : 'Run & Submit'}</span>
                  </button>
                </div>

                {runError && (
                  <div
                    role="alert"
                    className="rounded-lg border border-rose-500/40 bg-rose-950/40 px-4 py-3 text-xs text-rose-200"
                  >
                    {runError}
                  </div>
                )}

                {executionResult && (
                  <div
                    data-testid="execution-results"
                    className="rounded-xl border border-slate-800/90 bg-[#070913]/90 p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-3">
                      <div className="flex items-center gap-2">
                        {executionResult.overallStatus === 'Accepted' ? (
                          <CheckCircle2
                            className="h-4 w-4 text-emerald-400"
                            aria-hidden="true"
                          />
                        ) : (
                          <XCircle
                            className="h-4 w-4 text-rose-400"
                            aria-hidden="true"
                          />
                        )}
                        <span
                          className={`font-display text-sm font-semibold ${
                            executionResult.overallStatus === 'Accepted'
                              ? 'text-emerald-300'
                              : 'text-rose-300'
                          }`}
                        >
                          {executionResult.overallStatus}
                        </span>
                      </div>

                      <div className="flex items-center gap-3 font-mono text-xs text-slate-400 tabular-nums">
                        <span>
                          {executionResult.passedTests} / {executionResult.totalTests}{' '}
                          tests passed
                        </span>
                        {executionResult.executionTimeMs !== null && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{executionResult.executionTimeMs} ms</span>
                          </>
                        )}
                        {executionResult.memoryKb !== null && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{Math.round(executionResult.memoryKb / 1024)} MB</span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {executionResult.caseResults.map((tc) => (
                        <div
                          key={tc.index}
                          className={`rounded-lg border p-3 text-xs ${
                            tc.passed
                              ? 'border-emerald-500/25 bg-emerald-950/20'
                              : 'border-rose-500/30 bg-rose-950/25'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-medium text-slate-200">
                              {tc.isHidden
                                ? `Hidden Test #${tc.index}`
                                : `Sample Test #${tc.index}`}
                            </span>
                            <span
                              className={
                                tc.passed ? 'text-emerald-300' : 'text-rose-300'
                              }
                            >
                              {tc.verdict}
                            </span>
                          </div>
                          {!tc.isHidden && tc.actualOutputPreview !== null && (
                            <div className="mt-2 font-mono text-[11px] text-slate-400">
                              Output:{' '}
                              <span className="text-slate-200">
                                {tc.actualOutputPreview || '(empty)'}
                              </span>
                            </div>
                          )}
                          {tc.errorOutput && (
                            <pre className="mt-2 max-h-24 overflow-auto whitespace-pre-wrap font-mono text-[11px] text-rose-200">
                              {tc.errorOutput}
                            </pre>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </section>
            </div>
          </div>
        ) : activeNav === 'leaderboard' && dashboard ? (
          <div className="mx-auto max-w-3xl space-y-6">
            <div>
              <h1 className="font-display text-2xl font-semibold text-slate-50">
                Cohort Streak Standings
              </h1>
              <p className="mt-1 text-sm text-slate-400">
                Solve at least one Java problem each UTC day to keep your streak
                climbing.
              </p>
            </div>
            <StreakLeaderboard
              entries={dashboard.streakLeaderboard}
              currentUserId={user.id}
            />
          </div>
        ) : (
          /* Student Dashboard: Own Progress Bar + Problem List + Streak Leaderboard */
          dashboard && (
            <div className="space-y-7">
              {/* Own Progress Header */}
              <section
                aria-label="Your Java practice progress"
                className="cosmic-panel rounded-xl p-6"
              >
                <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
                  <div className="space-y-1.5">
                    <div className="text-xs text-slate-400">
                      Student Workspace ·{' '}
                      <span className="font-mono text-slate-300">{user.memberId}</span>
                    </div>
                    <h1 className="font-display text-2xl font-semibold text-slate-50">
                      Welcome back, {user.name}
                    </h1>
                  </div>

                  <div className="grid grid-cols-3 gap-6 sm:gap-10">
                    <div>
                      <div className="text-xs text-slate-400">Problems Solved</div>
                      <div
                        data-testid="student-solved-count"
                        className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-50"
                      >
                        {dashboard.progress.solvedCount} /{' '}
                        {dashboard.progress.totalProblems}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-slate-400">Completion</div>
                      <div
                        data-testid="student-completion-percent"
                        className="mt-1 font-mono text-2xl font-semibold tabular-nums text-sky-300"
                      >
                        {dashboard.progress.completionPercent}%
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-slate-400">Daily Streak</div>
                      <div
                        data-testid="student-streak-count"
                        className="mt-1 flex items-center gap-1.5 font-mono text-2xl font-semibold tabular-nums text-amber-300"
                      >
                        <Flame className="h-5 w-5 text-amber-400" aria-hidden="true" />
                        <span>{user.streakCount}d</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Progress Bar */}
                <div className="mt-5">
                  <div
                    role="progressbar"
                    aria-label="Your problem completion progress"
                    aria-valuenow={dashboard.progress.completionPercent}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    className="h-2.5 w-full overflow-hidden rounded-full bg-slate-900/90 ring-1 ring-slate-800"
                  >
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-sky-400 transition-[width] duration-300"
                      style={{ width: `${dashboard.progress.completionPercent}%` }}
                    />
                  </div>
                </div>
              </section>

              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
                {/* Problems List */}
                <section
                  aria-label="Java Practice Problems"
                  className="cosmic-panel rounded-xl p-6 lg:col-span-8"
                >
                  <div className="flex flex-col gap-4 border-b border-slate-800/80 pb-4 sm:flex-row sm:items-center sm:justify-between">
                    <h2 className="font-display text-lg font-semibold text-slate-100">
                      Java Problem Set
                    </h2>

                    <div className="flex flex-wrap items-center gap-3">
                      <div className="relative">
                        <Search
                          className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500"
                          aria-hidden="true"
                        />
                        <input
                          type="search"
                          aria-label="Search problems"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder="Search title or topic..."
                          className="cosmic-input w-48 rounded-lg py-1.5 pl-8 pr-3 text-xs"
                        />
                      </div>

                      <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-[#070913] p-1">
                        {(['All', 'Easy', 'Medium', 'Hard', 'Unsolved'] as const).map(
                          (tab) => (
                            <button
                              key={tab}
                              type="button"
                              onClick={() => setDifficultyFilter(tab)}
                              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                                difficultyFilter === tab
                                  ? 'bg-indigo-500/25 text-sky-200'
                                  : 'text-slate-400 hover:text-slate-200'
                              }`}
                            >
                              {tab}
                            </button>
                          )
                        )}
                      </div>
                    </div>
                  </div>

                  {filteredProblems.length === 0 ? (
                    <p className="py-12 text-center text-sm text-slate-400">
                      No Java problems match your current filter.
                    </p>
                  ) : (
                    <div className="mt-4 divide-y divide-slate-800/70">
                      {filteredProblems.map((problem) => (
                        <button
                          key={problem.id}
                          type="button"
                          onClick={() => void openProblemWorkspace(problem)}
                          className="group flex w-full items-center justify-between gap-4 rounded-lg px-3 py-4 text-left transition-colors hover:bg-slate-800/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
                        >
                          <div className="flex items-start gap-3.5 min-w-0">
                            {problem.solved ? (
                              <CheckCircle2
                                className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400"
                                aria-hidden="true"
                              />
                            ) : (
                              <Circle
                                className="mt-0.5 h-4 w-4 shrink-0 text-slate-600 group-hover:text-indigo-400"
                                aria-hidden="true"
                              />
                            )}
                            <div className="min-w-0">
                              <div className="font-display text-base font-medium text-slate-100 group-hover:text-sky-300 transition-colors">
                                {problem.title}
                              </div>
                              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                                <span
                                  className={
                                    problem.difficulty === 'Easy'
                                      ? 'text-emerald-300'
                                      : problem.difficulty === 'Medium'
                                        ? 'text-amber-300'
                                        : 'text-rose-300'
                                  }
                                >
                                  {problem.difficulty}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span>{problem.topic}</span>
                                <span aria-hidden="true">·</span>
                                <span className="tabular-nums">
                                  {problem.totalTestCount} tests
                                </span>
                                <span aria-hidden="true">·</span>
                                <span>{problem.solved ? 'Solved' : 'Unsolved'}</span>
                              </div>
                            </div>
                          </div>

                          <span className="text-xs font-medium text-indigo-300 opacity-85 group-hover:opacity-100 whitespace-nowrap shrink-0">
                            Solve Problem →
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </section>

                {/* Streak Leaderboard */}
                <div className="lg:col-span-4">
                  <StreakLeaderboard
                    entries={dashboard.streakLeaderboard}
                    currentUserId={user.id}
                  />
                </div>
              </div>
            </div>
          )
        )}
      </main>
    </div>
  );
}
