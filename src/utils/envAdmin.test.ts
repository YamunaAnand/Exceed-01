import assert from 'node:assert/strict';
import test from 'node:test';
import {
  cleanEnvSecret,
  cleanPinInput,
  envPinsMatch,
  getMemberIdLookupCandidates,
  memberIdsMatch,
  normalizeMemberId,
  parseEnvAdminConfig,
} from './envAdmin.ts';

test('cleanEnvSecret trims whitespace, strips quotes/backticks/invisible chars/KEY prefixes, and rejects placeholders', () => {
  assert.equal(cleanEnvSecret('  "ADM-001"  '), 'ADM-001');
  assert.equal(cleanEnvSecret(" '4829' "), '4829');
  assert.equal(cleanEnvSecret(' `9481` '), '9481');
  assert.equal(cleanEnvSecret(' “9481” '), '9481');
  assert.equal(cleanEnvSecret(' \\"9481\\" '), '9481');
  assert.equal(cleanEnvSecret('9481\u200B\uFEFF'), '9481');
  assert.equal(cleanEnvSecret('ADMIN_PIN="9481"', 'ADMIN_PIN'), '9481');
  assert.equal(
    cleanEnvSecret('export ADMIN_MEMBER_ID="adm-001"', 'ADMIN_MEMBER_ID'),
    'adm-001'
  );
  assert.equal(cleanEnvSecret('""'), '');
  assert.equal(cleanEnvSecret('MY_ADMIN_MEMBER_ID'), '');
  assert.equal(cleanEnvSecret('ADMIN_PIN=ADMIN_PIN', 'ADMIN_PIN'), '');
});

test('normalizeMemberId and memberIdsMatch accept case, whitespace, quotes, and hyphen variants', () => {
  assert.equal(normalizeMemberId(' adm–001 '), 'ADM-001');
  assert.equal(normalizeMemberId(' ADM 001 '), 'ADM001');
  assert.equal(memberIdsMatch('adm-001', '"ADM-001"'), true);
  assert.equal(memberIdsMatch('ADM001', 'ADM-001'), true);
  assert.equal(memberIdsMatch('adm 001', 'ADM-001'), true);
  assert.equal(memberIdsMatch('a1', 'A-1'), true);
  assert.equal(memberIdsMatch('ADM-002', 'ADM-001'), false);
});

test('envPinsMatch accepts formatted/invisible-char matches and rejects wrong or empty PINs', () => {
  assert.equal(cleanPinInput(' 9481\u200B '), '9481');
  assert.equal(envPinsMatch('9481', '9481'), true);
  assert.equal(envPinsMatch(' 9481 ', '"9481"'), true);
  assert.equal(envPinsMatch('94 81', '9481'), true);
  assert.equal(envPinsMatch('9481\u200B', 'ADMIN_PIN="9481"'), true);
  assert.equal(envPinsMatch('9482', '9481'), false);
  assert.equal(envPinsMatch('', '9481'), false);
});

test('getMemberIdLookupCandidates produces hyphenated and compact lookup keys', () => {
  const candidates = getMemberIdLookupCandidates('stu101');
  assert.ok(candidates.includes('STU101'));
  assert.ok(candidates.includes('STU-101'));
});

test('parseEnvAdminConfig handles quoted/prefixed env values and rejects empty/placeholder configs', () => {
  const parsed = parseEnvAdminConfig({
    ADMIN_MEMBER_ID: ' ADMIN_MEMBER_ID="adm-001" ',
    ADMIN_PIN: ' “9481”\u200B ',
  });
  assert.deepEqual(parsed, { memberId: 'ADM-001', pin: '9481' });

  assert.equal(
    parseEnvAdminConfig({ ADMIN_MEMBER_ID: '""', ADMIN_PIN: '1234' }),
    null
  );
  assert.equal(
    parseEnvAdminConfig({ ADMIN_MEMBER_ID: 'ADM-001', ADMIN_PIN: '' }),
    null
  );
});
