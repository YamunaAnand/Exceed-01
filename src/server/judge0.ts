import type { ProblemTestCase } from '../db/schema.ts';
import {
  buildJudge0Config,
  encodeBase64Utf8,
  evaluateJudge0Result,
  isOnlineCompilerUrl,
  JAVA_LANGUAGE_ID,
  ONLINECOMPILER_JAVA_LANGUAGE_ID,
  pickJavaLanguageId,
  type Judge0ApiResponse,
  type Judge0LanguageOption,
  type SubmissionVerdict,
} from '../utils/judge.ts';

export interface TestCaseExecutionSummary {
  index: number;
  isHidden: boolean;
  passed: boolean;
  verdict: SubmissionVerdict;
  inputPreview: string | null;
  expectedPreview: string | null;
  actualOutputPreview: string | null;
  errorOutput: string;
  timeMs: number | null;
  memoryKb: number | null;
}

export interface RunJavaTestSuiteResult {
  overallStatus: SubmissionVerdict;
  passedTests: number;
  totalTests: number;
  executionTimeMs: number | null;
  memoryKb: number | null;
  outputLog: string;
  caseResults: TestCaseExecutionSummary[];
}

const cachedLanguageIds = new Map<string, { id: number; expiresAt: number }>();

function formatHttpError(status: number, bodyText: string): string {
  const trimmed = bodyText.trim();
  if (!trimmed) {
    return `Code runner returned HTTP ${status}.`;
  }
  if (trimmed.startsWith('<') || /<!doctype/i.test(trimmed)) {
    const titleMatch = trimmed.match(/<title>([^<]+)<\/title>/i);
    const title = titleMatch?.[1]?.trim();
    return title
      ? `Code runner returned HTTP ${status} (${title}).`
      : `Code runner returned HTTP ${status}.`;
  }
  if (status === 401 || status === 403) {
    return `Code runner authentication failed (HTTP ${status}): ${trimmed.slice(0, 140)}`;
  }
  return `Code runner returned HTTP ${status}: ${trimmed.slice(0, 180)}`;
}

async function resolveJavaLanguageId(
  baseUrl: string,
  headers: Record<string, string>
): Promise<number> {
  const defaultId = isOnlineCompilerUrl(baseUrl)
    ? ONLINECOMPILER_JAVA_LANGUAGE_ID
    : JAVA_LANGUAGE_ID;

  const cached = cachedLanguageIds.get(baseUrl);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.id;
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    const res = await fetch(`${baseUrl}/languages`, {
      headers,
      signal: controller.signal,
    }).finally(() => clearTimeout(timer));

    if (res.ok) {
      const list = (await res.json()) as Judge0LanguageOption[];
      if (Array.isArray(list)) {
        const picked = pickJavaLanguageId(list, defaultId);
        cachedLanguageIds.set(baseUrl, {
          id: picked,
          expiresAt: Date.now() + 5 * 60 * 1000,
        });
        return picked;
      }
    }
  } catch {
    // Fall back to default ID if /languages probe times out or fails
  }

  return defaultId;
}

async function postJudge0Submission(
  baseUrl: string,
  headers: Record<string, string>,
  languageId: number,
  sourceCode: string,
  stdin: string,
  expectedOutput: string
): Promise<Response> {
  return fetch(`${baseUrl}/submissions?base64_encoded=true&wait=true`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      language_id: languageId,
      source_code: encodeBase64Utf8(sourceCode),
      stdin: encodeBase64Utf8(stdin),
      expected_output: encodeBase64Utf8(expectedOutput),
    }),
  });
}

async function submitSingleJudge0Case(
  sourceCode: string,
  stdin: string,
  expectedOutput: string
): Promise<Judge0ApiResponse> {
  const { baseUrl, headers } = buildJudge0Config(process.env);
  if (!headers['X-Auth-Token']) {
    throw new Error(
      'Code execution token (JUDGE0_API_KEY) is not configured on the server.'
    );
  }

  const primaryLanguageId = await resolveJavaLanguageId(baseUrl, headers);
  let submitRes = await postJudge0Submission(
    baseUrl,
    headers,
    primaryLanguageId,
    sourceCode,
    stdin,
    expectedOutput
  );

  // If the endpoint rejects the chosen Java ID (e.g. 62 vs 91), try the alternate Java ID once
  if (submitRes.status === 400 || submitRes.status === 422) {
    const firstErrText = await submitRes.text().catch(() => '');
    const alternateId =
      primaryLanguageId === ONLINECOMPILER_JAVA_LANGUAGE_ID
        ? JAVA_LANGUAGE_ID
        : ONLINECOMPILER_JAVA_LANGUAGE_ID;
    const retryRes = await postJudge0Submission(
      baseUrl,
      headers,
      alternateId,
      sourceCode,
      stdin,
      expectedOutput
    );
    if (retryRes.ok) {
      cachedLanguageIds.set(baseUrl, {
        id: alternateId,
        expiresAt: Date.now() + 5 * 60 * 1000,
      });
      submitRes = retryRes;
    } else {
      const retryErrText = await retryRes.text().catch(() => '');
      throw new Error(
        formatHttpError(retryRes.status, retryErrText || firstErrText)
      );
    }
  } else if (!submitRes.ok) {
    const errText = await submitRes.text().catch(() => '');
    throw new Error(formatHttpError(submitRes.status, errText));
  }

  const data = (await submitRes.json()) as Judge0ApiResponse & { token?: string };

  // If the runner queued the submission asynchronously despite wait=true, poll briefly
  if (data.token && (!data.status || data.status.id <= 2)) {
    for (let attempt = 0; attempt < 15; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 650));
      const pollRes = await fetch(
        `${baseUrl}/submissions/${encodeURIComponent(data.token)}?base64_encoded=true`,
        { headers }
      );
      if (pollRes.ok) {
        const polled = (await pollRes.json()) as Judge0ApiResponse;
        if (polled.status && polled.status.id > 2) {
          return polled;
        }
      }
    }
  }

  return data;
}

