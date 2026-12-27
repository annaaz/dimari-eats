import test from 'node:test';
import assert from 'node:assert/strict';
import { formatNumericInput, formatNumericInputForEditing, normalizeNumericInput } from '../src/lib/number-input';

test('numeric input: normalizes grouped integer currency', () => {
  assert.equal(normalizeNumericInput('Rp 12.500', false), '12500');
  assert.equal(formatNumericInput('12500', false), '12.500');
});

test('numeric input: accepts Indonesian and decimal-point fractions', () => {
  assert.equal(normalizeNumericInput('1.234,5', true), '1234,5');
  assert.equal(normalizeNumericInput('1.25', true), '1.25');
  assert.equal(formatNumericInput('1234.5', true), '1.234,5');
});

test('numeric input: groups digits while editing and preserves an unfinished decimal', () => {
  assert.equal(normalizeNumericInput('12.345', true), '12345');
  assert.equal(formatNumericInputForEditing('12345', false), '12.345');
  assert.equal(formatNumericInputForEditing('1234,', true), '1.234,');
  assert.equal(formatNumericInputForEditing('1234,5', true), '1.234,5');
});
