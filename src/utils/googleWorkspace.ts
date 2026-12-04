import {
  KmCategory,
  KmDatabaseState,
  KmTopic,
  ScheduleSlot,
  TeacherProfile,
  WorkloadItem,
} from '../types/km';
import { getAppsScriptWritePassword, getAuthToken } from './authSession';
import {
  fromGoogleSheetsRows,
  fromRelationalDatabaseTables,
  RELATIONAL_SHEET_NAMES,
  RelationalTables,
  toRelationalDatabaseTables,
  validateAppsScriptUrl,
} from './kmLogic';

export interface DriveFileSummary {
  id: string;
  name: string;
  mimeType: string;
  webViewLink?: string;
  thumbnailLink?: string;
  createdTime?: string;
}

export interface AppsScriptPingResult {
  ok: true;
  spreadsheetId: string;
  spreadsheetTitle: string;
  spreadsheetUrl: string;
  sheetNames: string[];
  passwordConfigured?: boolean;
}

type AppsScriptAction =
  | 'ping'
  | 'verifyPassword'
  | 'setupScriptPassword'
  | 'changeScriptPassword'
  | 'pushDatabase'
  | 'pullDatabase'
  | 'upsertRow'
  | 'deleteRow'
  | 'listDriveFiles'
  | 'uploadDriveFile'
  | 'deleteDriveFile'
  | 'createKmDoc';

async function callAppsScript<T>(
  scriptUrl: string,
  action: AppsScriptAction,
  payload: Record<string, unknown>
): Promise<T> {
  const check = validateAppsScriptUrl(scriptUrl);
  if (!check.valid) {
    throw new Error(check.error || 'กรุณาระบุ Web App URL ของ Google Apps Script');
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  const token = getAuthToken();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch('/api/apps-script', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      scriptUrl: check.url,
      action,
      payload,
    }),
  });

  const data = (await res.json()) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || 'ไม่สามารถติดต่อ Google Apps Script ได้');
  }
  return data;
}

function resolveWritePassword(explicitPassword?: string): string {
  const pw = (explicitPassword ?? getAppsScriptWritePassword()).trim();
  if (!pw) {
    throw new Error(
      'กรุณาระบุรหัสผ่าน Google Sheets (Apps Script Write Password) ก่อนแก้ไข เพิ่ม หรือลบข้อมูล'
    );
  }
  return pw;
}

export async function testAppsScriptConnection(
  scriptUrl: string,
  spreadsheetId?: string
): Promise<AppsScriptPingResult> {
  return callAppsScript<AppsScriptPingResult>(scriptUrl, 'ping', {
    spreadsheetId: spreadsheetId?.trim() || undefined,
  });
}

export async function verifyAppsScriptWritePassword(
  scriptUrl: string,
  password: string
): Promise<void> {
  await callAppsScript<{ ok: true; verified: boolean }>(scriptUrl, 'verifyPassword', {
    password: resolveWritePassword(password),
  });
}

export async function setupAppsScriptWritePassword(
  scriptUrl: string,
  newPassword: string
): Promise<void> {
  await callAppsScript<{ ok: true; passwordConfigured: boolean }>(
    scriptUrl,
    'setupScriptPassword',
    {
      newPassword,
    }
  );
}

export async function changeAppsScriptWritePassword(
  scriptUrl: string,
  oldPassword: string,
  newPassword: string
): Promise<void> {
  await callAppsScript<{ ok: true; passwordConfigured: boolean }>(
    scriptUrl,
    'changeScriptPassword',
    {
      oldPassword,
      newPassword,
    }
  );
}

export async function pushToGoogleSheets(
  scriptUrl: string,
  spreadsheetId: string,
  state: KmDatabaseState,
  scriptPassword?: string
): Promise<{ updatedRows: number; sheetTitle: string }> {
  const tables = toRelationalDatabaseTables(state);
  const res = await callAppsScript<{
    ok: true;
    updatedRows: number;
    sheetTitle?: string;
  }>(scriptUrl, 'pushDatabase', {
    spreadsheetId: spreadsheetId.trim(),
    password: resolveWritePassword(scriptPassword),
    tables,
  });

  return {
    updatedRows: res.updatedRows ?? 0,
    sheetTitle: res.sheetTitle || RELATIONAL_SHEET_NAMES.join(', '),
  };
}

