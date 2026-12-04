import {
  DomainId,
  EvidenceRow,
  EvidenceStatus,
  KmCategory,
  KmDatabaseState,
  KmTopic,
  ScheduleSlot,
  TeacherProfile,
  WorkloadItem,
} from '../types/km';

export interface DashboardMetrics {
  totalMenus: number;
  completedMenus: number;
  inProgressMenus: number;
  totalEvidenceRows: number;
  totalAttachments: number;
  totalTeachingHours: number;
  completionPercent: number;
  domainStats: Array<{
    domainId: DomainId;
    title: string;
    indicatorsLabel: string;
    menuCount: number;
    completedCount: number;
    evidenceCount: number;
  }>;
}

export function generateMenuIdFromTitle(
  menuTitle: string,
  existingIds: string[] = [],
  fallbackPrefix = 'menu'
): string {
  const normalized = menuTitle
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\p{M}\s_-]+/gu, '')
    .replace(/[\s_]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');

  const base = normalized || fallbackPrefix;
  const taken = new Set(existingIds.map((id) => id.trim()).filter(Boolean));
  if (!taken.has(base)) {
    return base;
  }
  let counter = 2;
  while (taken.has(`${base}-${counter}`)) {
    counter += 1;
  }
  return `${base}-${counter}`;
}

export function generateCategoryIdFromTitle(
  categoryTitle: string,
  existingIds: string[] = []
): string {
  return generateMenuIdFromTitle(categoryTitle, existingIds, 'cat');
}

export function isSystemNavCategory(categoryId: string): boolean {
  const id = categoryId.trim().toLowerCase();
  return id === 'home' || id === 'profile' || id.startsWith('group-');
}

export function formatCategoryIndicatorsLabel(categoryId: string, label: string): string {
  const trimmed = label.trim();
  if (trimmed) return trimmed;
  if (categoryId === 'domain1') return '4 เมนูหลัก';
  if (categoryId === 'domain2') return '3 เมนูหลัก';
  if (categoryId === 'domain3') return '3 เมนูหลัก';
  if (categoryId === 'domain4') return '2 เมนูหลัก';
  return 'หมวดหมู่เพิ่มเติม';
}

export function computeDashboardMetrics(state: KmDatabaseState): DashboardMetrics {
  const totalMenus = state.topics.length;
  const completedMenus = state.topics.filter((t) => t.status === 'ครบถ้วน').length;
  const inProgressMenus = state.topics.filter((t) => t.status !== 'ครบถ้วน').length;
  const totalEvidenceRows = state.topics.reduce((acc, t) => acc + t.evidenceRows.length, 0);
  const totalAttachments = state.topics.reduce((acc, t) => acc + t.attachments.length, 0);
  const totalTeachingHours = state.workload.reduce((acc, w) => acc + w.hoursPerWeek, 0);
  const completionPercent = totalMenus === 0 ? 0 : Math.round((completedMenus / totalMenus) * 100);

  const baseCategories: KmCategory[] =
    Array.isArray(state.categories) && state.categories.length > 0
      ? [...state.categories].sort((a, b) => a.sortOrder - b.sortOrder)
      : [
          { id: 'domain1', title: 'การจัดการเรียนรู้', indicatorsLabel: '4 เมนูหลัก', sortOrder: 1 },
          { id: 'domain2', title: 'การพัฒนาผู้เรียน', indicatorsLabel: '3 เมนูหลัก', sortOrder: 2 },
          { id: 'domain3', title: 'การพัฒนาวิชาชีพครู', indicatorsLabel: '3 เมนูหลัก', sortOrder: 3 },
          { id: 'domain4', title: 'ระบบสนับสนุนและดูแลผู้เรียน', indicatorsLabel: '2 เมนูหลัก', sortOrder: 4 },
        ];

  const knownIds = new Set(baseCategories.map((c) => c.id));
  const extraCategories: KmCategory[] = [];
  for (const topic of state.topics) {
    if (!knownIds.has(topic.domainId)) {
      knownIds.add(topic.domainId);
      extraCategories.push({
        id: topic.domainId,
        title: topic.domainTitle || topic.domainId,
        indicatorsLabel: topic.indicatorCountLabel || 'หมวดหมู่เพิ่มเติม',
        sortOrder: baseCategories.length + extraCategories.length + 1,
      });
    }
  }

  const allCategories = [...baseCategories, ...extraCategories];

  const domainStats = allCategories.map((cat) => {
    const items = state.topics.filter((t) => t.domainId === cat.id);
    return {
      domainId: cat.id,
      title: cat.title,
      indicatorsLabel: cat.indicatorsLabel,
      menuCount: items.length,
      completedCount: items.filter((t) => t.status === 'ครบถ้วน').length,
      evidenceCount: items.reduce((sum, t) => sum + t.evidenceRows.length, 0),
    };
  });

  return {
    totalMenus,
    completedMenus,
    inProgressMenus,
    totalEvidenceRows,
    totalAttachments,
    totalTeachingHours,
    completionPercent,
    domainStats,
  };
}

export function filterTopics(
  topics: KmTopic[],
  domainFilter: DomainId | 'all',
  searchQuery: string
): KmTopic[] {
  const q = searchQuery.trim().toLowerCase();
  return topics.filter((topic) => {
    if (domainFilter !== 'all' && topic.domainId !== domainFilter) {
      return false;
    }
    if (!q) return true;
    const inId = topic.id.toLowerCase().includes(q);
    const inTitle = topic.menuTitle.toLowerCase().includes(q);
    const inDesc = topic.description.toLowerCase().includes(q);
    const inDomain = topic.domainTitle.toLowerCase().includes(q);
    const inEvidence = topic.evidenceRows.some((e) => e.title.toLowerCase().includes(q));
    return inId || inTitle || inDesc || inDomain || inEvidence;
  });
}

