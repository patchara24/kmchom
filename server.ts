import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';
import { AdminAuthManager } from './src/utils/serverAuth.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const authManager = new AdminAuthManager();
const loginAttempts = new Map<string, { count: number; resetAt: number }>();

function checkLoginRateLimit(ip: string): { allowed: boolean; retryAfterSec?: number } {
  const now = Date.now();
  const entry = loginAttempts.get(ip);
  if (!entry || now > entry.resetAt) {
    loginAttempts.set(ip, { count: 1, resetAt: now + 5 * 60 * 1000 });
    return { allowed: true };
  }
  if (entry.count >= 15) {
    return { allowed: false, retryAfterSec: Math.ceil((entry.resetAt - now) / 1000) };
  }
  entry.count += 1;
  return { allowed: true };
}

function clearLoginRateLimit(ip: string): void {
  loginAttempts.delete(ip);
}

const app = express();
app.use(express.json({ limit: '15mb' }));

// Shared Gemini client utility on server-side with mandatory telemetry header
function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

// Admin Auth Status & Endpoints
app.get('/api/auth/status', (req, res) => {
  const status = authManager.getStatus();
  const authenticated = authManager.verifyAuthorizationHeader(req.headers.authorization);
  res.json({
    ...status,
    authenticated,
  });
});

app.post('/api/auth/setup', (req, res) => {
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const result = authManager.claimInitialPasscode(password);
  if (!result.ok) {
    res.status(result.status ?? 400).json({ error: result.error });
    return;
  }
  res.json({
    ok: true,
    token: result.token,
    expiresAt: result.expiresAt,
    status: authManager.getStatus(),
  });
});

app.post('/api/auth/login', (req, res) => {
  const ip = req.ip || 'unknown';
  const rate = checkLoginRateLimit(ip);
  if (!rate.allowed) {
    res.status(429).json({
      error: `ลองใส่รหัสผ่านผิดเกินกำหนด กรุณารออีก ${rate.retryAfterSec ?? 60} วินาที`,
    });
    return;
  }
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const result = authManager.login(password);
  if (!result.ok) {
    res.status(result.status ?? 401).json({ error: result.error });
    return;
  }
  clearLoginRateLimit(ip);
  res.json({
    ok: true,
    token: result.token,
    expiresAt: result.expiresAt,
    status: authManager.getStatus(),
  });
});

app.post('/api/auth/change-password', (req, res) => {
  if (!authManager.verifyAuthorizationHeader(req.headers.authorization)) {
    res.status(401).json({ error: 'กรุณาเข้าสู่ระบบด้วยรหัสผ่านผู้ดูแลระบบก่อนดำเนินการ' });
    return;
  }
  const currentPassword =
    typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
  const newPassword =
    typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
  const result = authManager.changePasscode(currentPassword, newPassword);
  if (!result.ok) {
    res.status(result.status ?? 400).json({ error: result.error });
    return;
  }
  res.json({ ok: true });
});

const NSSC_FALLBACK_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <rect width="64" height="64" rx="12" fill="#742B90"/>
  <circle cx="32" cy="32" r="23" fill="none" stroke="#FFFFFF" stroke-width="2.5"/>
  <path d="M32 14 L38 24 L46 24 L40 31 L43 42 L32 36 L21 42 L24 31 L18 24 L26 24 Z" fill="#FFFFFF"/>
  <text x="32" y="53" text-anchor="middle" fill="#FFFFFF" font-size="8" font-weight="700" font-family="sans-serif">นว</text>
