import { cleanEnvSecret } from './envAdmin.ts';

export const JAVA_LANGUAGE_ID = 62;
export const ONLINECOMPILER_JAVA_LANGUAGE_ID = 91;
export const DEFAULT_JUDGE0_API_URL = 'https://api.onlinecompiler.io/api/judge0';

export interface Judge0Config {
  baseUrl: string;
  headers: Record<string, string>;
}

export interface Judge0LanguageOption {
  id: number;
  name: string;
}

export function normalizeJudge0BaseUrl(rawUrl?: string): string {
  const cleaned = cleanEnvSecret(rawUrl, 'JUDGE0_API_URL');
  if (!cleaned) {
    return DEFAULT_JUDGE0_API_URL;
  }

  const withProtocol = /^https?:\/\//i.test(cleaned)
    ? cleaned
    : `https://${cleaned}`;

  try {
    const parsed = new URL(withProtocol);
    const host = parsed.hostname.toLowerCase();

    if (
      host === 'api.onlinecompiler.io' ||
      host === 'onlinecompiler.io' ||
      host === 'www.onlinecompiler.io'
    ) {
      return DEFAULT_JUDGE0_API_URL;
    }

    const trimmedPath = parsed.pathname
      .replace(/\/+$/, '')
      .replace(/\/submissions$/i, '');

    return `${parsed.origin}${trimmedPath}`;
  } catch {
    return (
      cleaned
        .split(/[?#]/)[0]
        .replace(/\/+$/, '')
        .replace(/\/submissions$/i, '') || DEFAULT_JUDGE0_API_URL
    );
  }
}

export function isOnlineCompilerUrl(baseUrl: string): boolean {
  return baseUrl.toLowerCase().includes('onlinecompiler.io');
}

export function pickJavaLanguageId(
  languages: Judge0LanguageOption[],
  fallbackId = JAVA_LANGUAGE_ID
): number {
  const javaCandidates = languages.filter(
    (lang) =>
      typeof lang?.id === 'number' &&
      typeof lang?.name === 'string' &&
      /\bjava\b/i.test(lang.name) &&
      !/javascript/i.test(lang.name)
  );
  if (javaCandidates.length === 0) {
    return fallbackId;
  }
  const preferred =
    javaCandidates.find((lang) => /openjdk|jdk/i.test(lang.name)) ??
    javaCandidates[0];
  return preferred.id;
}

export function buildJudge0Config(env: {
  JUDGE0_API_URL?: string;
  JUDGE0_API_KEY?: string;
}): Judge0Config {
  const baseUrl = normalizeJudge0BaseUrl(env.JUDGE0_API_URL);
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  const authToken = cleanEnvSecret(env.JUDGE0_API_KEY, 'JUDGE0_API_KEY');
  if (authToken) {
    headers['X-Auth-Token'] = authToken;
  }
  return { baseUrl, headers };
}

export interface Judge0ApiResponse {
  stdout?: string | null;
  stderr?: string | null;
  compile_output?: string | null;
  message?: string | null;
  time?: string | null;
  memory?: number | null;
  status?: {
    id: number;
    description: string;
  };
}

export type SubmissionVerdict =
  | 'Accepted'
  | 'Wrong Answer'
  | 'Compilation Error'
  | 'Runtime Error'
  | 'Time Limit Exceeded'
  | 'Service Error';

export interface EvaluatedTestCase {
  passed: boolean;
  verdict: SubmissionVerdict;
  actualOutput: string;
  errorOutput: string;
  timeMs: number | null;
  memoryKb: number | null;
}

export function normalizeOutput(raw: string | null | undefined): string {
  if (!raw) {
    return '';
  }
  return raw
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.replace(/[ \t]+$/g, ''))
    .join('\n')
    .trimEnd();
}

export function decodeBase64Utf8(value: string | null | undefined): string {
  if (!value) {
    return '';
  }
  return Buffer.from(value, 'base64').toString('utf8');
}

export function encodeBase64Utf8(value: string): string {
  return Buffer.from(value, 'utf8').toString('base64');
}

export function evaluateJudge0Result(
  result: Judge0ApiResponse,
  expectedOutput: string,
  encodedFields = false
): EvaluatedTestCase {
  const stdout = encodedFields
    ? decodeBase64Utf8(result.stdout)
    : (result.stdout ?? '');
  const stderr = encodedFields
    ? decodeBase64Utf8(result.stderr)
    : (result.stderr ?? '');
  const compileOutput = encodedFields
    ? decodeBase64Utf8(result.compile_output)
    : (result.compile_output ?? '');
  const statusId = result.status?.id ?? 13;
  const timeMs = result.time ? Math.round(parseFloat(result.time) * 1000) : null;
  const memoryKb = typeof result.memory === 'number' ? result.memory : null;

  const actualNormalized = normalizeOutput(stdout);
  const expectedNormalized = normalizeOutput(expectedOutput);

  if (statusId === 6) {
    return {
      passed: false,
      verdict: 'Compilation Error',
      actualOutput: actualNormalized,
      errorOutput: compileOutput.trim() || 'Compilation failed.',
      timeMs,
      memoryKb,
    };
  }

  if (statusId === 5) {
    return {
      passed: false,
      verdict: 'Time Limit Exceeded',
      actualOutput: actualNormalized,
      errorOutput: 'Execution exceeded the allowed time limit.',
      timeMs,
      memoryKb,
    };
  }

  if (statusId >= 7 && statusId <= 12) {
    return {
      passed: false,
      verdict: 'Runtime Error',
      actualOutput: actualNormalized,
      errorOutput: stderr.trim() || result.status?.description || 'Runtime error.',
      timeMs,
      memoryKb,
    };
  }

  if (statusId === 13 || statusId === 14) {
    return {
      passed: false,
      verdict: 'Service Error',
      actualOutput: actualNormalized,
      errorOutput:
        result.message ||
        stderr.trim() ||
        result.status?.description ||
        'Judge0 internal error.',
      timeMs,
      memoryKb,
    };
  }

  if (statusId === 3 && actualNormalized === expectedNormalized) {
    return {
      passed: true,
      verdict: 'Accepted',
      actualOutput: actualNormalized,
      errorOutput: '',
      timeMs,
      memoryKb,
    };
  }

  return {
    passed: false,
    verdict: 'Wrong Answer',
    actualOutput: actualNormalized,
    errorOutput: stderr.trim(),
    timeMs,
    memoryKb,
  };
}