export interface TopicValidationResult {
  valid: boolean;
  errors: Record<string, string>;
}

export function validateKmTopic(topic: KmTopic): TopicValidationResult {
  const errors: Record<string, string> = {};
  if (!topic.id.trim()) {
    errors.id = 'กรุณาระบุรหัสเมนู (menu_id)';
  }
  if (!topic.menuTitle.trim()) {
    errors.menuTitle = 'กรุณาระบุชื่อหัวข้อ / เมนู';
  }
  if (!topic.academicYear.trim()) {
    errors.academicYear = 'กรุณาระบุปีการศึกษา';
  }
  if (!topic.fiscalYear.trim()) {
    errors.fiscalYear = 'กรุณาระบุปีงบประมาณ';
  }
  if (!topic.description.trim()) {
    errors.description = 'กรุณากรอกคำอธิบายหัวข้อ';
  }
  if (topic.objectives.filter((o) => o.trim().length > 0).length === 0) {
    errors.objectives = 'กรุณาระบุวัตถุประสงค์อย่างน้อย 1 ข้อ';
  }
  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export interface NormalizedCanvaResult {
  valid: boolean;
  viewUrl: string;
  embedUrl: string;
  error?: string;
}

export function normalizeCanvaUrls(rawUrl: string): NormalizedCanvaResult {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return {
      valid: false,
      viewUrl: '',
      embedUrl: '',
      error: 'กรุณาระบุลิงก์งานออกแบบ Canva',
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(
      trimmed.startsWith('http://') || trimmed.startsWith('https://')
        ? trimmed
        : `https://${trimmed}`
    );
  } catch {
    return {
      valid: false,
      viewUrl: '',
      embedUrl: '',
      error: 'รูปแบบลิงก์ Canva ไม่ถูกต้อง',
    };
  }

  const host = parsed.hostname.toLowerCase();
  const isCanvaHost =
    host === 'canva.com' ||
    host.endsWith('.canva.com') ||
    host === 'canva.site' ||
    host.endsWith('.canva.site');

  if (!isCanvaHost) {
    return {
      valid: false,
      viewUrl: '',
      embedUrl: '',
      error: 'กรุณาใช้ลิงก์จาก canva.com หรือ canva.site เท่านั้น',
    };
  }

  const designMatch = parsed.pathname.match(/^\/design\/([^/]+)(?:\/([^/]+))?/);
  if (designMatch) {
    const designId = designMatch[1];
    const token =
      designMatch[2] &&
      designMatch[2] !== 'edit' &&
      designMatch[2] !== 'view' &&
      designMatch[2] !== 'watch'
        ? `/${designMatch[2]}`
        : '';
    const base = `https://www.canva.com/design/${designId}${token}/view`;
    return {
      valid: true,
      viewUrl: base,
      embedUrl: `${base}?embed`,
    };
  }

  const viewUrl = parsed.toString();
  return {
    valid: true,
    viewUrl,
    embedUrl: viewUrl,
  };
}

export const SHEETS_HEADERS = [
  'topic_id',
  'domain_id',
  'domain_title',
  'indicator_code',
  'menu_title',
  'academic_year',
  'fiscal_year',
  'status',
  'description',
  'objectives_pipe',
  'student_outcomes',
  'reflection',
  'next_steps',
  'drive_url',
  'sheets_url',
  'docs_url',
  'slides_url',
  'evidence_json',
  'updated_at',
  'improvement_notes',
  'canva_url',
] as const;

export function toGoogleSheetsRows(state: KmDatabaseState): string[][] {
  const header = [...SHEETS_HEADERS];
  const rows = state.topics.map((t) => [
    t.id,
    t.domainId,
    t.domainTitle,
    t.indicatorCode,
    t.menuTitle,
    t.academicYear,
    t.fiscalYear,
    t.status,
    t.description,
    t.objectives.join(' | '),
    t.studentOutcomes,
    t.reflection,
    t.nextSteps,
    t.workspaceLinks.driveFolderUrl,
    t.workspaceLinks.sheetsUrl,
    t.workspaceLinks.docsUrl,
    t.workspaceLinks.slidesUrl,
    JSON.stringify(t.evidenceRows),
    t.updatedAt,
    t.improvementNotes ?? '',
    t.workspaceLinks.canvaUrl ?? '',
  ]);
  return [header, ...rows];
}

export function fromGoogleSheetsRows(
  rows: string[][],
  currentTopics: KmTopic[],
  currentCategories: KmCategory[] = []
): KmTopic[] {
  if (!rows || rows.length < 2) return currentTopics;
  const byId = new Map(currentTopics.map((t) => [t.id, t]));
  const catMap = new Map(currentCategories.map((c) => [c.id, c]));
  const updatedList: KmTopic[] = [];

  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    if (!r || !r[0]) continue;
    const id = r[0].trim();
    const existing = byId.get(id);
    let parsedEvidence: EvidenceRow[] = existing?.evidenceRows ?? [];
    if (r[17]) {
      try {
        const candidate = JSON.parse(r[17]);
        if (Array.isArray(candidate)) {
          parsedEvidence = candidate;
        }
      } catch {
        // Keep existing evidence if JSON cell is malformed
      }
    }

    const domainId = (r[1]?.trim() || existing?.domainId || currentCategories[0]?.id || 'domain1') as DomainId;
    const catMeta = catMap.get(domainId);

    const status: EvidenceStatus =
      r[7] === 'ครบถ้วน' || r[7] === 'กำลังดำเนินการ' || r[7] === 'รอตรวจสอบ'
        ? r[7]
        : existing?.status ?? 'กำลังดำเนินการ';

    updatedList.push({
      id,
      domainId,
      domainTitle: r[2]?.trim() || catMeta?.title || existing?.domainTitle || 'หมวดหมู่ทั่วไป',
      indicatorCountLabel:
        catMeta?.indicatorsLabel ||
        existing?.indicatorCountLabel ||
        (domainId === 'domain1'
          ? '4 เมนูหลัก'
          : domainId === 'domain2'
          ? '3 เมนูหลัก'
          : domainId === 'domain3'
          ? '3 เมนูหลัก'
          : domainId === 'domain4'
          ? '2 เมนูหลัก'
          : 'หมวดหมู่เพิ่มเติม'),
      indicatorCode: r[3] ?? existing?.indicatorCode ?? '',
      menuTitle: r[4]?.trim() || existing?.menuTitle || id,
      academicYear: r[5]?.trim() || existing?.academicYear || '2568',
      fiscalYear: r[6]?.trim() || existing?.fiscalYear || '2569',
      status,
      description: r[8] ?? existing?.description ?? '',
      objectives: r[9]
        ? r[9]
            .split('|')
            .map((s) => s.trim())
            .filter(Boolean)
        : existing?.objectives ?? [],
      studentOutcomes: r[10] ?? existing?.studentOutcomes ?? '',
      studentMetrics: existing?.studentMetrics ?? [],
      reflection: r[11] ?? existing?.reflection ?? '',
      improvementNotes: r[19] ?? existing?.improvementNotes ?? '',
      nextSteps: r[12] ?? existing?.nextSteps ?? '',
      workspaceLinks: {
        driveFolderUrl: r[13] ?? existing?.workspaceLinks.driveFolderUrl ?? '',
        sheetsUrl: r[14] ?? existing?.workspaceLinks.sheetsUrl ?? '',
        docsUrl: r[15] ?? existing?.workspaceLinks.docsUrl ?? '',
        slidesUrl: r[16] ?? existing?.workspaceLinks.slidesUrl ?? '',
        canvaUrl: r[20] ?? existing?.workspaceLinks.canvaUrl ?? '',
      },
      evidenceRows: parsedEvidence,
      attachments: existing?.attachments ?? [],
      updatedAt: r[18] || new Date().toISOString().slice(0, 10),
    });
  }

  return updatedList.length > 0 ? updatedList : currentTopics;
}

