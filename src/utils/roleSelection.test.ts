import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getRoleMismatchError,
  getRoleSelectionOption,
  ROLE_SELECTION_OPTIONS,
} from './roleSelection.ts';

test('ROLE_SELECTION_OPTIONS covers student, teacher, and admin roles', () => {
  assert.deepEqual(
    ROLE_SELECTION_OPTIONS.map((o) => o.role),
    ['student', 'teacher', 'admin']
  );
  assert.equal(getRoleSelectionOption('student').idPlaceholder, 'STU-101');
  assert.equal(getRoleSelectionOption('teacher').idPlaceholder, 'TCH-101');
  assert.equal(getRoleSelectionOption('admin').idPlaceholder, 'ADM-001');
});

test('getRoleMismatchError allows matching roles and reports clear message on mismatch', () => {
  assert.equal(getRoleMismatchError('student', 'student'), null);
  assert.equal(getRoleMismatchError('teacher', 'teacher'), null);
  assert.equal(getRoleMismatchError('admin', 'admin'), null);
  assert.equal(getRoleMismatchError('student', undefined), null);

  assert.equal(
    getRoleMismatchError('student', 'teacher'),
    'This ID belongs to a student account. Switch to Student to sign in.'
  );
  assert.equal(
    getRoleMismatchError('admin', 'student'),
    'This ID belongs to an admin account. Switch to Admin to sign in.'
  );
});
