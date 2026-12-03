import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  AdminAuthManager,
  hashPasscode,
  signSessionToken,
  validateNewPasscodeStrength,
  verifyPasscodeHash,
  verifyPlainPasscodeConstantTime,
  verifySessionToken,
} from './serverAuth';

test('hashPasscode and verifyPasscodeHash verify matching passcodes and reject mismatches', () => {
  const cred = hashPasscode('NSSC-2569-Secure');
  assert.equal(cred.salt.length, 32);
  assert.equal(cred.hash.length, 128);
  assert.equal(verifyPasscodeHash('NSSC-2569-Secure', cred), true);
  assert.equal(verifyPasscodeHash('wrong-passcode', cred), false);
  assert.equal(verifyPasscodeHash('', cred), false);
});

test('verifyPlainPasscodeConstantTime checks equal vs unequal strings safely', () => {
  assert.equal(verifyPlainPasscodeConstantTime('secret-123', 'secret-123'), true);
  assert.equal(verifyPlainPasscodeConstantTime('secret-124', 'secret-123'), false);
  assert.equal(verifyPlainPasscodeConstantTime('short', 'secret-123'), false);
  assert.equal(verifyPlainPasscodeConstantTime('', 'secret-123'), false);
});

test('validateNewPasscodeStrength enforces minimum 6 non-whitespace characters', () => {
  assert.equal(validateNewPasscodeStrength('12345').valid, false);
  assert.equal(validateNewPasscodeStrength('   abc   ').valid, false);
  assert.equal(validateNewPasscodeStrength('123456').valid, true);
  assert.equal(validateNewPasscodeStrength('a'.repeat(129)).valid, false);
});

test('signSessionToken and verifySessionToken reject tampered and expired tokens', () => {
  const secret = 'test-hmac-secret-key-0123456789';
  const now = 1_700_000_000_000;
  const { token } = signSessionToken(secret, 60_000, now);

  const valid = verifySessionToken(token, secret, now + 30_000);
  assert.ok(valid);
  assert.equal(valid.role, 'admin');

  assert.equal(verifySessionToken(token, secret, now + 60_001), null);
  assert.equal(verifySessionToken(`${token}tampered`, secret, now + 1000), null);
  assert.equal(verifySessionToken(token, 'different-secret', now + 1000), null);
});

test('AdminAuthManager supports first-run claim, single-claim guard, login, bearer verification, and password rotation', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'km-auth-test-'));
  const storePath = path.join(tmpDir, '.km-auth.json');

  try {
    const manager = new AdminAuthManager({
      storePath,
      sessionSecret: 'unit-test-session-secret',
      getEnvPasscode: () => '',
    });

    assert.deepEqual(manager.getStatus(), {
      mode: 'unconfigured',
      needsSetup: true,
      canChangeInApp: true,
    });

    const loginBeforeSetup = manager.login('any-pass');
    assert.equal(loginBeforeSetup.ok, false);
    assert.equal(loginBeforeSetup.status, 409);

    const claimResult = manager.claimInitialPasscode('teacher-km-2569');
    assert.equal(claimResult.ok, true);
    assert.ok(claimResult.token);
    assert.equal(
      manager.verifyAuthorizationHeader(`Bearer ${claimResult.token}`),
      true
    );
    assert.equal(manager.verifyAuthorizationHeader('Bearer invalid.token'), false);

    // Second claim must be rejected (409)
    const secondClaim = manager.claimInitialPasscode('attacker-pass');
    assert.equal(secondClaim.ok, false);
    assert.equal(secondClaim.status, 409);

    // Reload from disk confirms persistence
    const reloaded = new AdminAuthManager({
      storePath,
      sessionSecret: 'unit-test-session-secret',
      getEnvPasscode: () => '',
    });
    assert.equal(reloaded.getStatus().mode, 'claimed');
    assert.equal(reloaded.login('wrong-password').ok, false);
    const okLogin = reloaded.login('teacher-km-2569');
    assert.equal(okLogin.ok, true);
    assert.ok(okLogin.token);

    // Rotate password
    assert.equal(reloaded.changePasscode('wrong-old', 'new-pass-2569').ok, false);
    assert.equal(reloaded.changePasscode('teacher-km-2569', 'new-pass-2569').ok, true);
    assert.equal(reloaded.login('teacher-km-2569').ok, false);
    assert.equal(reloaded.login('new-pass-2569').ok, true);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('AdminAuthManager prioritizes KM_ADMIN_PASSCODE env secret over disk store', () => {
  const manager = new AdminAuthManager({
    storePath: null,
    sessionSecret: 'env-test-secret',
    getEnvPasscode: () => 'env-super-pass',
  });

  assert.deepEqual(manager.getStatus(), {
    mode: 'env',
    needsSetup: false,
    canChangeInApp: false,
  });
  assert.equal(manager.claimInitialPasscode('override').status, 409);
  assert.equal(manager.login('wrong').ok, false);
  const res = manager.login('env-super-pass');
  assert.equal(res.ok, true);
  assert.ok(res.token);
  assert.equal(manager.changePasscode('env-super-pass', 'new-123').ok, false);
});