export async function pullFromGoogleSheets(
  scriptUrl: string,
  spreadsheetId: string,
  currentState: KmDatabaseState
): Promise<{
  categories: KmCategory[];
  topics: KmTopic[];
  schedule: ScheduleSlot[];
  workload: WorkloadItem[];
  profile: TeacherProfile;
  sheetTitle: string;
}> {
  const res = await callAppsScript<{
    ok: true;
    tables?: Partial<RelationalTables>;
    legacyRows?: string[][];
    sheetTitle?: string;
  }>(scriptUrl, 'pullDatabase', {
    spreadsheetId: spreadsheetId.trim(),
  });

  if (res.legacyRows && (!res.tables || Object.keys(res.tables).length === 0)) {
    const topics = fromGoogleSheetsRows(
      res.legacyRows,
      currentState.topics,
      currentState.categories
    );
    return {
      categories: currentState.categories,
      topics,
      schedule: currentState.schedule,
      workload: currentState.workload,
      profile: currentState.profile,
      sheetTitle: res.sheetTitle || 'Sheet1',
    };
  }

  const restored = fromRelationalDatabaseTables(res.tables ?? {}, currentState);
  return {
    ...restored,
    sheetTitle: res.sheetTitle || RELATIONAL_SHEET_NAMES.join(', '),
  };
}

interface GvizResponse {
  status?: string;
  table?: {
    cols?: Array<{ label?: string; id?: string }>;
    rows?: Array<{ c?: Array<{ v?: unknown; f?: string } | null> }>;
  };
}

function parseGvizPayload(rawText: string): string[][] {
  const start = rawText.indexOf('{');
  const end = rawText.lastIndexOf('}');
  if (start < 0 || end <= start) {
    throw new Error('รูปแบบข้อมูลจาก Google Sheets ไม่ถูกต้อง');
  }
  const parsed = JSON.parse(rawText.slice(start, end + 1)) as GvizResponse;
  if (parsed.status === 'error' || !parsed.table) {
    throw new Error('ไม่สามารถอ่านชีตจาก Google Sheets ได้');
  }
  const cols = parsed.table.cols ?? [];
  const rows = parsed.table.rows ?? [];
  const header = cols.map((c) => String(c.label || c.id || '').trim());
  const hasRealHeader = header.some((h) => h.length > 0 && !/^[A-Z]+$/.test(h));
  const dataRows = rows.map((r) =>
    (r.c ?? []).map((cell) => {
      if (!cell) return '';
      if (cell.f !== undefined && cell.f !== null) return String(cell.f);
      if (cell.v !== undefined && cell.v !== null) return String(cell.v);
      return '';
    })
  );
  return hasRealHeader ? [header, ...dataRows] : dataRows;
}

export async function pullFromPublicGoogleSheetGviz(
  spreadsheetId: string,
  currentState: KmDatabaseState
): Promise<{
  categories: KmCategory[];
  topics: KmTopic[];
  schedule: ScheduleSlot[];
  workload: WorkloadItem[];
  profile: TeacherProfile;
  sheetTitle: string;
}> {
  const cleanId = spreadsheetId.trim();
  if (!cleanId) {
    throw new Error('กรุณาระบุ Google Spreadsheet ID');
  }

  const tables: Partial<RelationalTables> = {};
  const loadedSheets: string[] = [];

  await Promise.all(
    RELATIONAL_SHEET_NAMES.map(async (sheetName) => {
      const url = `https://docs.google.com/spreadsheets/d/${encodeURIComponent(
        cleanId
      )}/gviz/tq?tqx=out:json&headers=1&sheet=${encodeURIComponent(sheetName)}`;
      const res = await fetch(url);
      if (!res.ok) return;
      const txt = await res.text();
      try {
        const matrix = parseGvizPayload(txt);
        if (matrix.length >= 2) {
          tables[sheetName] = matrix;
          loadedSheets.push(sheetName);
        }
      } catch {
        // Ignore missing optional sheet
      }
    })
  );

  if (loadedSheets.length === 0) {
    throw new Error(
      'ไม่พบชีตฐานข้อมูล (Categories, Menus, Menu_Content, Evidence_Items, Schedule, Profile_Workload) หรือสเปรดชีตไม่ได้เปิดแชร์แบบสาธารณะ'
    );
  }

  const restored = fromRelationalDatabaseTables(tables, currentState);
  return {
    ...restored,
    sheetTitle: loadedSheets.join(', '),
  };
}

