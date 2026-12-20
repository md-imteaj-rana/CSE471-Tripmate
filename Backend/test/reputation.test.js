// Unit tests for the Travel Guide badge rule (F16). Run from Backend: node --test test/reputation.test.js
import assert from 'node:assert/strict';
import test from 'node:test';
import { qualifiesForTravelGuide } from '../src/utils/reputation.js';

test('badge needs >= 10 completed trips AND average >= 3.5', () => {
  assert.equal(qualifiesForTravelGuide(10, 3.5), true);
  assert.equal(qualifiesForTravelGuide(12, 4.9), true);
  assert.equal(qualifiesForTravelGuide(9, 5), false);
  assert.equal(qualifiesForTravelGuide(10, 3.4), false);
  assert.equal(qualifiesForTravelGuide(0, 0), false);
});
