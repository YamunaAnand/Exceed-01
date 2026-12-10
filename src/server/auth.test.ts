import assert from 'node:assert/strict';
import test from 'node:test';
import { hashPinAsync, verifyMemberPinAsync } from './auth.ts';

test('verifyMemberPinAsync accepts exact PIN, trimmed/invisible-char variants, and space-collapsed PINs', async () => {
  const storedHash = await hashPinAsync('7391');
  assert.equal(await verifyMemberPinAsync('7391', storedHash), true);
  assert.equal(await verifyMemberPinAsync(' 7391\u200B\uFEFF ', storedHash), true);
  assert.equal(await verifyMemberPinAsync('73 91', storedHash), true);
  assert.equal(await verifyMemberPinAsync('7392', storedHash), false);
  assert.equal(await verifyMemberPinAsync('', storedHash), false);
});
