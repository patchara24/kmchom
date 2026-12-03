import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export interface StoredPasswordCredential {
  salt: string;
  hash: string;
  updatedAt: string;
}

export interface SessionTokenPayload {
  role: 'admin';
  iat: number;
  exp: number;
}

const DEFAULT_TOKEN_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours

export function hashPasscode(
  passcode: string,
  saltHex?: string
): { salt: string; hash: string } {
  const salt = saltHex ?? crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(passcode, salt, 64);
  return {
    salt,
    hash: derived.toString('hex'),
  };
}

export function verifyPasscodeHash(
  candidate: string,
  stored: Pick<StoredPasswordCredential, 'salt' | 'hash'>
): boolean {
  if (!candidate || !stored.salt || !stored.hash) return false;
  try {
    const derived = crypto.scryptSync(candidate, stored.salt, 64);
    const expected = Buffer.from(stored.hash, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function verifyPlainPasscodeConstantTime(
  candidate: string,
  configuredPasscode: string
): boolean {
  if (!candidate || !configuredPasscode) return false;
  const candidateHash = crypto.createHash('sha256').update(candidate, 'utf8').digest();
  const configuredHash = crypto
    .createHash('sha256')
    .update(configuredPasscode, 'utf8')
    .digest();
  return crypto.timingSafeEqual(candidateHash, configuredHash);
}

export function validateNewPasscodeStrength(passcode: string): {
  valid: boolean;
  error?: string;
} {
  const trimmed = passcode.trim();
  if (trimmed.length < 6) {
    return {
      valid: false,
      error: 'รหัสผ่านต้องมีความยาวอย่างน้อย 6 ตัวอักษร',
    };
  }
  if (passcode.length > 128) {
    return {
      valid: false,
      error: 'รหัสผ่านต้องไม่เกิน 128 ตัวอักษร',
    };
  }
  return { valid: true };
}

export function signSessionToken(
  secret: string,
  ttlMs = DEFAULT_TOKEN_TTL_MS,
  nowMs = Date.now()
): { token: string; expiresAt: number } {
  const expiresAt = nowMs + ttlMs;
  const payload: SessionTokenPayload = {
    role: 'admin',
    iat: nowMs,
    exp: expiresAt,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sigB64 = crypto
    .createHmac('sha256', secret)
    .update(payloadB64)
    .digest('base64url');
  return {
    token: `${payloadB64}.${sigB64}`,
    expiresAt,
  };
}

export function verifySessionToken(
  token: string,
  secret: string,
  nowMs = Date.now()
): SessionTokenPayload | null {
  if (!token || !secret) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return null;

  try {
    const expectedSigB64 = crypto
      .createHmac('sha256', secret)
      .update(payloadB64)
      .digest('base64url');
    const actualBuf = Buffer.from(sigB64, 'utf8');
    const expectedBuf = Buffer.from(expectedSigB64, 'utf8');
    if (actualBuf.length !== expectedBuf.length) return null;
    if (!crypto.timingSafeEqual(actualBuf, expectedBuf)) return null;

    const decoded = JSON.parse(
      Buffer.from(payloadB64, 'base64url').toString('utf8')
    ) as Partial<SessionTokenPayload>;
    if (
      decoded.role !== 'admin' ||
      typeof decoded.exp !== 'number' ||
      decoded.exp <= nowMs
    ) {
      return null;
    }
    return {
      role: 'admin',
      iat: typeof decoded.iat === 'number' ? decoded.iat : nowMs,
      exp: decoded.exp,
    };
  } catch {
    return null;
  }
}

export class AdminAuthManager {
  private readonly storePath: string | null;
  private readonly sessionSecret: string;
  private cachedClaimed: StoredPasswordCredential | null = null;
  private readonly getEnvPasscode: () => string;

  constructor(options?: {
    storePath?: string | null;
    sessionSecret?: string;
    getEnvPasscode?: () => string;
  }) {
    this.storePath =
      options?.storePath === undefined
        ? path.join(process.cwd(), '.km-auth.json')
        : options.storePath;
    this.sessionSecret =
      options?.sessionSecret ||
      process.env.KM_SESSION_SECRET ||
      crypto.randomBytes(32).toString('hex');
    this.getEnvPasscode =
      options?.getEnvPasscode ?? (() => (process.env.KM_ADMIN_PASSCODE ?? '').trim());
    this.loadFromDisk();
  }

  private loadFromDisk(): void {
    if (!this.storePath) return;
    try {
      if (!fs.existsSync(this.storePath)) return;
      const raw = fs.readFileSync(this.storePath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<StoredPasswordCredential>;
      if (
        typeof parsed.salt === 'string' &&
        typeof parsed.hash === 'string' &&
        parsed.salt.length > 0 &&
        parsed.hash.length > 0
      ) {
        this.cachedClaimed = {
          salt: parsed.salt,
          hash: parsed.hash,
          updatedAt:
            typeof parsed.updatedAt === 'string'
              ? parsed.updatedAt
              : new Date().toISOString(),
        };
      }
    } catch {
      this.cachedClaimed = null;
    }
  }

  private saveToDisk(cred: StoredPasswordCredential): void {
    this.cachedClaimed = cred;
    if (!this.storePath) return;
    const tmpPath = `${this.storePath}.${process.pid}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(cred, null, 2), {
      encoding: 'utf8',
      mode: 0o600,
    });
    fs.renameSync(tmpPath, this.storePath);
  }

  getStatus(): {
    mode: 'env' | 'claimed' | 'unconfigured';
    needsSetup: boolean;
    canChangeInApp: boolean;
  } {
    if (this.getEnvPasscode()) {
      return {
        mode: 'env',
        needsSetup: false,
        canChangeInApp: false,
      };
    }
    if (this.cachedClaimed) {
      return {
        mode: 'claimed',
        needsSetup: false,
        canChangeInApp: true,
      };
    }
    return {
      mode: 'unconfigured',
      needsSetup: true,
      canChangeInApp: true,
    };
  }

  claimInitialPasscode(passcode: string): {
    ok: boolean;
    token?: string;
    expiresAt?: number;
    error?: string;
    status?: number;
  } {
    if (this.getEnvPasscode() || this.cachedClaimed) {
      return {
        ok: false,
        status: 409,
        error: 'มีการตั้งค่ารหัสผ่านผู้ดูแลระบบไว้แล้ว กรุณาเข้าสู่ระบบด้วยรหัสผ่านเดิม',
      };
    }
    const check = validateNewPasscodeStrength(passcode);
    if (!check.valid) {
      return { ok: false, status: 400, error: check.error };
    }
    const { salt, hash } = hashPasscode(passcode);
    this.saveToDisk({
      salt,
      hash,
      updatedAt: new Date().toISOString(),
    });
    const issued = signSessionToken(this.sessionSecret);
    return {
      ok: true,
      token: issued.token,
      expiresAt: issued.expiresAt,
    };
  }

  login(passcode: string): {
    ok: boolean;
    token?: string;
    expiresAt?: number;
    error?: string;
    status?: number;
  } {
    const status = this.getStatus();
    if (status.needsSetup) {
      return {
        ok: false,
        status: 409,
        error: 'ยังไม่ได้ตั้งรหัสผ่านผู้ดูแลระบบ กรุณาตั้งรหัสผ่านครั้งแรกก่อนเข้าใช้งาน',
      };
    }
    const envPass = this.getEnvPasscode();
    const valid = envPass
      ? verifyPlainPasscodeConstantTime(passcode, envPass)
      : this.cachedClaimed
        ? verifyPasscodeHash(passcode, this.cachedClaimed)
        : false;

    if (!valid) {
      return {
        ok: false,
        status: 401,
        error: 'รหัสผ่านไม่ถูกต้อง กรุณาลองใหม่อีกครั้ง',
      };
    }
    const issued = signSessionToken(this.sessionSecret);
    return {
      ok: true,
      token: issued.token,
      expiresAt: issued.expiresAt,
    };
  }

  changePasscode(
    currentPasscode: string,
    newPasscode: string
  ): {
    ok: boolean;
    error?: string;
    status?: number;
  } {
    if (this.getEnvPasscode()) {
      return {
        ok: false,
        status: 400,
        error:
          'รหัสผ่านถูกกำหนดผ่านค่า Secrets (KM_ADMIN_PASSCODE) บนเซิร์ฟเวอร์ หากต้องการเปลี่ยนกรุณาแก้ไขที่การตั้งค่า Secrets',
      };
    }
    if (!this.cachedClaimed) {
      return {
        ok: false,
        status: 409,
        error: 'ยังไม่ได้ตั้งรหัสผ่านเริ่มต้น',
      };
    }
    if (!verifyPasscodeHash(currentPasscode, this.cachedClaimed)) {
      return {
        ok: false,
        status: 401,
        error: 'รหัสผ่านเดิมไม่ถูกต้อง',
      };
    }
    const check = validateNewPasscodeStrength(newPasscode);
    if (!check.valid) {
      return { ok: false, status: 400, error: check.error };
    }
    const { salt, hash } = hashPasscode(newPasscode);
    this.saveToDisk({
      salt,
      hash,
      updatedAt: new Date().toISOString(),
    });
    return { ok: true };
  }

  verifyAuthorizationHeader(authHeader: string | undefined): boolean {
    if (!authHeader) return false;
    const match = authHeader.match(/^Bearer\s+(.+)$/i);
    if (!match) return false;
    return verifySessionToken(match[1].trim(), this.sessionSecret) !== null;
  }
}
