import assert from 'node:assert/strict';
import test from 'node:test';
import { canTransition } from './lifecycle.js';

test('validates assignment, return and disposal transitions', () => {
  assert.equal(canTransition('available', 'assigned'), true);
  assert.equal(canTransition('assigned', 'assigned'), false);
  assert.equal(canTransition('assigned', 'available'), true);
  assert.equal(canTransition('available', 'disposed'), false);
  assert.equal(canTransition('retired', 'disposed'), true);
  assert.equal(canTransition('disposed', 'available'), false);
});
