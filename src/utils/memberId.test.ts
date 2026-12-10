import assert from 'node:assert/strict';
import test from 'node:test';
import {
  formatCredentialsCsv,
  formatCredentialsText,
  generateBatchMemberDrafts,
  generateNextMemberId,
  generateNumericPin,
} from './memberId.ts';

test('generateNextMemberId starts at 101 and increments above highest existing role ID', () => {
  assert.equal(generateNextMemberId('student', []), 'STU-101');
  assert.equal(generateNextMemberId('teacher', []), 'TCH-101');

  assert.equal(
    generateNextMemberId('student', ['ADM-001', 'tch-101', 'stu-101', 'STU-103']),
    'STU-104'
  );
  assert.equal(
    generateNextMemberId('teacher', ['ADM-001', 'TCH-101', 'TCH-105']),
    'TCH-106'
  );
});

test('generateNumericPin produces 4 non-trivial numeric digits', () => {
  for (let i = 0; i < 25; i += 1) {
    const pin = generateNumericPin(4);
    assert.match(pin, /^\d{4}$/);
    assert.notEqual(new Set(pin.split('')).size, 1);
    assert.equal('01234567890'.includes(pin), false);
    assert.equal('98765432109'.includes(pin), false);
  }
});

test('generateBatchMemberDrafts creates sequential non-colliding IDs with custom names and random or shared PINs', () => {
  const randomDrafts = generateBatchMemberDrafts({
    role: 'student',
    count: 3,
    existingMemberIds: ['STU-101', 'STU-102'],
    namesText: 'Riya Sharma\nKenji Sato',
    pinMode: 'random',
  });

  assert.equal(randomDrafts.length, 3);
  assert.deepEqual(
    randomDrafts.map((d) => d.memberId),
    ['STU-103', 'STU-104', 'STU-105']
  );
  assert.deepEqual(
    randomDrafts.map((d) => d.name),
    ['Riya Sharma', 'Kenji Sato', 'Student 105']
  );
  for (const draft of randomDrafts) {
    assert.match(draft.pin, /^\d{4}$/);
  }

  const sharedDrafts = generateBatchMemberDrafts({
    role: 'teacher',
    count: 2,
    existingMemberIds: ['TCH-101'],
    pinMode: 'shared',
    sharedPin: '8421',
  });
  assert.deepEqual(
    sharedDrafts.map((d) => d.memberId),
    ['TCH-102', 'TCH-103']
  );
  assert.deepEqual(
    sharedDrafts.map((d) => d.pin),
    ['8421', '8421']
  );
});

test('formatCredentialsCsv escapes cells and prevents formula injection', () => {
  const csv = formatCredentialsCsv([
    {
      memberId: 'STU-101',
      name: '=SUM(A1:A2)',
      role: 'student',
      pin: '4829',
      action: 'created',
    },
  ]);

  assert.ok(csv.includes('Member ID,Name,Role,PIN,Status'));
  assert.ok(csv.includes(`"STU-101","'=SUM(A1:A2)","student","4829","Created"`));

  const text = formatCredentialsText([
    {
      memberId: 'TCH-102',
      name: 'Prof. Sato',
      role: 'teacher',
      pin: '7391',
      action: 'reset',
    },
  ]);
  assert.equal(text, 'TCH-102 | Prof. Sato | teacher | PIN: 7391');
});
