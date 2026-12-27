import { expect, test } from '@jest/globals';
import { add } from './add';

// smoke.yml expects 2 passed and 1 skipped.
test('adds positive numbers', () => {
  expect(add(1, 2)).toBe(3);
});

test('adds negative numbers', () => {
  expect(add(-1, -2)).toBe(-3);
});

test.skip('is reported as skipped', () => {});
