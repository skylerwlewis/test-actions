import { expect, test } from 'vitest';
import { add } from './add';

// smoke.yml expects 3 passed and 1 skipped.
test('adds positive numbers', () => {
  expect(add(1, 2)).toBe(3);
});

test('adds negative numbers', () => {
  expect(add(-1, -2)).toBe(-3);
});

test('adds zero', () => {
  expect(add(1, 0)).toBe(1);
});

test.skip('is reported as skipped', () => {});