export const RELATIONAL_SHEET_NAMES = [
  'Categories',
  'Menus',
  'Menu_Content',
  'Evidence_Items',
  'Schedule',
  'Profile_Workload',
] as const;

export type RelationalSheetName = (typeof RELATIONAL_SHEET_NAMES)[number];

export type RelationalTables = Record<RelationalSheetName, string[][]>;

export function toRelationalDatabaseTables(state: KmDatabaseState): RelationalTables {
  const categories = [...state.categories].sort((a, b) => a.sortOrder - b.sortOrder);

  const Categories: string[][] = [
    ['category_id', 'category_title', 'indicators_label', 'sort_order'],
    ...categories.map((c) => [c.id, c.title, c.indicatorsLabel, String(c.sortOrder)]),
  ];

  const Menus: string[][] = [
    [
      'menu_id',
      'category_id',
      'category_title',
      'indicator_code',
      'menu_title',
      'academic_year',
      'fiscal_year',
      'status',
      'sort_order',
      'updated_at',
    ],
    ...state.topics.map((t, index) => [
      t.id,
      t.domainId,
      t.domainTitle,
      t.indicatorCode,
      t.menuTitle,
      t.academicYear,
      t.fiscalYear,
      t.status,
      String(index + 1),
      t.updatedAt,
    ]),
  ];

  const Menu_Content: string[][] = [
    [
      'menu_id',
      'menu_title',
      'description',
      'objectives_pipe',
      'student_outcomes',
      'student_metrics_json',
      'reflection',
      'improvement_notes',
      'next_steps',
      'drive_url',
      'sheets_url',
      'docs_url',
      'slides_url',
      'canva_url',
      'updated_at',
    ],
    ...state.topics.map((t) => [
      t.id,
      t.menuTitle,
      t.description,
      t.objectives.join(' | '),
      t.studentOutcomes,
      JSON.stringify(t.studentMetrics ?? []),
      t.reflection,
      t.improvementNotes ?? '',
      t.nextSteps,
      t.workspaceLinks.driveFolderUrl,
      t.workspaceLinks.sheetsUrl,
      t.workspaceLinks.docsUrl,
      t.workspaceLinks.slidesUrl,
      t.workspaceLinks.canvaUrl ?? '',
      t.updatedAt,
    ]),
  ];

  const Evidence_Items: string[][] = [
    [
      'evidence_id',
      'menu_id',
      'menu_title',
      'title',
      'file_type',
      'recorded_date',
      'link_url',
      'status',
      'note',
    ],
    ...state.topics.flatMap((t) =>
      t.evidenceRows.map((ev) => [
        ev.id,
        t.id,
        t.menuTitle,
        ev.title,
        ev.fileType,
        ev.recordedDate,
        ev.linkUrl,
        ev.status,
        ev.note,
      ])
    ),
  ];

  const Schedule: string[][] = [
    ['slot_id', 'day', 'period', 'time_range', 'subject_code', 'subject_name', 'classroom', 'room', 'is_activity'],
    ...state.schedule.map((s) => [
      s.id,
      s.day,
      String(s.period),
      s.timeRange,
      s.subjectCode,
      s.subjectName,
      s.classroom,
      s.room,
      s.isActivity ? 'true' : 'false',
    ]),
  ];

  const Profile_Workload: string[][] = [
    ['record_type', 'record_id', 'key_or_category', 'title', 'hours_per_week', 'detail'],
    ['profile', 'name', 'ชื่อ-สกุล', state.profile.fullName, '', ''],
    ['profile', 'position', 'ตำแหน่ง/วิทยฐานะ', `${state.profile.position} ${state.profile.academicStanding}`, '', ''],
    ['profile', 'school', 'โรงเรียน', state.profile.schoolName, '', ''],
    ['profile', 'email', 'อีเมล', state.profile.email, '', ''],
    ...state.workload.map((w) => [
      'workload',
      w.id,
      w.category,
      w.taskTitle,
      String(w.hoursPerWeek),
      w.detail,
    ]),
  ];

  return {
    Categories,
    Menus,
    Menu_Content,
    Evidence_Items,
    Schedule,
    Profile_Workload,
  };
}