export async function listDriveKmFiles(
  scriptUrl: string,
  folderId?: string
): Promise<DriveFileSummary[]> {
  const res = await callAppsScript<{ ok: true; files?: DriveFileSummary[] }>(
    scriptUrl,
    'listDriveFiles',
    { folderId: folderId?.trim() || '' }
  );
  return res.files ?? [];
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('ไม่สามารถอ่านไฟล์ที่เลือกได้'));
    reader.readAsDataURL(file);
  });
}

export async function uploadFileToDrive(
  scriptUrl: string,
  file: File,
  folderId?: string,
  scriptPassword?: string
): Promise<DriveFileSummary> {
  const base64Data = await fileToBase64(file);
  const res = await callAppsScript<{ ok: true; file: DriveFileSummary }>(
    scriptUrl,
    'uploadDriveFile',
    {
      fileName: file.name,
      mimeType: file.type || 'application/octet-stream',
      base64Data,
      folderId: folderId?.trim() || '',
      password: resolveWritePassword(scriptPassword),
    }
  );
  return res.file;
}

export async function deleteDriveFile(
  scriptUrl: string,
  fileId: string,
  scriptPassword?: string
): Promise<void> {
  await callAppsScript<{ ok: true }>(scriptUrl, 'deleteDriveFile', {
    fileId: fileId.trim(),
    password: resolveWritePassword(scriptPassword),
  });
}

export async function createKmGoogleDoc(
  scriptUrl: string,
  topic: KmTopic,
  teacherName: string,
  folderId?: string,
  scriptPassword?: string
): Promise<{ documentId: string; documentUrl: string }> {
  const bodyText = [
    `${topic.domainTitle} (${topic.indicatorCode})`,
    `หัวข้อ: ${topic.menuTitle}`,
    `ผู้จัดทำ: ${teacherName} · โรงเรียนนครสวรรค์`,
    `ปีการศึกษา ${topic.academicYear} · ปีงบประมาณ ${topic.fiscalYear}`,
    '',
    '1. คำอธิบายและวัตถุประสงค์',
    topic.description,
    ...topic.objectives.map((o, idx) => `   ${idx + 1}. ${o}`),
    '',
    '2. สรุปรายการหลักฐาน',
    ...topic.evidenceRows.map(
      (ev, idx) => `   ${idx + 1}. ${ev.title} (${ev.fileType}) - ${ev.status}`
    ),
    '',
    '3. ผลลัพธ์ที่เกิดกับนักเรียน',
    topic.studentOutcomes,
    '',
    '4. การสะท้อนผลและแนวทางพัฒนาต่อยอด',
    `จุดเด่นและความสำเร็จ: ${topic.reflection}`,
    ...(topic.improvementNotes
      ? [`สิ่งที่ควรปรับปรุงพัฒนา: ${topic.improvementNotes}`]
      : []),
    `แนวทางพัฒนาต่อยอด: ${topic.nextSteps}`,
  ].join('\n');

  const res = await callAppsScript<{
    ok: true;
    documentId: string;
    documentUrl: string;
  }>(scriptUrl, 'createKmDoc', {
    title: `KM_${topic.menuTitle}_${teacherName}_${topic.academicYear}`,
    bodyText,
    folderId: folderId?.trim() || '',
    password: resolveWritePassword(scriptPassword),
  });

  return {
    documentId: res.documentId,
    documentUrl: res.documentUrl,
  };
}
