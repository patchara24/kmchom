import * as XLSX from 'xlsx';
import {
  KmCategory,
  KmDatabaseState,
  KmTopic,
  ScheduleSlot,
  TeacherProfile,
  WorkloadItem,
} from '../types/km';
import {
  buildXlsxSheetData,
  fromRelationalDatabaseTables,
  generateMenuIdFromTitle,
  RELATIONAL_SHEET_NAMES,
  RelationalTables,
} from './kmLogic';

export function downloadKmWorkbookXlsx(state: KmDatabaseState): string {
  const {
    categoryRows,
    menuRows,
    menuContentRows,
    evidenceRows,
    scheduleRows,
    profileWorkloadRows,
  } = buildXlsxSheetData(state);

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(categoryRows), 'Categories');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(menuRows), 'Menus');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(menuContentRows), 'Menu_Content');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(evidenceRows), 'Evidence_Items');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(scheduleRows), 'Schedule');
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(profileWorkloadRows),
    'Profile_Workload'
  );

  const dateStr = new Date().toISOString().slice(0, 10);
  const fileName = `KM_ครูคศ3_โรงเรียนนครสวรรค์_${dateStr}.xlsx`;
  XLSX.writeFile(wb, fileName);
  return fileName;
}

export interface ParsedWorkbookImport {
  categories: KmCategory[];
  topics: KmTopic[];
  schedule: ScheduleSlot[];
  workload: WorkloadItem[];
  profile: TeacherProfile;
  importedCount: number;
  importSummaryLabel?: string;
}

function isLikelyCsvBuffer(buffer: ArrayBuffer, fileName?: string): boolean {
  if (fileName && fileName.toLowerCase().endsWith('.csv')) return true;
  const bytes = new Uint8Array(buffer);
  if (bytes.length < 4) return false;
  // ZIP (.xlsx) starts with PK\x03\x04; OLE2 (.xls) starts with D0 CF 11 E0
  const isZip = bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;
  const isOle = bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0;
  if (isZip || isOle) return false;
  const sample = new TextDecoder('utf-8').decode(bytes.slice(0, Math.min(bytes.length, 512)));
  return sample.includes(',') && (sample.includes('\n') || sample.includes('\r'));
}

export async function parseKmWorkbookFile(
  file: File,
  currentState: KmDatabaseState
): Promise<ParsedWorkbookImport> {
  const buffer = await file.arrayBuffer();
  return parseKmWorkbookBuffer(buffer, currentState, file.name);
}