function normalizeStatus(raw: string | undefined, fallback: EvidenceStatus): EvidenceStatus {
  if (raw === 'ครบถ้วน' || raw === 'กำลังดำเนินการ' || raw === 'รอตรวจสอบ') {
    return raw;
  }
  return fallback;
}

function normalizeFileType(raw: string | undefined): EvidenceRow['fileType'] {
  const valid: EvidenceRow['fileType'][] = [
    'PDF',
    'รูปภาพ',
    'Google Sheets',
    'Google Docs',
    'Google Slides',
    'Google Drive',
    'Canva',
    'เอกสาร',
  ];
  return valid.includes(raw as EvidenceRow['fileType'])
    ? (raw as EvidenceRow['fileType'])
    : 'เอกสาร';
}

export function fromRelationalDatabaseTables(
  tables: Partial<RelationalTables>,
  currentState: KmDatabaseState
): {
  categories: KmCategory[];
  topics: KmTopic[];
  schedule: ScheduleSlot[];
  workload: WorkloadItem[];
  profile: TeacherProfile;
} {
  // 1. Categories
  let categories: KmCategory[] = [...currentState.categories];
  const catRows = tables.Categories;
  if (catRows && catRows.length >= 2) {
    const parsedCats: KmCategory[] = [];
    for (let i = 1; i < catRows.length; i++) {
      const r = catRows[i];
      if (!r || !r[0]?.trim()) continue;
      parsedCats.push({
        id: r[0].trim(),
        title: r[1]?.trim() || r[0].trim(),
        indicatorsLabel: r[2]?.trim() || 'ตัวชี้วัด',
        sortOrder: Number(r[3]) || i,
      });
    }
    if (parsedCats.length > 0) {
      categories = parsedCats.sort((a, b) => a.sortOrder - b.sortOrder);
    }
  }
  const catById = new Map(categories.map((c) => [c.id, c]));

  // 2. Content map keyed by menu_id
  const contentByMenuId = new Map<string, string[]>();
  const contentRows = tables.Menu_Content;
  if (contentRows && contentRows.length >= 2) {
    for (let i = 1; i < contentRows.length; i++) {
      const r = contentRows[i];
      if (!r || !r[0]?.trim()) continue;
      contentByMenuId.set(r[0].trim(), r);
    }
  }

  // 3. Evidence map keyed by menu_id
  const evidenceByMenuId = new Map<string, EvidenceRow[]>();
  const evRows = tables.Evidence_Items;
  if (evRows && evRows.length >= 2) {
    for (let i = 1; i < evRows.length; i++) {
      const r = evRows[i];
      if (!r || !r[1]?.trim()) continue;
      const menuId = r[1].trim();
      const row: EvidenceRow = {
        id: r[0]?.trim() || `ev-${Date.now()}-${i}`,
        title: r[3] ?? '',
        fileType: normalizeFileType(r[4]),
        recordedDate: r[5] || new Date().toISOString().slice(0, 10),
        linkUrl: r[6] ?? '',
        status: normalizeStatus(r[7], 'ครบถ้วน'),
        note: r[8] ?? '',
      };
      const list = evidenceByMenuId.get(menuId) ?? [];
      list.push(row);
      evidenceByMenuId.set(menuId, list);
    }
  }

  // 4. Menus joined with Content & Evidence by menu_id
  let topics: KmTopic[] = [...currentState.topics];
  const existingById = new Map(currentState.topics.map((t) => [t.id, t]));
  const menuRows = tables.Menus;
  if (menuRows && menuRows.length >= 2) {
    const parsedTopics: KmTopic[] = [];
    for (let i = 1; i < menuRows.length; i++) {
      const m = menuRows[i];
      if (!m || !m[0]?.trim()) continue;
      const menuId = m[0].trim();
      const existing = existingById.get(menuId);
      const c = contentByMenuId.get(menuId);
      const categoryId = m[1]?.trim() || existing?.domainId || categories[0]?.id || 'domain1';
      const catMeta = catById.get(categoryId);

      let parsedMetrics = existing?.studentMetrics ?? [];
      if (c?.[5]) {
        try {
          const maybeMetrics = JSON.parse(c[5]);
          if (Array.isArray(maybeMetrics)) {
            parsedMetrics = maybeMetrics;
          }
        } catch {
          // Keep existing metrics
        }
      }

      const objectivesRaw = c?.[3] ?? '';
      const objectives = objectivesRaw
        ? objectivesRaw
            .split('|')
            .map((s) => s.trim())
            .filter(Boolean)
        : existing?.objectives ?? ['พัฒนาคุณภาพการจัดการเรียนรู้และผลสัมฤทธิ์ของผู้เรียน'];

      parsedTopics.push({
        id: menuId,
        domainId: categoryId,
        domainTitle: catMeta?.title || m[2]?.trim() || existing?.domainTitle || categoryId,
        indicatorCountLabel:
          catMeta?.indicatorsLabel || existing?.indicatorCountLabel || 'ตัวชี้วัด',
        indicatorCode: m[3] ?? existing?.indicatorCode ?? '',
        menuTitle: m[4]?.trim() || c?.[1]?.trim() || existing?.menuTitle || menuId,
        academicYear: m[5]?.trim() || existing?.academicYear || '2568',
        fiscalYear: m[6]?.trim() || existing?.fiscalYear || '2569',
        status: normalizeStatus(m[7], existing?.status ?? 'กำลังดำเนินการ'),
        description: c?.[2] ?? existing?.description ?? '',
        objectives,
        studentOutcomes: c?.[4] ?? existing?.studentOutcomes ?? '',
        studentMetrics: parsedMetrics,
        reflection: c?.[6] ?? existing?.reflection ?? '',
        improvementNotes: c?.[7] ?? existing?.improvementNotes ?? '',
        nextSteps: c?.[8] ?? existing?.nextSteps ?? '',
        workspaceLinks: {
          driveFolderUrl: c?.[9] ?? existing?.workspaceLinks.driveFolderUrl ?? '',
          sheetsUrl: c?.[10] ?? existing?.workspaceLinks.sheetsUrl ?? '',
          docsUrl: c?.[11] ?? existing?.workspaceLinks.docsUrl ?? '',
          slidesUrl: c?.[12] ?? existing?.workspaceLinks.slidesUrl ?? '',
          canvaUrl: c?.[13] ?? existing?.workspaceLinks.canvaUrl ?? '',
        },
        evidenceRows:
          evidenceByMenuId.get(menuId) ??
          (evRows && evRows.length >= 2 ? [] : existing?.evidenceRows ?? []),
        attachments: existing?.attachments ?? [],
        updatedAt: m[9] || c?.[14] || new Date().toISOString().slice(0, 10),
      });
    }
    if (parsedTopics.length > 0) {
      topics = parsedTopics;
    }
  }

  // 5. Schedule
  let schedule: ScheduleSlot[] = [...currentState.schedule];
  const schRows = tables.Schedule;
  if (schRows && schRows.length >= 2) {
    const validDays = ['จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์'] as const;
    const parsedSchedule: ScheduleSlot[] = [];
    for (let i = 1; i < schRows.length; i++) {
      const s = schRows[i];
      if (!s || !s[1]) continue;
      const day = validDays.includes(s[1] as ScheduleSlot['day'])
        ? (s[1] as ScheduleSlot['day'])
        : 'จันทร์';
      parsedSchedule.push({
        id: s[0]?.trim() || `sc-imp-${i}`,
        day,
        period: Number(s[2]) || 1,
        timeRange: s[3] ?? '',
        subjectCode: s[4] ?? '',
        subjectName: s[5] ?? '',
        classroom: s[6] ?? '',
        room: s[7] ?? '',
        isActivity: s[8] === 'true',
      });
    }
    if (parsedSchedule.length > 0) {
      schedule = parsedSchedule;
    }
  }

  // 6. Profile & Workload
  let workload: WorkloadItem[] = [...currentState.workload];
  const profile: TeacherProfile = { ...currentState.profile };
  const pwRows = tables.Profile_Workload;
  if (pwRows && pwRows.length >= 2) {
    const parsedWorkload: WorkloadItem[] = [];
    for (let i = 1; i < pwRows.length; i++) {
      const r = pwRows[i];
      if (!r || !r[0]) continue;
      if (r[0] === 'workload') {
        parsedWorkload.push({
          id: r[1]?.trim() || `wl-${i}`,
          category: r[2] ?? 'ภาระงาน',
          taskTitle: r[3] ?? '',
          hoursPerWeek: Number(r[4]) || 0,
          detail: r[5] ?? '',
        });
      } else if (r[0] === 'profile') {
        if (r[1] === 'name' && r[3]) profile.fullName = r[3];
        if (r[1] === 'school' && r[3]) profile.schoolName = r[3];
        if (r[1] === 'email' && r[3]) profile.email = r[3];
      }
    }
    if (parsedWorkload.length > 0) {
      workload = parsedWorkload;
    }
  }

  return { categories, topics, schedule, workload, profile };
}

