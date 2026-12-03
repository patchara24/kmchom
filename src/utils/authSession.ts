export interface ServerAuthStatus {
  mode: 'env' | 'claimed' | 'unconfigured';
  needsSetup: boolean;
  canChangeInApp: boolean;
  authenticated: boolean;
}

// Keep tokens and write passwords strictly in JS memory (never localStorage/sessionStorage)
let inMemoryAuthToken = '';
let inMemoryAuthExpiresAt = 0;
let inMemoryScriptWritePassword = '';
let cachedAuthStatus: ServerAuthStatus = {
  mode: 'unconfigured',
  needsSetup: true,
  canChangeInApp: true,
  authenticated: false,
};

export function getAuthToken(): string {
  if (!inMemoryAuthToken) return '';
  if (inMemoryAuthExpiresAt > 0 && Date.now() >= inMemoryAuthExpiresAt) {
    inMemoryAuthToken = '';
    inMemoryAuthExpiresAt = 0;
    return '';
  }
  return inMemoryAuthToken;
}

export function isAdminUnlocked(): boolean {
  return Boolean(getAuthToken());
}

export function getCachedAuthStatus(): ServerAuthStatus {
  return {
    ...cachedAuthStatus,
    authenticated: isAdminUnlocked(),
  };
}

export function getAppsScriptWritePassword(): string {
  return inMemoryScriptWritePassword;
}

export function setAppsScriptWritePassword(password: string): void {
  inMemoryScriptWritePassword = password;
}

export function lockAdminSession(): void {
  inMemoryAuthToken = '';
  inMemoryAuthExpiresAt = 0;
  inMemoryScriptWritePassword = '';
  cachedAuthStatus = {
    ...cachedAuthStatus,
    authenticated: false,
  };
}

export async function fetchAuthStatus(): Promise<ServerAuthStatus> {
  const token = getAuthToken();
  const headers: Record<string, string> = {};
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const res = await fetch('/api/auth/status', { headers });
  const data = (await res.json()) as Partial<ServerAuthStatus>;
  cachedAuthStatus = {
    mode:
      data.mode === 'env' || data.mode === 'claimed' || data.mode === 'unconfigured'
        ? data.mode
        : 'unconfigured',
    needsSetup: Boolean(data.needsSetup),
    canChangeInApp: data.canChangeInApp ?? true,
    authenticated: Boolean(data.authenticated) && Boolean(token),
  };
  if (token && !cachedAuthStatus.authenticated) {
    inMemoryAuthToken = '';
    inMemoryAuthExpiresAt = 0;
  }
  return getCachedAuthStatus();
}

export async function claimInitialAdminPassword(
  password: string
): Promise<ServerAuthStatus> {
  const res = await fetch('/api/auth/setup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password }),
  });
  const data = (await res.json()) as {
    ok?: boolean;
    token?: string;
    expiresAt?: number;
    status?: Partial<ServerAuthStatus>;
    error?: string;
  };
  if (!res.ok || !data.token) {
    throw new Error(data.error || 'ไม่สามารถตั้งค่ารหัสผ่านเริ่มต้นได้');
  }
  inMemoryAuthToken = data.token;
  inMemoryAuthExpiresAt = data.expiresAt ?? 0;
  cachedAuthStatus = {
    mode: data.status?.mode ?? 'claimed',
    needsSetup: false,
    canChangeInApp: data.status?.canChangeInApp ?? true,
    authenticated: true,
  };
  return getCachedAuthStatus();
}

export async function loginAdminWithPassword(
  password: string
): Promise<ServerAuthStatus> {
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password }),
  });
  const data = (await res.json()) as {
    ok?: boolean;
    token?: string;
    expiresAt?: number;
    status?: Partial<ServerAuthStatus>;
    error?: string;
  };
  if (!res.ok || !data.token) {
    throw new Error(data.error || 'รหัสผ่านไม่ถูกต้อง');
  }
  inMemoryAuthToken = data.token;
  inMemoryAuthExpiresAt = data.expiresAt ?? 0;
  cachedAuthStatus = {
    mode: data.status?.mode ?? cachedAuthStatus.mode,
    needsSetup: false,
    canChangeInApp: data.status?.canChangeInApp ?? cachedAuthStatus.canChangeInApp,
    authenticated: true,
  };
  return getCachedAuthStatus();
}

export async function changeServerAdminPassword(
  currentPassword: string,
  newPassword: string
): Promise<void> {
  const token = getAuthToken();
  if (!token) {
    throw new Error('กรุณาปลดล็อกสิทธิ์ผู้ดูแลระบบก่อนเปลี่ยนรหัสผ่าน');
  }
  const res = await fetch('/api/auth/change-password', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ currentPassword, newPassword }),
  });
  const data = (await res.json()) as { ok?: boolean; error?: string };
  if (!res.ok) {
    throw new Error(data.error || 'ไม่สามารถเปลี่ยนรหัสผ่านได้');
  }
}