export function parseKmWorkbookBuffer(
  buffer: ArrayBuffer,
  currentState: KmDatabaseState,
  fileName?: string
): ParsedWorkbookImport {
  let wb: XLSX.WorkBook;
  if (isLikelyCsvBuffer(buffer, fileName)) {
    const text = new TextDecoder('utf-8').decode(buffer).replace(/^\uFEFF/, '');
    wb = XLSX.read(text, { type: 'string' });
  } else {
    wb = XLSX.read(buffer, { type: 'array' });
  }

  if (!wb.SheetNames.length) {
    throw new Error('ไม่พบชีตข้อมูลในไฟล์ Excel (.xlsx) หรือ CSV');
  }

  // Check if workbook uses multi-sheet relational format (Categories / Menus / Menu_Content)
  const hasRelationalMenus =
    wb.SheetNames.includes('Menus') || wb.SheetNames.includes('Menu_Content');
  if (hasRelationalMenus) {
    const tables: Partial<RelationalTables> = {};
    for (const sheetName of RELATIONAL_SHEET_NAMES) {
      const sheet = wb.Sheets[sheetName];
      if (!sheet) continue;
      const matrix = XLSX.utils.sheet_to_json<(string | number | boolean | null)[]>(sheet, {
        header: 1,
        defval: '',
      });
      tables[sheetName] = matrix.map((row) => row.map((cell) => String(cell ?? '')));
    }

    const restored = fromRelationalDatabaseTables(tables, currentState);
    const menuCount = Math.max(0, (tables.Menus?.length ?? 1) - 1);
    const catCount = Math.max(0, (tables.Categories?.length ?? 1) - 1);
    const importedCount = menuCount || catCount || restored.topics.length;
    if (importedCount === 0) {
      throw new Error('ไฟล์ Excel ไม่มีข้อมูลแถวสำหรับนำเข้า');
    }

    return {
      ...restored,
      importedCount,
      importSummaryLabel: `${restored.topics.length} เมนู / ${restored.categories.length} หมวดหมู่`,
    };
  }

  // Check standalone Categories sheet or CSV (e.g. category_id,category_title,indicators_label)
  const firstSheetName = wb.SheetNames.includes('Categories') ? 'Categories' : wb.SheetNames[0];
  const sheet = wb.Sheets[firstSheetName];
  const matrix = XLSX.utils.sheet_to_json<(string | number | boolean | null)[]>(sheet, {
    header: 1,
    defval: '',
  });
  const headerLower = (matrix[0] ?? []).map((cell) => String(cell ?? '').trim().toLowerCase());
  const isCategoriesSheet =
    firstSheetName === 'Categories' ||
    (headerLower.includes('category_id') && headerLower.includes('category_title'));

  if (isCategoriesSheet) {
    const stringMatrix = matrix.map((row) => row.map((cell) => String(cell ?? '')));
    const restored = fromRelationalDatabaseTables({ Categories: stringMatrix }, currentState);
    const catCount = Math.max(0, stringMatrix.filter((r, idx) => idx > 0 && String(r[0] ?? '').trim()).length);
    if (catCount === 0) {
      throw new Error('ไม่พบแถวหมวดหมู่ (Categories) สำหรับนำเข้า');
    }
    const catById = new Map(restored.categories.map((c) => [c.id, c]));
    const syncedTopics = currentState.topics.map((t) => {
      const cat = catById.get(t.domainId);
      if (!cat) return t;
      return {
        ...t,
        domainTitle: cat.title,
        indicatorCountLabel: cat.indicatorsLabel,
      };
    });
    return {
      categories: restored.categories,
      topics: syncedTopics,
      schedule: currentState.schedule,
      workload: currentState.workload,
      profile: currentState.profile,
      importedCount: catCount,
      importSummaryLabel: `หมวดหมู่ ${restored.categories.length} รายการ`,
    };
  }

  // Legacy single-sheet fallback (also allows creating new menus from rows)
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet);
  if (!rows.length) {
    throw new Error('ไฟล์ Excel หรือ CSV ไม่มีข้อมูลแถวสำหรับนำเข้า');
  }

  const byId = new Map(currentState.topics.map((t) => [t.id, t]));
  const categories = [...currentState.categories];
  const catByTitle = new Map(categories.map((c) => [c.title, c]));
  let importedCount = 0;

  for (const row of rows) {
    const rawTitle = String(row['ชื่อเมนู'] ?? row['menu_title'] ?? '').trim();
    const rawId = String(row['menu_id'] ?? row['รหัสเมนู'] ?? row['topic_id'] ?? '').trim();
    const id =
      rawId ||
      (rawTitle
        ? generateMenuIdFromTitle(rawTitle, Array.from(byId.keys()))
        : '');
    if (!id) continue;

    const existing = byId.get(id);
    const menuTitle = rawTitle || existing?.menuTitle || id;
    const domainTitle = String(
      row['ด้าน'] ?? row['category_title'] ?? existing?.domainTitle ?? categories[0]?.title ?? 'หมวดหมู่ทั่วไป'
    ).trim();
    const matchedCat =
      categories.find((c) => c.id === String(row['category_id'] ?? '').trim()) ??
      catByTitle.get(domainTitle) ??
      categories[0];

    const academicYear = String(row['ปีการศึกษา'] ?? row['academic_year'] ?? existing?.academicYear ?? '2568').trim();
    const fiscalYear = String(row['ปีงบประมาณ'] ?? row['fiscal_year'] ?? existing?.fiscalYear ?? '2569').trim();
    const description = String(row['คำอธิบาย'] ?? row['description'] ?? existing?.description ?? '');
    const studentOutcomes = String(row['ผลลัพธ์ที่เกิดกับนักเรียน'] ?? row['student_outcomes'] ?? existing?.studentOutcomes ?? '');
    const reflection = String(row['การสะท้อนผล'] ?? row['reflection'] ?? existing?.reflection ?? '');
    const improvementNotes = String(
      row['สิ่งที่ควรปรับปรุงพัฒนา'] ?? row['improvement_notes'] ?? existing?.improvementNotes ?? ''
    );
    const nextSteps = String(row['แนวทางพัฒนาต่อยอด'] ?? row['next_steps'] ?? existing?.nextSteps ?? '');
    const rawStatus = String(row['สถานะ'] ?? row['status'] ?? existing?.status ?? 'กำลังดำเนินการ');
    const status =
      rawStatus === 'ครบถ้วน' || rawStatus === 'กำลังดำเนินการ' || rawStatus === 'รอตรวจสอบ'
        ? rawStatus
        : existing?.status ?? 'กำลังดำเนินการ';

    const objStr = String(row['วัตถุประสงค์'] ?? '').trim();
    const objectives = objStr
      ? objStr.split(';').map((s) => s.trim()).filter(Boolean)
      : existing?.objectives ?? ['เพื่อพัฒนาคุณภาพการจัดการเรียนรู้'];

    byId.set(id, {
      id,
      domainId: matchedCat?.id ?? existing?.domainId ?? 'km03',
      domainTitle: matchedCat?.title ?? domainTitle,
      indicatorCountLabel: matchedCat?.indicatorsLabel ?? existing?.indicatorCountLabel ?? 'ตัวชี้วัด',
      indicatorCode: String(row['รหัสตัวชี้วัด'] ?? row['indicator_code'] ?? existing?.indicatorCode ?? ''),
      menuTitle,
      academicYear,
      fiscalYear,
      description,
      objectives,
      evidenceRows: existing?.evidenceRows ?? [],
      attachments: existing?.attachments ?? [],
      studentOutcomes,
      studentMetrics: existing?.studentMetrics ?? [],
      reflection,
      improvementNotes,
      nextSteps,
      status,
      workspaceLinks: {
        driveFolderUrl: String(row['ลิงก์_Google_Drive'] ?? existing?.workspaceLinks.driveFolderUrl ?? ''),
        sheetsUrl: String(row['ลิงก์_Google_Sheets'] ?? existing?.workspaceLinks.sheetsUrl ?? ''),
        docsUrl: String(row['ลิงก์_Google_Docs'] ?? existing?.workspaceLinks.docsUrl ?? ''),
        slidesUrl: String(row['ลิงก์_Google_Slides'] ?? existing?.workspaceLinks.slidesUrl ?? ''),
        canvaUrl: String(row['ลิงก์_Canva'] ?? row['canva_url'] ?? existing?.workspaceLinks.canvaUrl ?? ''),
      },
      updatedAt: new Date().toISOString().slice(0, 10),
    });
    importedCount += 1;
  }

  return {
    categories,
    topics: Array.from(byId.values()),
    schedule: currentState.schedule,
    workload: currentState.workload,
    profile: currentState.profile,
    importedCount,
    importSummaryLabel: `${importedCount} เมนู`,
  };
}