</svg>`;

app.get('/api/school-logo', async (_req, res) => {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    const upstream = await fetch('https://www.nssc.ac.th/main/logo-nw', {
      signal: controller.signal,
    });
    clearTimeout(timer);
    const contentType = upstream.headers.get('content-type') || '';
    if (upstream.ok && contentType.startsWith('image/')) {
      const buf = Buffer.from(await upstream.arrayBuffer());
      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.send(buf);
      return;
    }
  } catch {
    // Fallback to crisp NSSC inline SVG crest
  }
  res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.send(NSSC_FALLBACK_SVG);
});

const ALLOWED_APPS_SCRIPT_ACTIONS = new Set([
  'ping',
  'verifyPassword',
  'setupScriptPassword',
  'changeScriptPassword',
  'pushDatabase',
  'pullDatabase',
  'upsertRow',
  'deleteRow',
  'listDriveFiles',
  'uploadDriveFile',
  'deleteDriveFile',
  'createKmDoc',
]);

const PROTECTED_APPS_SCRIPT_ACTIONS = new Set([
  'verifyPassword',
  'setupScriptPassword',
  'changeScriptPassword',
  'pushDatabase',
  'upsertRow',
  'deleteRow',
  'uploadDriveFile',
  'deleteDriveFile',
  'createKmDoc',
]);

function validateAppsScriptEndpoint(rawUrl: string): URL | null {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:') return null;
    if (parsed.hostname !== 'script.google.com') return null;
    if (
      !parsed.pathname.startsWith('/macros/') ||
      (!parsed.pathname.endsWith('/exec') && !parsed.pathname.endsWith('/dev'))
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

// Proxy requests to user's Google Apps Script Web App with strict URL, action, and admin Bearer checks
app.post('/api/apps-script', async (req, res) => {
  const scriptUrl = typeof req.body?.scriptUrl === 'string' ? req.body.scriptUrl : '';
  const action = typeof req.body?.action === 'string' ? req.body.action : '';
  const payload = req.body?.payload ?? {};

  const parsedUrl = validateAppsScriptEndpoint(scriptUrl);
  if (!parsedUrl) {
    res.status(400).json({
      error:
        'Web App URL ของ Google Apps Script ไม่ถูกต้อง (ต้องเป็น https://script.google.com/macros/.../exec)',
    });
    return;
  }

  if (!ALLOWED_APPS_SCRIPT_ACTIONS.has(action)) {
    res.status(400).json({ error: 'คำสั่ง Apps Script ไม่ถูกต้อง' });
    return;
  }

  if (
    PROTECTED_APPS_SCRIPT_ACTIONS.has(action) &&
    !authManager.verifyAuthorizationHeader(req.headers.authorization)
  ) {
    res.status(401).json({
      error: 'กรุณาปลดล็อกรหัสผ่านผู้ดูแลระบบก่อนแก้ไข เพิ่ม หรือลบข้อมูลบน Google Sheets',
    });
    return;
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20000);
    const upstream = await fetch(parsedUrl.toString(), {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify({ action, payload }),
      redirect: 'follow',
      signal: controller.signal,
    });
    clearTimeout(timer);

    const contentType = upstream.headers.get('content-type') || '';
    const textBody = await upstream.text();
    if (!upstream.ok || contentType.includes('text/html')) {
      res.status(403).json({
        error:
          'ไม่สามารถเชื่อมต่อ Google Apps Script ได้ กรุณาตรวจสอบว่า Deploy เป็น Web App และตั้งค่า Who has access เป็น Anyone (ทุกคน)',
      });
      return;
    }

    const parsed = JSON.parse(textBody) as { ok?: boolean; error?: string };
    if (parsed.ok === false) {
      res.status(400).json({
        error: parsed.error || 'Google Apps Script แจ้งข้อผิดพลาดในการดำเนินการ',
      });
      return;
    }

    res.json(parsed);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'ไม่สามารถเชื่อมต่อ Google Apps Script ได้';
    res.status(502).json({ error: message });
  }
});

// Proxy public/shared Google Sheets xlsx export cleanly with strict ID validation
app.get('/api/google-sheet-export/:spreadsheetId', async (req, res) => {
  const rawId = typeof req.params.spreadsheetId === 'string' ? req.params.spreadsheetId.trim() : '';
  if (!/^[a-zA-Z0-9_-]{10,120}$/.test(rawId)) {
    res.status(400).json({ error: 'รูปแบบ Google Spreadsheet ID ไม่ถูกต้อง' });
    return;
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    const exportUrl = `https://docs.google.com/spreadsheets/d/${encodeURIComponent(rawId)}/export?format=xlsx`;
    const upstream = await fetch(exportUrl, {
      signal: controller.signal,
      redirect: 'follow',
    });
    clearTimeout(timer);

    const contentType = upstream.headers.get('content-type') || '';
    if (!upstream.ok || contentType.includes('text/html')) {
      res.status(403).json({
        error:
          'ไม่สามารถเข้าถึงสเปรดชีตแบบสาธารณะได้ กรุณาตรวจสอบว่าตั้งค่าแชร์เป็น "ทุกคนที่มีลิงก์สามารถดูได้" หรือเข้าสู่ระบบ Google',
      });
      return;
    }

    const buf = Buffer.from(await upstream.arrayBuffer());
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.send(buf);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'ไม่สามารถดึงข้อมูลจาก Google Sheets ได้';
    res.status(502).json({ error: message });
  }
});

// Server-side Gemini Search Grounding endpoint using gemini-4-hydrogen + googleSearch
app.post('/api/search-km', async (req, res) => {
  try {
    const query = typeof req.body?.query === 'string' ? req.body.query.trim() : '';
    const contextTitle =
      typeof req.body?.contextTitle === 'string' ? req.body.contextTitle.trim() : '';

    if (!query) {
      res.status(400).json({ error: 'กรุณาระบุคำค้นหาที่ต้องการสืบค้น' });
      return;
    }

    const ai = getGeminiClient();
    const prompt = contextTitle
      ? `คุณคือผู้เชี่ยวชาญด้านการจัดการความรู้ (KM) และเกณฑ์วิทยฐานะครู คศ.3 (ว9/2564 PA) สำหรับครูโรงเรียนนครสวรรค์ หัวข้อที่กำลังจัดทำคือ "${contextTitle}" คำถามคือ: ${query} กรุณาตอบเป็นภาษาไทยอย่างเป็นระบบ กระชับ นำไปใช้เขียนรายงานและรวบรวมหลักฐานได้จริง`
      : `คุณคือผู้เชี่ยวชาญด้านการจัดการความรู้ (KM) และเกณฑ์วิทยฐานะครู คศ.3 (ว9/2564 PA) กรุณาตอบคำถามต่อไปนี้เป็นภาษาไทยอย่างเป็นระบบและอ้างอิงข้อมูลปัจจุบัน: ${query}`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        tools: [{ googleSearch: {} }],
      },
    });

    const rawChunks =
      response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
    const sources: Array<{ title: string; uri: string }> = [];
    for (const chunk of rawChunks) {
      const web = (chunk as { web?: { title?: string; uri?: string } }).web;
      if (web?.uri) {
        sources.push({
          title: web.title || web.uri,
          uri: web.uri,
        });
      }
    }

    res.json({
      text: response.text || 'ไม่พบข้อมูลที่เกี่ยวข้อง',
      sources,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการสืบค้นข้อมูล';
    res.status(500).json({ error: message });
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, allowedHosts: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*path}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`NSSC KM server listening on http://0.0.0.0:${port}`);
  });
}

startServer();
