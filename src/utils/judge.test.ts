import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildJudge0Config,
  DEFAULT_JUDGE0_API_URL,
  encodeBase64Utf8,
  evaluateJudge0Result,
  JAVA_LANGUAGE_ID,
  normalizeJudge0BaseUrl,
  normalizeOutput,
  ONLINECOMPILER_JAVA_LANGUAGE_ID,
  pickJavaLanguageId,
} from './judge';

test('JAVA_LANGUAGE_ID and ONLINECOMPILER_JAVA_LANGUAGE_ID match expected Java IDs', () => {
  assert.equal(JAVA_LANGUAGE_ID, 62);
  assert.equal(ONLINECOMPILER_JAVA_LANGUAGE_ID, 91);
});

test('buildJudge0Config defaults to OnlineCompiler endpoint and uses X-Auth-Token without RapidAPI headers', () => {
  const config = buildJudge0Config({
    JUDGE0_API_KEY: 'test-token-123',
  });
  assert.equal(config.baseUrl, DEFAULT_JUDGE0_API_URL);
  assert.equal(config.baseUrl, 'https://api.onlinecompiler.io/api/judge0');
  assert.equal(config.headers['Content-Type'], 'application/json');
  assert.equal(config.headers['X-Auth-Token'], 'test-token-123');
  assert.equal('X-RapidAPI-Key' in config.headers, false);
  assert.equal('X-RapidAPI-Host' in config.headers, false);
});

test('buildJudge0Config cleans quoted secrets and normalizes incomplete OnlineCompiler URLs', () => {
  assert.equal(
    normalizeJudge0BaseUrl('"https://api.onlinecompiler.io"'),
    'https://api.onlinecompiler.io/api/judge0'
  );
  assert.equal(
    normalizeJudge0BaseUrl('https://onlinecompiler.io/api/judge0/submissions'),
    'https://api.onlinecompiler.io/api/judge0'
  );
  const config = buildJudge0Config({
    JUDGE0_API_URL: 'JUDGE0_API_URL="https://api.onlinecompiler.io/"',
    JUDGE0_API_KEY: 'JUDGE0_API_KEY="my-secret-token"',
  });
  assert.equal(config.baseUrl, 'https://api.onlinecompiler.io/api/judge0');
  assert.equal(config.headers['X-Auth-Token'], 'my-secret-token');
});

test('buildJudge0Config respects custom JUDGE0_API_URL and strips trailing slashes or /submissions', () => {
  const config = buildJudge0Config({
    JUDGE0_API_URL: 'https://custom.judge0.example/api/judge0/submissions///',
    JUDGE0_API_KEY: '  ',
  });
  assert.equal(config.baseUrl, 'https://custom.judge0.example/api/judge0');
  assert.equal('X-Auth-Token' in config.headers, false);
});

test('pickJavaLanguageId picks OpenJDK entry from OnlineCompiler /languages list without matching JavaScript', () => {
  const picked = pickJavaLanguageId([
    { id: 102, name: 'JavaScript (Node.js 24)' },
    { id: 91, name: 'Java (OpenJDK 25)' },
    { id: 113, name: 'Python (3.14)' },
  ]);
  assert.equal(picked, 91);
});

test('normalizeOutput strips trailing spaces, CR, and final newlines', () => {
  assert.equal(normalizeOutput('42  \r\nhello \n\n'), '42\nhello');
});

test('evaluateJudge0Result marks matching stdout with status 3 as Accepted', () => {
  const evaluated = evaluateJudge0Result(
    {
      status: { id: 3, description: 'Accepted' },
      stdout: encodeBase64Utf8('0 1\n'),
      time: '0.125',
      memory: 34200,
    },
    '0 1',
    true
  );

  assert.equal(evaluated.passed, true);
  assert.equal(evaluated.verdict, 'Accepted');
  assert.equal(evaluated.actualOutput, '0 1');
  assert.equal(evaluated.timeMs, 125);
  assert.equal(evaluated.memoryKb, 34200);
});

test('evaluateJudge0Result detects Compilation Error (status 6)', () => {
  const evaluated = evaluateJudge0Result(
    {
      status: { id: 6, description: 'Compilation Error' },
      compile_output: encodeBase64Utf8('Main.java:4: error: ; expected'),
    },
    '10',
    true
  );

  assert.equal(evaluated.passed, false);
  assert.equal(evaluated.verdict, 'Compilation Error');
  assert.match(evaluated.errorOutput, /error: ; expected/);
});

test('evaluateJudge0Result detects Wrong Answer when output differs', () => {
  const evaluated = evaluateJudge0Result(
    {
      status: { id: 3, description: 'Accepted' },
      stdout: '99\n',
    },
    '100',
    false
  );

  assert.equal(evaluated.passed, false);
  assert.equal(evaluated.verdict, 'Wrong Answer');
  assert.equal(evaluated.actualOutput, '99');
});
