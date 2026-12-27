import test from 'node:test';
import assert from 'node:assert/strict';
import { createSessionToken, passwordMatches, safeRedirectPath, verifySessionToken } from '../src/lib/auth';

const originalEnv = {
  authSecret: process.env.AUTH_SECRET,
  ownerPassword: process.env.OWNER_PASSWORD,
  employeePassword: process.env.EMPLOYEE_PASSWORD,
};

test('auth: signs sessions and rejects changed or malformed tokens', () => {
  process.env.AUTH_SECRET = 'test-secret-with-at-least-32-bytes';
  try {
    const token = createSessionToken('owner');
    assert.equal(verifySessionToken(token)?.role, 'owner');
    assert.equal(verifySessionToken(`${token}x`), null);
    assert.equal(verifySessionToken('malformed'), null);
  } finally {
    if (originalEnv.authSecret === undefined) delete process.env.AUTH_SECRET;
    else process.env.AUTH_SECRET = originalEnv.authSecret;
  }
});

test('auth: checks the selected account password without exposing which part failed', () => {
  process.env.OWNER_PASSWORD = 'owner-test-password';
  process.env.EMPLOYEE_PASSWORD = 'employee-test-password';
  try {
    assert.equal(passwordMatches('owner', 'owner-test-password'), true);
    assert.equal(passwordMatches('employee', 'employee-test-password'), true);
    assert.equal(passwordMatches('owner', 'employee-test-password'), false);
  } finally {
    if (originalEnv.ownerPassword === undefined) delete process.env.OWNER_PASSWORD;
    else process.env.OWNER_PASSWORD = originalEnv.ownerPassword;
    if (originalEnv.employeePassword === undefined) delete process.env.EMPLOYEE_PASSWORD;
    else process.env.EMPLOYEE_PASSWORD = originalEnv.employeePassword;
  }
});

test('auth: accepts only safe local redirect paths', () => {
  assert.equal(safeRedirectPath('/history?from=2026-12-01'), '/history?from=2026-12-01');
  assert.equal(safeRedirectPath('//example.com'), '/');
  assert.equal(safeRedirectPath('/login'), '/');
});