export async function runJavaAgainstTestCases(
  sourceCode: string,
  testCases: ProblemTestCase[]
): Promise<RunJavaTestSuiteResult> {
  const caseResults: TestCaseExecutionSummary[] = [];
  let passedTests = 0;
  let maxTimeMs: number | null = null;
  let maxMemoryKb: number | null = null;
  let firstFailureVerdict: SubmissionVerdict | null = null;
  const logLines: string[] = [];

  for (let i = 0; i < testCases.length; i++) {
    const tc = testCases[i];
    try {
      const judgeResponse = await submitSingleJudge0Case(
        sourceCode,
        tc.input,
        tc.expectedOutput
      );

      const evaluated = evaluateJudge0Result(
        judgeResponse,
        tc.expectedOutput,
        true
      );

      if (evaluated.passed) {
        passedTests++;
      } else if (!firstFailureVerdict) {
        firstFailureVerdict = evaluated.verdict;
      }

      if (evaluated.timeMs !== null) {
        maxTimeMs =
          maxTimeMs === null ? evaluated.timeMs : Math.max(maxTimeMs, evaluated.timeMs);
      }
      if (evaluated.memoryKb !== null) {
        maxMemoryKb =
          maxMemoryKb === null
            ? evaluated.memoryKb
            : Math.max(maxMemoryKb, evaluated.memoryKb);
      }

      const label = tc.isHidden ? `Hidden Case #${i + 1}` : `Sample Case #${i + 1}`;
      logLines.push(
        `${label}: ${evaluated.verdict}${
          evaluated.errorOutput ? ` — ${evaluated.errorOutput}` : ''
        }`
      );

      caseResults.push({
        index: i + 1,
        isHidden: tc.isHidden,
        passed: evaluated.passed,
        verdict: evaluated.verdict,
        // Never leak hidden test input/expected output back to students
        inputPreview: tc.isHidden ? null : tc.input.trim(),
        expectedPreview: tc.isHidden ? null : tc.expectedOutput.trim(),
        actualOutputPreview: tc.isHidden ? null : evaluated.actualOutput,
        errorOutput: evaluated.errorOutput,
        timeMs: evaluated.timeMs,
        memoryKb: evaluated.memoryKb,
      });

      // Stop early on Compilation Error since all remaining cases will fail identically
      if (evaluated.verdict === 'Compilation Error') {
        for (let j = i + 1; j < testCases.length; j++) {
          const remaining = testCases[j];
          caseResults.push({
            index: j + 1,
            isHidden: remaining.isHidden,
            passed: false,
            verdict: 'Compilation Error',
            inputPreview: remaining.isHidden ? null : remaining.input.trim(),
            expectedPreview: remaining.isHidden
              ? null
              : remaining.expectedOutput.trim(),
            actualOutputPreview: null,
            errorOutput: 'Skipped due to compilation error.',
            timeMs: null,
            memoryKb: null,
          });
        }
        break;
      }
    } catch (error) {
      const errMessage =
        error instanceof Error ? error.message : 'Unable to reach Judge0 API.';
      firstFailureVerdict = firstFailureVerdict || 'Service Error';
      logLines.push(`Case #${i + 1}: Service Error — ${errMessage}`);
      caseResults.push({
        index: i + 1,
        isHidden: tc.isHidden,
        passed: false,
        verdict: 'Service Error',
        inputPreview: tc.isHidden ? null : tc.input.trim(),
        expectedPreview: tc.isHidden ? null : tc.expectedOutput.trim(),
        actualOutputPreview: null,
        errorOutput: errMessage,
        timeMs: null,
        memoryKb: null,
      });
      break;
    }
  }

  const overallStatus: SubmissionVerdict =
    passedTests === testCases.length && testCases.length > 0
      ? 'Accepted'
      : firstFailureVerdict || 'Wrong Answer';

  return {
    overallStatus,
    passedTests,
    totalTests: testCases.length,
    executionTimeMs: maxTimeMs,
    memoryKb: maxMemoryKb,
    outputLog: logLines.join('\n'),
    caseResults,
  };
}