function tableToObjects(rows: string[][]): Array<Record<string, string>> {
  if (rows.length === 0) return [];
  const headers = rows[0];
  return rows.slice(1).map((r) => {
    const obj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      obj[h] = r[idx] ?? '';
    });
    return obj;
  });
}

export function buildXlsxSheetData(state: KmDatabaseState) {
  const tables = toRelationalDatabaseTables(state);

  const categoryRows = tableToObjects(tables.Categories);
  const menuRows = tableToObjects(tables.Menus);
  const menuContentRows = tableToObjects(tables.Menu_Content);
  const evidenceRows = tableToObjects(tables.Evidence_Items);
  const scheduleRows = tableToObjects(tables.Schedule);
  const profileWorkloadRows = tableToObjects(tables.Profile_Workload);

  return {
    categoryRows,
    menuRows,
    menuContentRows,
    evidenceRows,
    scheduleRows,
    profileWorkloadRows,
  };
}

export function validateAppsScriptUrl(rawUrl: string): {
  valid: boolean;
  url: string;
  error?: string;
} {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { valid: false, url: '', error: 'กรุณาระบุ Web App URL จาก Google Apps Script' };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') {
      return { valid: false, url: trimmed, error: 'URL ของ Apps Script ต้องขึ้นต้นด้วย https://' };
    }
    if (parsed.hostname !== 'script.google.com') {
      return {
        valid: false,
        url: trimmed,
        error: 'อนุญาตเฉพาะ URL จาก script.google.com เท่านั้น',
      };
    }
    if (
      !parsed.pathname.startsWith('/macros/') ||
      (!parsed.pathname.endsWith('/exec') && !parsed.pathname.endsWith('/dev'))
    ) {
      return {
        valid: false,
        url: trimmed,
        error: 'URL ต้องเป็น Web App URL ที่ลงท้ายด้วย /exec (เช่น https://script.google.com/macros/s/.../exec)',
      };
    }
    return { valid: true, url: parsed.toString() };
  } catch {
    return { valid: false, url: trimmed, error: 'รูปแบบ Web App URL ไม่ถูกต้อง' };
  }
}

export function generateAppsScriptCode(
  defaultSpreadsheetId = '1EwXiDGvnreoiY2iqnNJMNoKOO6fPT6OQFgHp3haDnWU'
): string {
  const safeId = (defaultSpreadsheetId || '1EwXiDGvnreoiY2iqnNJMNoKOO6fPT6OQFgHp3haDnWU').replace(
    /[^a-zA-Z0-9_-]/g,
    ''
  );
  return `// Google Apps Script (Code.gs) สำหรับระบบ KM ครู คศ.3 โรงเรียนนครสวรรค์ (Google Sheets + Google Sites)
// วิธีติดตั้ง:
// 1) เปิด Google Sheets -> ส่วนขยาย (Extensions) -> Apps Script -> วางโค้ดนี้ใน Code.gs
// 2) (สำหรับฝังใน Google Sites แบบเต็มระบบ) กด + เพิ่มไฟล์ HTML ชื่อ "Index" แล้ววางโค้ด Index.html ที่ดาวน์โหลด/คัดลอกจากระบบ
// 3) กด ทำให้ใช้งานได้ (Deploy) -> Web app -> Execute as: Me -> Who has access: Anyone
// 4) นำ Web App URL (/exec) ไปวางในหน้า "ตั้งค่า Apps Script" หรือนำไปฝังใน Google Sites -> แทรก -> ฝัง -> ตาม URL

const DEFAULT_SPREADSHEET_ID = '${safeId}';
const SHEET_NAMES = ['Categories', 'Menus', 'Menu_Content', 'Evidence_Items', 'Schedule', 'Profile_Workload'];
const PROP_PLAIN_KEY = 'KM_WRITE_PASSWORD';
const PROP_HASH_KEY = 'KM_WRITE_PASSWORD_HASH';

function jsonResponse(obj, callbackName) {
  const json = JSON.stringify(obj);
  if (callbackName && /^[a-zA-Z_$][a-zA-Z0-9_$.]*$/.test(callbackName)) {
    return ContentService
      .createTextOutput(callbackName + '(' + json + ');')
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return ContentService
    .createTextOutput(json)
    .setMimeType(ContentService.MimeType.JSON);
}

function sha256Hex_(value) {
  const raw = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(value || ''), Utilities.Charset.UTF_8);
  return raw.map(function (b) {
    const v = b < 0 ? b + 256 : b;
    return ('0' + v.toString(16)).slice(-2);
  }).join('');
}

function isWritePasswordConfigured_() {
  const props = PropertiesService.getScriptProperties();
  return Boolean((props.getProperty(PROP_PLAIN_KEY) || '').trim() || (props.getProperty(PROP_HASH_KEY) || '').trim());
}

function verifyWritePassword_(candidate) {
  const props = PropertiesService.getScriptProperties();
  const plain = (props.getProperty(PROP_PLAIN_KEY) || '').trim();
  const hash = (props.getProperty(PROP_HASH_KEY) || '').trim();
  const input = String(candidate || '').trim();
  if (!plain && !hash) {
    return { ok: true, configured: false };
  }
  if (!input) {
    return { ok: false, error: 'กรุณาระบุรหัสผ่าน Google Sheets (KM_WRITE_PASSWORD)' };
  }
  if (hash && sha256Hex_(input) === hash) {
    return { ok: true, configured: true };
  }
  if (plain && input === plain) {
    return { ok: true, configured: true };
  }
  return { ok: false, error: 'รหัสผ่าน Google Sheets (Code.gs) ไม่ถูกต้อง' };
}

function readAllTablesFromSheet_(spreadsheetId) {
  const ss = SpreadsheetApp.openById((spreadsheetId || DEFAULT_SPREADSHEET_ID).trim());
  const tables = {};
  const readTabs = [];

  SHEET_NAMES.forEach(function (name) {
    const sheet = ss.getSheetByName(name);
    if (!sheet) return;
    const values = sheet.getDataRange().getDisplayValues();
    if (values && values.length > 0) {
      tables[name] = values;
      readTabs.push(name);
    }
  });

  if (readTabs.length === 0) {
    const firstSheet = ss.getSheets()[0];
    const firstValues = firstSheet ? firstSheet.getDataRange().getDisplayValues() : [];
    return {
      ok: true,
      spreadsheetId: ss.getId(),
      spreadsheetTitle: ss.getName(),
      legacyRows: firstValues,
      sheetTitle: firstSheet ? firstSheet.getName() : '',
    };
  }

  return {
    ok: true,
    spreadsheetId: ss.getId(),
    spreadsheetTitle: ss.getName(),
    tables: tables,
    sheetTitle: readTabs.join(', '),
  };
}

function writeAllTablesToSheet_(spreadsheetId, tables) {
  const ss = SpreadsheetApp.openById((spreadsheetId || DEFAULT_SPREADSHEET_ID).trim());
  let updatedRows = 0;

  SHEET_NAMES.forEach(function (name) {
    const rows = tables[name];
    if (!Array.isArray(rows)) return;
    let sheet = ss.getSheetByName(name);
    if (!sheet) {
      sheet = ss.insertSheet(name);
    }
    sheet.clearContents();
    if (rows.length > 0 && Array.isArray(rows[0]) && rows[0].length > 0) {
      const width = rows[0].length;
      const normalized = rows.map(function (r) {
        const out = [];
        for (var i = 0; i < width; i++) {
          out.push(r[i] !== undefined && r[i] !== null ? String(r[i]) : '');
        }
        return out;
      });
      sheet.getRange(1, 1, normalized.length, width).setValues(normalized);
      updatedRows += normalized.length;
    }
  });

  return {
    ok: true,
    updatedRows: updatedRows,
    sheetTitle: SHEET_NAMES.join(', '),
  };
}

// สำหรับเรียกใช้จาก Index.html ผ่าน google.script.run เมื่อฝังใน Google Sites
function getKmDatabaseFromSheets(spreadsheetId) {
  return readAllTablesFromSheet_(spreadsheetId || DEFAULT_SPREADSHEET_ID);
}

function saveKmDatabaseToSheets(tables, password, spreadsheetId) {
  const auth = verifyWritePassword_(password);
  if (!auth.ok) {
    return { ok: false, error: auth.error };
  }
  return writeAllTablesToSheet_(spreadsheetId || DEFAULT_SPREADSHEET_ID, tables || {});
}

function doGet(e) {
  const params = (e && e.parameter) || {};
  const mode = String(params.mode || '').trim();
  const action = String(params.action || '').trim();
  const callback = String(params.callback || '').trim();
  const spreadsheetId = String(params.spreadsheetId || DEFAULT_SPREADSHEET_ID).trim();

  if (mode === 'json' || action === 'pullDatabase') {
    try {
      return jsonResponse(readAllTablesFromSheet_(spreadsheetId), callback);
    } catch (err) {
      return jsonResponse({ ok: false, error: err && err.message ? err.message : String(err) }, callback);
    }
  }

  if (mode === 'ping' || action === 'ping') {
    try {
      const ss = SpreadsheetApp.openById(spreadsheetId);
      return jsonResponse({
        ok: true,
        service: 'NSSC-KM-Apps-Script',
        spreadsheetId: ss.getId(),
        spreadsheetTitle: ss.getName(),
        spreadsheetUrl: ss.getUrl(),
        sheetNames: ss.getSheets().map(function (s) { return s.getName(); }),
        passwordConfigured: isWritePasswordConfigured_(),
      }, callback);
    } catch (err) {
      return jsonResponse({ ok: false, error: err && err.message ? err.message : String(err) }, callback);
    }
  }

  // ค่าเริ่มต้น: ให้บริการหน้าเว็บ HTML (Index.html) พร้อมอนุญาตฝังบน Google Sites (ALLOWALL)
  try {
    return HtmlService.createHtmlOutputFromFile('Index')
      .setTitle('KM ครู คศ.3 โรงเรียนนครสวรรค์')
      .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)
      .addMetaTag('viewport', 'width=device-width, initial-scale=1');
  } catch (htmlErr) {
    return jsonResponse({
      ok: true,
      service: 'NSSC-KM-Apps-Script',
      spreadsheetId: DEFAULT_SPREADSHEET_ID,
      passwordConfigured: isWritePasswordConfigured_(),
      hint: 'สร้างไฟล์ HTML ชื่อ Index ใน Apps Script เพื่อแสดงหน้าเว็บใน Google Sites หรือเรียก ?mode=json เพื่อดึงข้อมูล 6 ชีต',
    }, callback);
  }
}

function doPost(e) {
  try {
    const body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    const action = body.action || '';
    const payload = body.payload || {};
    const spreadsheetId = (payload.spreadsheetId || DEFAULT_SPREADSHEET_ID).trim();

    if (action === 'ping') {
      const ss = SpreadsheetApp.openById(spreadsheetId);
      return jsonResponse({
        ok: true,
        spreadsheetId: ss.getId(),
        spreadsheetTitle: ss.getName(),
        spreadsheetUrl: ss.getUrl(),
        sheetNames: ss.getSheets().map(function (s) { return s.getName(); }),
        passwordConfigured: isWritePasswordConfigured_(),
      });
    }

    if (action === 'verifyPassword') {
      const auth = verifyWritePassword_(payload.password);
      if (!auth.ok) {
        return jsonResponse({ ok: false, error: auth.error });
      }
      return jsonResponse({ ok: true, verified: true, passwordConfigured: auth.configured });
    }

    if (action === 'setupScriptPassword') {
      if (isWritePasswordConfigured_()) {
        return jsonResponse({ ok: false, error: 'มีการตั้งรหัสผ่าน KM_WRITE_PASSWORD ไว้แล้ว' });
      }
      const newPw = String(payload.newPassword || '').trim();
      if (newPw.length < 6) {
        return jsonResponse({ ok: false, error: 'รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร' });
      }
      PropertiesService.getScriptProperties().setProperty(PROP_HASH_KEY, sha256Hex_(newPw));
      return jsonResponse({ ok: true, passwordConfigured: true });
    }

    if (action === 'changeScriptPassword') {
      const auth = verifyWritePassword_(payload.oldPassword);
      if (!auth.ok) {
        return jsonResponse({ ok: false, error: auth.error });
      }
      const newPw = String(payload.newPassword || '').trim();
      if (newPw.length < 6) {
        return jsonResponse({ ok: false, error: 'รหัสผ่านใหม่ต้องมีอย่างน้อย 6 ตัวอักษร' });
      }
      const props = PropertiesService.getScriptProperties();
      props.deleteProperty(PROP_PLAIN_KEY);
      props.setProperty(PROP_HASH_KEY, sha256Hex_(newPw));
      return jsonResponse({ ok: true, passwordConfigured: true });
    }

    if (action === 'pullDatabase') {
      return jsonResponse(readAllTablesFromSheet_(spreadsheetId));
    }

    // คำสั่งเขียนข้อมูลทั้งหมดต้องผ่านการยืนยันรหัสผ่าน (ถ้าตั้งค่าไว้)
    if (action === 'pushDatabase') {
      const auth = verifyWritePassword_(payload.password);
      if (!auth.ok) return jsonResponse({ ok: false, error: auth.error });
      return jsonResponse(writeAllTablesToSheet_(spreadsheetId, payload.tables || {}));
    }

    if (action === 'listDriveFiles') {
      const folderId = (payload.folderId || '').trim();
      const files = [];
      let iter;
      if (folderId) {
        iter = DriveApp.getFolderById(folderId).getFiles();
      } else {
        iter = DriveApp.searchFiles("trashed = false and (mimeType contains 'image/' or mimeType = 'application/pdf')");
      }

      while (iter.hasNext() && files.length < 30) {
        const f = iter.next();
        const mime = f.getMimeType();
        if (folderId && mime.indexOf('image/') !== 0 && mime !== 'application/pdf') {
          continue;
        }
        const id = f.getId();
        files.push({
          id: id,
          name: f.getName(),
          mimeType: mime,
          webViewLink: f.getUrl(),
          thumbnailLink: mime.indexOf('image/') === 0
            ? 'https://drive.google.com/thumbnail?id=' + id + '&sz=w800'
            : '',
          createdTime: f.getDateCreated().toISOString(),
        });
      }

      return jsonResponse({ ok: true, files: files });
    }

    if (action === 'uploadDriveFile') {
      const auth = verifyWritePassword_(payload.password);
      if (!auth.ok) return jsonResponse({ ok: false, error: auth.error });

      const bytes = Utilities.base64Decode(payload.base64Data || '');
      const blob = Utilities.newBlob(
        bytes,
        payload.mimeType || 'application/octet-stream',
        payload.fileName || 'km-evidence-file'
      );
      const folderId = (payload.folderId || '').trim();
      const file = folderId
        ? DriveApp.getFolderById(folderId).createFile(blob)
        : DriveApp.createFile(blob);

      try {
        file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
      } catch (shareErr) {
        // Ignore if domain sharing policy restricts link sharing
      }

      const id = file.getId();
      const mime = file.getMimeType();
      return jsonResponse({
        ok: true,
        file: {
          id: id,
          name: file.getName(),
          mimeType: mime,
          webViewLink: file.getUrl(),
          thumbnailLink: mime.indexOf('image/') === 0
            ? 'https://drive.google.com/thumbnail?id=' + id + '&sz=w800'
            : '',
          createdTime: file.getDateCreated().toISOString(),
        },
      });
    }

    if (action === 'deleteDriveFile') {
      const auth = verifyWritePassword_(payload.password);
      if (!auth.ok) return jsonResponse({ ok: false, error: auth.error });

      const fileId = (payload.fileId || '').trim();
      if (!fileId) {
        return jsonResponse({ ok: false, error: 'ไม่พบรหัสไฟล์ที่ต้องการลบ' });
      }
      DriveApp.getFileById(fileId).setTrashed(true);
      return jsonResponse({ ok: true });
    }

    if (action === 'createKmDoc') {
      const auth = verifyWritePassword_(payload.password);
      if (!auth.ok) return jsonResponse({ ok: false, error: auth.error });

      const doc = DocumentApp.create(payload.title || 'KM_Report');
      const body = doc.getBody();
      if (payload.bodyText) {
        body.setText(String(payload.bodyText));
      }
      doc.saveAndClose();

      const folderId = (payload.folderId || '').trim();
      if (folderId) {
        const docFile = DriveApp.getFileById(doc.getId());
        DriveApp.getFolderById(folderId).addFile(docFile);
      }

      return jsonResponse({
        ok: true,
        documentId: doc.getId(),
        documentUrl: doc.getUrl(),
      });
    }

    return jsonResponse({ ok: false, error: 'ไม่รองรับคำสั่ง: ' + action });
  } catch (err) {
    return jsonResponse({
      ok: false,
      error: err && err.message ? err.message : String(err),
    });
  }
}`;
}

