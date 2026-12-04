import {
  DomainId,
  EvidenceRow,
  EvidenceStatus,
  KmCategory,
  KmTopic,
} from '../types/km';
import { INITIAL_KM_STATE } from '../data/seedData';
import {
  formatCategoryIndicatorsLabel,
  filterTopics,
  generateAppsScriptCode,
  generateCategoryIdFromTitle,
  generateMenuIdFromTitle,
  isSystemNavCategory,
  RELATIONAL_SHEET_NAMES,
  RelationalSheetName,
  validateAppsScriptUrl,
} from '../utils/kmLogic';
import {
  downloadKmWorkbookXlsx,
  parseKmWorkbookBuffer,
  parseKmWorkbookFile,
} from '../utils/xlsxExport';
import {
  changeAppsScriptWritePassword,
  deleteDriveFile,
  DriveFileSummary,
  listDriveKmFiles,
  pullFromGoogleSheets,
  pullFromPublicGoogleSheetGviz,
  pushToGoogleSheets,
  setupAppsScriptWritePassword,
  testAppsScriptConnection,
  uploadFileToDrive,
  verifyAppsScriptWritePassword,
} from '../utils/googleWorkspace';
import {
  changeServerAdminPassword,
  getAppsScriptWritePassword,
  setAppsScriptWritePassword,
} from '../utils/authSession';
import { AppActions, escapeHtml, safeUrl } from './dom';
import { iconSvg } from './icons';
import { mountSixSheetEditorPanel } from './sixSheetEditorHtml';

type DatabaseSubTab = 'menus' | 'content' | 'evidence' | 'tables';

const EVIDENCE_FILE_TYPES: EvidenceRow['fileType'][] = [
  'PDF',
  'รูปภาพ',
  'Google Sheets',
  'Google Docs',
  'Google Slides',
  'Google Drive',
  'Canva',
  'เอกสาร',
];

// Persistent UI state across re-renders of DatabaseXlsxView
let dbSubTab: DatabaseSubTab = 'tables';
let dbDomainFilter: DomainId | 'all' = 'all';
let dbSearchQuery = '';
let dbStatusMsg = '';
let dbErrorMsg = '';
let dbSyncBusy = false;
let dbActiveSheetPreview: RelationalSheetName = 'Categories';

// Persistent UI state for GoogleWorkspaceSyncView
let wsShowScriptCode = true;
let wsCopiedScript = false;
let wsBusy = false;
let wsNotice = '';
let wsError = '';
let wsDriveFiles: DriveFileSummary[] = [];

export function mountDatabaseXlsxView(
  container: HTMLElement,
  actions: AppActions
): void {
  const initialState = actions.getState();

  // Category CRUD state
  let showCatForm = false;
  let editingCatId: string | null = null;
  let catTitleInput = '';
  let catIdInput = '';
  let catIdManual = false;
  let catIndicatorsInput = 'ตัวชี้วัด';
  let catSortOrderInput = 1;

  // Menu CRUD state
  let showMenuForm = false;
  let editingMenuOrigId: string | null = null;
  let menuTitleInput = '';
  let menuIdInput = '';
  let menuIdManual = false;
  let menuCategoryInput =
    initialState.categories.find((c) => !isSystemNavCategory(c.id))?.id ??
    initialState.categories[0]?.id ??
    'km03';
  let menuIndicatorInput = 'ตัวชี้วัดที่ 1';
  let menuYearInput = '2568';
  let menuFiscalInput = '2569';
  let menuStatusInput: EvidenceStatus = 'กำลังดำเนินการ';
  let menuDescInput = '';

  // Content CRUD keyed by menu_id
  let selectedContentMenuId = initialState.topics[0]?.id ?? '';
  let contentDesc = '';
  let contentObjectivesText = '';
  let contentOutcomes = '';
  let contentReflection = '';
  let contentImprovement = '';
  let contentNextSteps = '';
  let contentDriveUrl = '';
  let contentSheetsUrl = '';
  let contentDocsUrl = '';
  let contentSlidesUrl = '';
  let contentCanvaUrl = '';

  const syncContentFieldsFromTopic = (topic: KmTopic | undefined) => {
    if (!topic) return;
    selectedContentMenuId = topic.id;
    contentDesc = topic.description;
    contentObjectivesText = topic.objectives.join('\n');
    contentOutcomes = topic.studentOutcomes;
    contentReflection = topic.reflection;
    contentImprovement = topic.improvementNotes ?? '';
    contentNextSteps = topic.nextSteps;
    contentDriveUrl = topic.workspaceLinks.driveFolderUrl;
    contentSheetsUrl = topic.workspaceLinks.sheetsUrl;
    contentDocsUrl = topic.workspaceLinks.docsUrl;
    contentSlidesUrl = topic.workspaceLinks.slidesUrl;
    contentCanvaUrl = topic.workspaceLinks.canvaUrl ?? '';
  };

  syncContentFieldsFromTopic(
    initialState.topics.find((t) => t.id === selectedContentMenuId) ?? initialState.topics[0]
  );

  // Evidence CRUD keyed by menu_id
  let evMenuFilter = 'all';
  let evFormMenuId = initialState.topics[0]?.id ?? '';
  let evEditingId: string | null = null;
  let evSavedPresetId = '';
  let evTitleInput = '';
  let evTypeInput: EvidenceRow['fileType'] = 'PDF';
  let evDateInput = new Date().toISOString().slice(0, 10);
  let evLinkInput = '';
  let evStatusInput: EvidenceStatus = 'ครบถ้วน';
  let evNoteInput = '';

  const getAllEvidenceEntries = () => {
    const state = actions.getState();
    return state.topics.flatMap((topic) =>
      topic.evidenceRows.map((row) => ({
        menuId: topic.id,
        menuTitle: topic.menuTitle,
        domainTitle: topic.domainTitle,
        row,
      }))
    );
  };

  const renderMenusTableBodyHtml = () => {
    const state = actions.getState();
    const sortedCategories = [...state.categories].sort((a, b) => a.sortOrder - b.sortOrder);
    const filteredTopics = filterTopics(state.topics, dbDomainFilter, dbSearchQuery);

    if (filteredTopics.length === 0) {
      return `<tr><td colspan="8" class="px-4 py-8 text-center text-xs text-zinc-500">ไม่พบเมนูที่ตรงกับเงื่อนไขการค้นหา</td></tr>`;
    }

    return filteredTopics
      .map(
        (topic, index) => `<tr class="hover:bg-zinc-50">
          <td class="px-3 py-3 text-center font-mono text-xs text-zinc-500 tabular-nums">${index + 1}</td>
          <td class="px-3 py-3 font-mono text-xs font-semibold text-[#742B90]">${escapeHtml(topic.id)}</td>
          <td class="px-3 py-3">
            <button type="button" data-open-topic="${escapeHtml(topic.id)}" class="font-semibold text-black hover:text-[#742B90] hover:underline text-left">${escapeHtml(topic.menuTitle)}</button>
            <div class="text-[11px] text-zinc-500">${escapeHtml(topic.indicatorCode)}</div>
          </td>
          <td class="px-3 py-3">
            <select aria-label="จัดหมวดหมู่ของ ${escapeHtml(topic.menuTitle)}" data-move-menu-cat="${escapeHtml(topic.id)}" class="max-w-[220px] rounded border border-zinc-300 bg-white px-2 py-1 text-xs text-black">
              ${sortedCategories
                .map(
                  (cat) =>
                    `<option value="${escapeHtml(cat.id)}" ${cat.id === topic.domainId ? 'selected' : ''}>${escapeHtml(cat.title)}</option>`
                )
                .join('')}
            </select>
          </td>
          <td class="px-3 py-3 text-center font-mono text-xs tabular-nums">${escapeHtml(topic.academicYear)}</td>
          <td class="px-3 py-3 text-right font-mono text-xs font-semibold tabular-nums">${topic.evidenceRows.length}</td>
          <td class="px-3 py-3 text-xs font-medium text-black">${escapeHtml(topic.status)}</td>
          <td class="px-3 py-3 text-right no-print whitespace-nowrap">
            <div class="inline-flex items-center gap-2.5 whitespace-nowrap">
              <button type="button" data-menu-go-content="${escapeHtml(topic.id)}" class="whitespace-nowrap text-xs font-semibold text-zinc-700 hover:text-[#742B90] hover:underline">เนื้อหา</button>
              <button type="button" data-menu-quick-edit="${escapeHtml(topic.id)}" class="whitespace-nowrap text-xs font-semibold text-[#742B90] hover:underline">แก้ไขเมนู</button>
              <button type="button" data-menu-full-edit="${escapeHtml(topic.id)}" class="whitespace-nowrap text-xs font-semibold text-zinc-700 hover:underline">หน้าเต็ม</button>
              <button type="button" data-menu-delete="${escapeHtml(topic.id)}" ${state.topics.length <= 1 ? 'disabled' : ''} aria-label="ลบเมนู ${escapeHtml(topic.menuTitle)}" class="rounded p-1 text-red-600 hover:bg-red-50 disabled:opacity-40">
                ${iconSvg('trash-2', 'h-3.5 w-3.5')}
              </button>
            </div>
          </td>
        </tr>`
      )
      .join('');
  };

  const renderMenusTabHtml = () => {
    const state = actions.getState();
    const sortedCategories = [...state.categories].sort((a, b) => a.sortOrder - b.sortOrder);

    const catFormHtml = showCatForm
      ? `<form id="db-cat-form" class="rounded-lg border border-[#742B90]/30 bg-[#F7F1FA] p-4 space-y-3">
          <div class="text-xs font-bold text-[#742B90]">${editingCatId ? 'แก้ไขหมวดหมู่' : 'เพิ่มหมวดหมู่ใหม่'}</div>
          <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label for="cat-title-input" class="block text-xs font-semibold text-black">ชื่อหมวดหมู่ *</label>
              <input id="cat-title-input" type="text" value="${escapeHtml(catTitleInput)}" placeholder="เช่น ด้านที่ 4 งานนวัตกรรมสถานศึกษา" class="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs text-black" />
            </div>
            <div>
              <label for="cat-id-input" class="block text-xs font-semibold text-black">รหัสหมวดหมู่ (category_id)</label>
              <div class="mt-1 flex gap-1.5">
                <input id="cat-id-input" type="text" value="${escapeHtml(catIdInput)}" placeholder="สร้างอัตโนมัติจากชื่อหมวดหมู่" class="flex-1 rounded-lg border border-zinc-300 bg-white px-3 py-2 font-mono text-xs text-black" />
                <button type="button" id="cat-gen-id-btn" class="rounded-lg border border-[#742B90] bg-white px-2.5 py-2 text-[11px] font-semibold text-[#742B90] hover:bg-zinc-50 whitespace-nowrap">สร้าง ID</button>
              </div>
            </div>
            <div>
              <label for="cat-ind-input" class="block text-xs font-semibold text-black">จำนวน / ป้ายตัวชี้วัด</label>
              <input id="cat-ind-input" type="text" value="${escapeHtml(catIndicatorsInput)}" placeholder="เช่น 8 หรือ 3 ตัวชี้วัด" class="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs text-black" />
            </div>
            <div>
              <label for="cat-order-input" class="block text-xs font-semibold text-black">ลำดับการแสดงผล (sort_order)</label>
              <input id="cat-order-input" type="number" min="1" value="${escapeHtml(catSortOrderInput)}" class="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 font-mono text-xs text-black tabular-nums" />
            </div>
          </div>
          <div class="flex justify-end gap-2">
            <button type="button" id="cat-cancel-btn" class="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs font-semibold text-black hover:bg-zinc-50">ยกเลิก</button>
            <button type="submit" class="inline-flex items-center gap-1 rounded-lg bg-[#742B90] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#581E6E]">
              ${iconSvg('save', 'h-3.5 w-3.5')}
              <span>บันทึกหมวดหมู่</span>
            </button>
          </div>
        </form>`
      : '';

    const catCardsHtml = sortedCategories
      .map((cat) => {
        const count = state.topics.filter((t) => t.domainId === cat.id).length;
        const formattedInd = formatCategoryIndicatorsLabel(cat.id, cat.indicatorsLabel);
        const isSys = isSystemNavCategory(cat.id);
        return `<div class="flex flex-col justify-between rounded-lg border border-zinc-200 bg-zinc-50/70 p-4">
          <div>
            <div class="flex items-center justify-between gap-2">
              <span class="font-mono text-[11px] font-semibold text-[#742B90]">#${escapeHtml(cat.sortOrder)} · ${escapeHtml(cat.id)}</span>
              <span class="text-[11px] text-zinc-500">${escapeHtml(formattedInd)} · ${count} เมนู</span>
            </div>
            <div class="mt-1 flex flex-wrap items-center gap-1.5">
              <span class="text-sm font-bold text-black">${escapeHtml(cat.title)}</span>
              ${isSys ? '<span class="rounded bg-[#F7F1FA] px-1.5 py-0.5 text-[10px] font-semibold text-[#742B90]">กลุ่มนำทางหลัก</span>' : ''}
            </div>
          </div>
          <div class="mt-3 flex items-center justify-end gap-2 border-t border-zinc-200 pt-2.5">
            <button type="button" data-edit-cat="${escapeHtml(cat.id)}" class="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-semibold text-[#742B90] hover:bg-[#F7F1FA]">
              ${iconSvg('pencil', 'h-3 w-3')}
              <span>แก้ไขหมวด</span>
            </button>
            <button type="button" data-del-cat="${escapeHtml(cat.id)}" ${state.categories.length <= 1 ? 'disabled' : ''} class="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-40">
              ${iconSvg('trash-2', 'h-3 w-3')}
              <span>ลบ</span>
            </button>
          </div>
        </div>`;
      })
      .join('');

    const menuFormHtml = showMenuForm
      ? `<form id="db-menu-form" class="rounded-xl border border-[#742B90]/30 bg-[#F7F1FA] p-5 space-y-4">
          <div class="flex items-center justify-between">
            <span class="text-xs font-bold text-[#742B90]">${
              editingMenuOrigId
                ? `แก้ไขเมนู: ${escapeHtml(editingMenuOrigId)}`
                : 'เพิ่มเมนูใหม่ (สร้าง ID จากชื่อเมนูอัตโนมัติ)'
            }</span>
          </div>
          <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div class="sm:col-span-2">
              <label for="menu-title-input" class="block text-xs font-semibold text-black">ชื่อเมนู *</label>
              <input id="menu-title-input" type="text" value="${escapeHtml(menuTitleInput)}" placeholder="เช่น คลังสื่อ AI เพื่อการเรียนรู้" class="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-black" />
            </div>
            <div class="sm:col-span-2">
              <label for="menu-id-input" class="block text-xs font-semibold text-black">รหัสเมนู (menu_id จากชื่อเมนู)</label>
              <div class="mt-1 flex gap-1.5">
                <input id="menu-id-input" type="text" value="${escapeHtml(menuIdInput)}" placeholder="สร้างอัตโนมัติจากชื่อเมนู" class="flex-1 rounded-lg border border-zinc-300 bg-white px-3 py-2 font-mono text-xs text-black" />
                <button type="button" id="menu-gen-id-btn" class="inline-flex items-center gap-1 rounded-lg border border-[#742B90] bg-white px-2.5 py-2 text-xs font-semibold text-[#742B90] hover:bg-zinc-50 whitespace-nowrap">
                  ${iconSvg('sparkles', 'h-3.5 w-3.5')}
                  <span>สร้าง ID จากชื่อเมนู</span>
                </button>
              </div>
            </div>
            <div class="sm:col-span-2">
              <label for="menu-category-select" class="block text-xs font-semibold text-black">จัดอยู่ในหมวดหมู่</label>
              <select id="menu-category-select" class="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs text-black">
                ${sortedCategories
                  .map(
                    (cat) =>
                      `<option value="${escapeHtml(cat.id)}" ${cat.id === menuCategoryInput ? 'selected' : ''}>${escapeHtml(cat.title)}</option>`
                  )
                  .join('')}
              </select>
            </div>
            <div>
              <label for="menu-ind-input" class="block text-xs font-semibold text-black">รหัสตัวชี้วัด</label>
              <input id="menu-ind-input" type="text" value="${escapeHtml(menuIndicatorInput)}" class="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs text-black" />
            </div>
            <div>
              <label for="menu-status-select" class="block text-xs font-semibold text-black">สถานะ</label>
              <select id="menu-status-select" class="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs text-black">
                <option value="ครบถ้วน" ${menuStatusInput === 'ครบถ้วน' ? 'selected' : ''}>ครบถ้วน</option>
                <option value="กำลังดำเนินการ" ${menuStatusInput === 'กำลังดำเนินการ' ? 'selected' : ''}>กำลังดำเนินการ</option>
                <option value="รอตรวจสอบ" ${menuStatusInput === 'รอตรวจสอบ' ? 'selected' : ''}>รอตรวจสอบ</option>
              </select>
            </div>
            <div>
              <label for="menu-year-input" class="block text-xs font-semibold text-black">ปีการศึกษา</label>
              <input id="menu-year-input" type="text" value="${escapeHtml(menuYearInput)}" class="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs text-black tabular-nums" />
            </div>
            <div>
              <label for="menu-fiscal-input" class="block text-xs font-semibold text-black">ปีงบประมาณ</label>
              <input id="menu-fiscal-input" type="text" value="${escapeHtml(menuFiscalInput)}" class="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs text-black tabular-nums" />
            </div>
            <div class="sm:col-span-2">
              <label for="menu-desc-input" class="block text-xs font-semibold text-black">คำอธิบายเบื้องต้น (Menu_Content)</label>
              <input id="menu-desc-input" type="text" value="${escapeHtml(menuDescInput)}" placeholder="สรุปรายละเอียดของเมนูนี้..." class="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs text-black" />
            </div>
          </div>
          <div class="flex justify-end gap-2">
            <button type="button" id="menu-cancel-btn" class="rounded-lg border border-zinc-300 bg-white px-3.5 py-2 text-xs font-semibold text-black hover:bg-zinc-50">ยกเลิก</button>
            <button type="submit" class="inline-flex items-center gap-1.5 rounded-lg bg-[#742B90] px-4 py-2 text-xs font-semibold text-white hover:bg-[#581E6E]">
              ${iconSvg('save', 'h-3.5 w-3.5')}
              <span>${editingMenuOrigId ? 'บันทึกการแก้ไขเมนู' : 'เพิ่มเมนูลงฐานข้อมูล'}</span>
            </button>
          </div>
        </form>`
      : '';

    return `<div class="space-y-6">
      <section class="rounded-xl border border-zinc-200 bg-white p-5 space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 class="text-base font-bold text-black">1. จัดการหมวดหมู่เมนู (Categories Table)</h3>
            <p class="text-xs text-zinc-600">เพิ่ม แก้ไข หรือลบหมวดหมู่ เพื่อจัดกลุ่มเมนูในแถบด้านข้าง Dashboard และฐานข้อมูล Google Sheets</p>
          </div>
          <button type="button" id="db-new-cat-btn" class="inline-flex items-center gap-1.5 rounded-lg bg-[#742B90] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#581E6E]">
            ${iconSvg('folder-plus', 'h-3.5 w-3.5')}
            <span>เพิ่มหมวดหมู่ใหม่</span>
          </button>
        </div>
        ${catFormHtml}
        <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">${catCardsHtml}</div>
      </section>

      <section class="rounded-xl border border-zinc-200 bg-white p-5 space-y-4">
        <div class="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h3 class="text-base font-bold text-black">2. จัดการรายการเมนูและจัดหมวดหมู่ (Menus Table)</h3>
            <p class="text-xs text-zinc-600">รหัส menu_id จะถูกสร้างจากชื่อเมนูโดยอัตโนมัติ และสามารถเปลี่ยนหมวดหมู่หรือแก้ไขรายละเอียดได้</p>
          </div>
          <button type="button" id="db-new-menu-btn" class="inline-flex items-center gap-1.5 rounded-lg bg-[#742B90] px-4 py-2 text-xs font-semibold text-white hover:bg-[#581E6E] shrink-0">
            ${iconSvg('plus', 'h-4 w-4')}
            <span>เพิ่มเมนูใหม่</span>
          </button>
        </div>
        ${menuFormHtml}
        <div class="flex flex-col justify-between gap-3 sm:flex-row sm:items-center no-print">
          <div class="flex flex-wrap items-center gap-1 rounded-lg bg-zinc-100 p-1">
            <button type="button" data-domain-filter="all" class="rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              dbDomainFilter === 'all' ? 'bg-white text-[#742B90] shadow-sm' : 'text-zinc-600 hover:text-black'
            }">ทั้งหมด (${state.topics.length})</button>
            ${sortedCategories
              .map(
                (cat) => `<button type="button" data-domain-filter="${escapeHtml(cat.id)}" class="rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  dbDomainFilter === cat.id ? 'bg-white text-[#742B90] shadow-sm' : 'text-zinc-600 hover:text-black'
                }">${escapeHtml(cat.title)}</button>`
              )
              .join('')}
          </div>
          <div class="relative w-full sm:w-72">
            <span class="pointer-events-none absolute left-3 top-2.5 text-zinc-400">${iconSvg('search', 'h-4 w-4')}</span>
            <input id="db-search-input" type="search" value="${escapeHtml(dbSearchQuery)}" placeholder="ค้นหา ID เมนู ชื่อเมนู หรือหลักฐาน..." class="w-full rounded-lg border border-zinc-300 bg-white py-2 pl-9 pr-3 text-sm text-black focus:border-[#742B90] focus:outline-none" />
          </div>
        </div>

        <div class="overflow-x-auto rounded-xl border border-zinc-200 bg-white">
          <table class="w-full text-left text-sm">
            <thead>
              <tr class="border-b border-zinc-200 bg-[#742B90] text-xs font-semibold text-white">
                <th class="px-3 py-3 text-center">ที่</th>
                <th class="px-3 py-3">รหัสเมนู (menu_id)</th>
                <th class="px-3 py-3">ชื่อเมนู</th>
                <th class="px-3 py-3">จัดหมวดหมู่</th>
                <th class="px-3 py-3 text-center">ปีการศึกษา</th>
                <th class="px-3 py-3 text-right">หลักฐาน</th>
                <th class="px-3 py-3">สถานะ</th>
                <th class="px-3 py-3 text-right no-print">จัดการ</th>
              </tr>
            </thead>
            <tbody id="db-menus-tbody" class="divide-y divide-zinc-100">
              ${renderMenusTableBodyHtml()}
            </tbody>
          </table>
        </div>
      </section>
    </div>`;
  };

  const renderContentTabHtml = () => {
    const state = actions.getState();
    const target = state.topics.find((t) => t.id === selectedContentMenuId) ?? state.topics[0];
    return `<section class="rounded-xl border border-zinc-200 bg-white p-6 space-y-5">
      <div class="flex flex-col justify-between gap-4 border-b border-zinc-200 pb-4 sm:flex-row sm:items-end">
        <div>
          <h3 class="text-base font-bold text-black">จัดการเนื้อหาตามรหัสเมนู (Menu_Content Table)</h3>
          <p class="text-xs text-zinc-600">
            เชื่อมโยงตารางเนื้อหาด้วยคีย์ <span class="font-mono font-semibold text-[#742B90]">menu_id</span> ที่สร้างจากชื่อเมนู เพื่อซิงค์กับ Google Sheets และไฟล์ .xlsx ได้อย่างเป็นระบบ
          </p>
        </div>
        <div class="w-full sm:w-80">
          <label for="content-menu-select" class="block text-xs font-semibold text-black">เลือกเมนู (menu_id → ชื่อเมนู)</label>
          <select id="content-menu-select" class="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs text-black">
            ${state.topics
              .map(
                (t) =>
                  `<option value="${escapeHtml(t.id)}" ${t.id === target?.id ? 'selected' : ''}>[${escapeHtml(t.id)}] ${escapeHtml(t.menuTitle)}</option>`
              )
              .join('')}
          </select>
        </div>
      </div>

      ${
        target
          ? `<form id="db-content-form" class="space-y-4">
              <div class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#742B90]/25 bg-[#F7F1FA] px-4 py-2.5 text-xs">
                <div>
                  <span class="font-bold text-[#742B90]">menu_id: ${escapeHtml(target.id)}</span>
                  <span class="mx-2 text-zinc-400">·</span>
                  <span class="font-semibold text-black">${escapeHtml(target.menuTitle)}</span>
                  <span class="mx-2 text-zinc-400">·</span>
                  <span class="text-zinc-600">${escapeHtml(target.domainTitle)}</span>
                </div>
                <button type="button" data-open-topic="${escapeHtml(target.id)}" class="font-semibold text-[#742B90] hover:underline">เปิดดูหน้ารายงาน →</button>
              </div>

              <div class="grid gap-4 lg:grid-cols-2">
                <div>
                  <label for="mc-desc" class="block text-xs font-semibold text-black">คำอธิบายหัวข้อ (description)</label>
                  <textarea id="mc-desc" rows="3" class="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm text-black">${escapeHtml(contentDesc)}</textarea>
                </div>
                <div>
                  <label for="mc-objectives" class="block text-xs font-semibold text-black">วัตถุประสงค์ (1 บรรทัดต่อ 1 ข้อ)</label>
                  <textarea id="mc-objectives" rows="3" class="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm text-black">${escapeHtml(contentObjectivesText)}</textarea>
                </div>
              </div>

              <div>
                <label for="mc-outcomes" class="block text-xs font-semibold text-black">ผลลัพธ์ที่เกิดกับผู้เรียน (student_outcomes)</label>
                <textarea id="mc-outcomes" rows="2" class="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm text-black">${escapeHtml(contentOutcomes)}</textarea>
              </div>

              <div class="grid gap-4 md:grid-cols-3">
                <div>
                  <label for="mc-reflection" class="block text-xs font-semibold text-emerald-800">จุดเด่นและความสำเร็จ</label>
                  <textarea id="mc-reflection" rows="3" class="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm text-black">${escapeHtml(contentReflection)}</textarea>
                </div>
                <div>
                  <label for="mc-improvement" class="block text-xs font-semibold text-amber-800">สิ่งที่ควรปรับปรุงพัฒนา</label>
                  <textarea id="mc-improvement" rows="3" class="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm text-black">${escapeHtml(contentImprovement)}</textarea>
                </div>
                <div>
                  <label for="mc-nextsteps" class="block text-xs font-semibold text-[#742B90]">แนวทางพัฒนาต่อยอด</label>
                  <textarea id="mc-nextsteps" rows="3" class="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm text-black">${escapeHtml(contentNextSteps)}</textarea>
                </div>
              </div>

              <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                <div>
                  <label for="mc-drive" class="block text-[11px] font-semibold text-zinc-700">Google Drive URL</label>
                  <input id="mc-drive" type="url" value="${escapeHtml(contentDriveUrl)}" class="mt-1 w-full rounded-lg border border-zinc-300 px-2.5 py-1.5 font-mono text-xs" />
                </div>
                <div>
                  <label for="mc-sheets" class="block text-[11px] font-semibold text-zinc-700">Google Sheets URL</label>
                  <input id="mc-sheets" type="url" value="${escapeHtml(contentSheetsUrl)}" class="mt-1 w-full rounded-lg border border-zinc-300 px-2.5 py-1.5 font-mono text-xs" />
                </div>
                <div>
                  <label for="mc-docs" class="block text-[11px] font-semibold text-zinc-700">Google Docs URL</label>
                  <input id="mc-docs" type="url" value="${escapeHtml(contentDocsUrl)}" class="mt-1 w-full rounded-lg border border-zinc-300 px-2.5 py-1.5 font-mono text-xs" />
                </div>
                <div>
                  <label for="mc-slides" class="block text-[11px] font-semibold text-zinc-700">Google Slides URL</label>
                  <input id="mc-slides" type="url" value="${escapeHtml(contentSlidesUrl)}" class="mt-1 w-full rounded-lg border border-zinc-300 px-2.5 py-1.5 font-mono text-xs" />
                </div>
                <div>
                  <label for="mc-canva" class="block text-[11px] font-semibold text-zinc-700">Canva URL</label>
                  <input id="mc-canva" type="url" value="${escapeHtml(contentCanvaUrl)}" class="mt-1 w-full rounded-lg border border-zinc-300 px-2.5 py-1.5 font-mono text-xs" />
                </div>
              </div>

              <div class="flex justify-end">
                <button type="submit" class="inline-flex items-center gap-1.5 rounded-lg bg-[#742B90] px-5 py-2 text-xs font-semibold text-white hover:bg-[#581E6E]">
                  ${iconSvg('save', 'h-4 w-4')}
                  <span>บันทึกเนื้อหาลงฐานข้อมูล (menu_id: ${escapeHtml(target.id)})</span>
                </button>
              </div>
            </form>`
          : ''
      }
    </section>`;
  };

  const renderEvidenceTabHtml = () => {
    const state = actions.getState();
    const allEvidenceEntries = getAllEvidenceEntries();
    const filteredEvidence =
      evMenuFilter === 'all'
        ? allEvidenceEntries
        : allEvidenceEntries.filter((e) => e.menuId === evMenuFilter);
    const selectedEvMenuTitle =
      state.topics.find((t) => t.id === evFormMenuId)?.menuTitle ?? '—';

    return `<div class="space-y-5">
      <form id="db-ev-form" class="rounded-xl border border-zinc-200 bg-white p-5 space-y-4">
        <div class="flex items-center justify-between">
          <div>
            <h3 class="text-base font-bold text-black">${
              evEditingId
                ? `แก้ไขรายการหลักฐาน (${escapeHtml(evEditingId)})`
                : 'เพิ่มหรือแก้ไขรายการหลักฐาน (Evidence_Items)'
            }</h3>
            <p class="text-xs text-zinc-600">เลือกข้อมูลจากฐานข้อมูลที่เคยบันทึกไว้เพื่อนำมาบันทึกเพิ่มเป็นรายการใหม่ หรือกรอกข้อมูลเพื่อเพิ่มลงในเมนูที่ต้องการ</p>
          </div>
          ${
            evEditingId
              ? `<button type="button" id="ev-cancel-edit-btn" class="text-xs font-semibold text-zinc-600 hover:underline">ยกเลิกการแก้ไข</button>`
              : ''
          }
        </div>

        <div class="grid gap-3 rounded-lg border border-[#742B90]/20 bg-[#F7F1FA] p-3.5 sm:grid-cols-2">
          <div>
            <label for="ev-saved-db-select" class="block text-xs font-semibold text-[#742B90]">เลือกข้อมูลจากฐานข้อมูลที่เคยบันทึกไว้</label>
            <select id="ev-saved-db-select" class="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs text-black">
              <option value="">-- สร้างรายการหลักฐานใหม่ --</option>
              ${allEvidenceEntries
                .map(
                  ({ menuId, row }) =>
                    `<option value="${escapeHtml(row.id)}" ${row.id === evSavedPresetId ? 'selected' : ''}>[${escapeHtml(row.id)}] ${escapeHtml(row.title)} (${escapeHtml(menuId)})</option>`
                )
                .join('')}
            </select>
          </div>
          <div>
            <span class="block text-xs font-semibold text-black">ชื่อเมนู (menu_title)</span>
            <div id="ev-menu-title-display" class="mt-1 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs font-semibold text-[#742B90]">${escapeHtml(selectedEvMenuTitle)}</div>
          </div>
        </div>

        <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label for="ev-menu-id-select" class="block text-xs font-semibold text-black">เมนูที่ผูกหลักฐาน (menu_id) *</label>
            <select id="ev-menu-id-select" class="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-xs text-black">
              ${state.topics
                .map(
                  (t) =>
                    `<option value="${escapeHtml(t.id)}" ${t.id === evFormMenuId ? 'selected' : ''}>[${escapeHtml(t.id)}] ${escapeHtml(t.menuTitle)}</option>`
                )
                .join('')}
            </select>
          </div>
          <div class="sm:col-span-2">
            <label for="ev-title-input" class="block text-xs font-semibold text-black">ชื่อรายการหลักฐาน *</label>
            <input id="ev-title-input" type="text" value="${escapeHtml(evTitleInput)}" placeholder="เช่น ภาพอินโฟกราฟิกสรุปบทเรียนจาก Canva" class="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-xs text-black" />
          </div>
          <div>
            <label for="ev-type-select" class="block text-xs font-semibold text-black">ประเภทไฟล์</label>
            <select id="ev-type-select" class="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-xs text-black">
              ${EVIDENCE_FILE_TYPES.map(
                (ft) => `<option value="${escapeHtml(ft)}" ${ft === evTypeInput ? 'selected' : ''}>${escapeHtml(ft)}</option>`
              ).join('')}
            </select>
          </div>
          <div>
            <label for="ev-date-input" class="block text-xs font-semibold text-black">วันที่บันทึก</label>
            <input id="ev-date-input" type="date" value="${escapeHtml(evDateInput)}" class="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-xs text-black" />
          </div>
          <div>
            <label for="ev-status-select" class="block text-xs font-semibold text-black">สถานะ</label>
            <select id="ev-status-select" class="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-xs text-black">
              <option value="ครบถ้วน" ${evStatusInput === 'ครบถ้วน' ? 'selected' : ''}>ครบถ้วน</option>
              <option value="กำลังดำเนินการ" ${evStatusInput === 'กำลังดำเนินการ' ? 'selected' : ''}>กำลังดำเนินการ</option>
              <option value="รอตรวจสอบ" ${evStatusInput === 'รอตรวจสอบ' ? 'selected' : ''}>รอตรวจสอบ</option>
            </select>
          </div>
          <div>
            <label for="ev-link-input" class="block text-xs font-semibold text-black">ลิงก์หลักฐาน (URL)</label>
            <input id="ev-link-input" type="url" value="${escapeHtml(evLinkInput)}" placeholder="https://..." class="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 font-mono text-xs text-black" />
          </div>
          <div>
            <label for="ev-note-input" class="block text-xs font-semibold text-black">หมายเหตุ</label>
            <input id="ev-note-input" type="text" value="${escapeHtml(evNoteInput)}" placeholder="รายละเอียดเพิ่มเติม" class="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-xs text-black" />
          </div>
        </div>

        <div class="flex justify-end">
          <button type="submit" class="inline-flex items-center gap-1.5 rounded-lg bg-[#742B90] px-4 py-2 text-xs font-semibold text-white hover:bg-[#581E6E]">
            ${evEditingId ? iconSvg('save', 'h-3.5 w-3.5') : iconSvg('plus', 'h-3.5 w-3.5')}
            <span>${evEditingId ? 'บันทึกการแก้ไขหลักฐาน' : 'เพิ่มหลักฐานลงตาราง'}</span>
          </button>
        </div>
      </form>

      <div class="rounded-xl border border-zinc-200 bg-white overflow-hidden">
        <div class="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 bg-zinc-50 px-4 py-3">
          <div class="text-xs font-bold text-black">ตารางหลักฐานทั้งหมด (${filteredEvidence.length} รายการ)</div>
          <select id="ev-menu-filter" aria-label="กรองหลักฐานตามเมนู" class="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs text-black">
            <option value="all" ${evMenuFilter === 'all' ? 'selected' : ''}>แสดงทุกเมนู (${allEvidenceEntries.length})</option>
            ${state.topics
              .map(
                (t) =>
                  `<option value="${escapeHtml(t.id)}" ${evMenuFilter === t.id ? 'selected' : ''}>[${escapeHtml(t.id)}] ${escapeHtml(t.menuTitle)} (${t.evidenceRows.length})</option>`
              )
              .join('')}
          </select>
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-left text-xs">
            <thead>
              <tr class="border-b border-zinc-200 bg-[#742B90] font-semibold text-white">
                <th class="px-3 py-2.5">evidence_id</th>
                <th class="px-3 py-2.5">menu_id</th>
                <th class="px-3 py-2.5">ชื่อเมนู</th>
                <th class="px-3 py-2.5">รายการหลักฐาน</th>
                <th class="px-3 py-2.5">ประเภท</th>
                <th class="px-3 py-2.5">วันที่</th>
                <th class="px-3 py-2.5">สถานะ</th>
                <th class="px-3 py-2.5 text-right">จัดการ</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-zinc-100">
              ${filteredEvidence
                .map(
                  ({ menuId, menuTitle, row }) => `<tr class="hover:bg-zinc-50">
                    <td class="px-3 py-2.5 font-mono font-semibold text-black whitespace-nowrap">${escapeHtml(row.id)}</td>
                    <td class="px-3 py-2.5 font-mono font-semibold text-[#742B90]">${escapeHtml(menuId)}</td>
                    <td class="px-3 py-2.5 text-zinc-700">${escapeHtml(menuTitle)}</td>
                    <td class="px-3 py-2.5 font-medium text-black">
                      ${escapeHtml(row.title)}
                      ${
                        safeUrl(row.linkUrl)
                          ? `<a href="${escapeHtml(safeUrl(row.linkUrl))}" target="_blank" rel="noopener noreferrer" class="ml-2 inline-flex items-center text-[11px] font-semibold text-[#742B90] hover:underline">เปิดลิงก์</a>`
                          : ''
                      }
                    </td>
                    <td class="px-3 py-2.5">${escapeHtml(row.fileType)}</td>
                    <td class="px-3 py-2.5 font-mono tabular-nums">${escapeHtml(row.recordedDate)}</td>
                    <td class="px-3 py-2.5">${escapeHtml(row.status)}</td>
                    <td class="px-3 py-2.5 text-right whitespace-nowrap">
                      <button type="button" data-ev-edit-menu="${escapeHtml(menuId)}" data-ev-edit-id="${escapeHtml(row.id)}" class="mr-2 font-semibold text-[#742B90] hover:underline">แก้ไข</button>
                      <button type="button" data-ev-del-menu="${escapeHtml(menuId)}" data-ev-del-id="${escapeHtml(row.id)}" class="font-semibold text-red-600 hover:underline">ลบ</button>
                    </td>
                  </tr>`
                )
                .join('')}
            </tbody>
          </table>
        </div>
      </div>
    </div>`;
  };

  const render = () => {
    const state = actions.getState();
    const isAppsScriptReady = validateAppsScriptUrl(state.sync.appsScriptUrl).valid;
    const allEvidenceEntries = getAllEvidenceEntries();

    const subTabs = [
      { id: 'tables' as const, label: 'ตาราง Google Sheets (6 ชีต)', icon: 'table-2' as const },
      { id: 'menus' as const, label: `หมวดหมู่ & เมนู (${state.categories.length} / ${state.topics.length})`, icon: 'layers' as const },
      { id: 'content' as const, label: 'เนื้อหาตาม ID เมนู (Menu_Content)', icon: 'database' as const },
      { id: 'evidence' as const, label: `หลักฐานตาม ID (${allEvidenceEntries.length})`, icon: 'link-2' as const },
    ];

    let tabBodyHtml = '';
    if (dbSubTab === 'tables') {
      tabBodyHtml = '<div id="six-sheet-editor-host"></div>';
    } else if (dbSubTab === 'menus') {
      tabBodyHtml = renderMenusTabHtml();
    } else if (dbSubTab === 'content') {
      tabBodyHtml = renderContentTabHtml();
    } else if (dbSubTab === 'evidence') {
      tabBodyHtml = renderEvidenceTabHtml();
    }

    container.innerHTML = `<div class="space-y-6">
      <div class="flex flex-col justify-between gap-4 border-b border-zinc-200 pb-4 lg:flex-row lg:items-end">
        <div>
          <div class="text-xs font-semibold text-[#742B90]">GOOGLE SHEETS 6-SHEET DATABASE · APPS SCRIPT SYNC</div>
          <h2 class="mt-1 text-2xl font-bold text-black">ฐานข้อมูล Google Sheets (6 ชีต) เพิ่ม ลบ และแก้ไขข้อมูลทั้งระบบ</h2>
          <p class="mt-1 text-sm text-zinc-600">จัดการและซิงค์ข้อมูลโดยตรงทั้ง 6 ชีต (Categories, Menus, Menu_Content, Evidence_Items, Schedule, Profile_Workload) ผูกกับ Google Spreadsheet</p>
        </div>
        <div class="flex flex-wrap items-center gap-2 shrink-0 no-print">
          <button type="button" id="db-reset-defaults-btn" class="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs font-semibold text-zinc-700 hover:border-red-400 hover:text-red-700">
            ${iconSvg('refresh-cw', 'h-3.5 w-3.5')}
            <span>รีเซ็ตค่าเริ่มต้น</span>
          </button>
          <button type="button" id="db-print-btn" class="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3.5 py-2 text-xs font-semibold text-black hover:bg-zinc-50">
            ${iconSvg('printer', 'h-4 w-4')}
            <span>พิมพ์รายงาน</span>
          </button>
          <label class="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#742B90] bg-white px-3.5 py-2 text-xs font-semibold text-[#742B90] hover:bg-[#F7F1FA]">
            ${iconSvg('upload', 'h-4 w-4')}
            <span>นำเข้า .xlsx / .csv</span>
            <input id="db-xlsx-import-input" type="file" accept=".xlsx,.xls,.csv" class="sr-only" />
          </label>
          <button type="button" id="db-xlsx-export-btn" class="inline-flex items-center gap-1.5 rounded-lg bg-[#742B90] px-4 py-2 text-xs font-semibold text-white hover:bg-[#581E6E]">
            ${iconSvg('download', 'h-4 w-4')}
            <span>ส่งออก .xlsx (6 ชีต)</span>
          </button>
        </div>
      </div>

      <section class="rounded-xl border border-[#742B90]/25 bg-[#F7F1FA]/60 px-4 py-3.5 no-print">
        <div class="flex flex-col justify-between gap-3 xl:flex-row xl:items-center">
          <div class="space-y-1">
            <div class="flex flex-wrap items-center gap-2 text-xs">
              ${iconSvg('file-spreadsheet', 'h-4 w-4 text-[#742B90] shrink-0')}
              <span class="font-bold text-black">Google Spreadsheet ID:</span>
              <span class="font-mono font-semibold text-[#742B90] break-all">${escapeHtml(state.sync.spreadsheetId || 'ยังไม่ได้ระบุ ID')}</span>
              ${
                state.sync.spreadsheetId
                  ? `<a href="https://docs.google.com/spreadsheets/d/${encodeURIComponent(state.sync.spreadsheetId)}/edit" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1 font-semibold text-[#742B90] hover:underline whitespace-nowrap">
                      <span>เปิดสเปรดชีต</span>
                      ${iconSvg('external-link', 'h-3 w-3')}
                    </a>`
                  : ''
              }
            </div>
            <div class="flex flex-wrap items-center gap-3 text-[11px] text-zinc-600">
              <span class="inline-flex items-center gap-1.5 font-medium text-black">
                <span class="h-2 w-2 rounded-full ${isAppsScriptReady ? 'bg-emerald-600' : 'bg-amber-500'}"></span>
                ${
                  isAppsScriptReady
                    ? 'เชื่อมต่อ Apps Script Web App แล้ว (Push/Pull 2 ทางพร้อมใช้งาน)'
                    : 'ยังไม่ได้วาง Apps Script Web App URL (ใช้ดึงจากลิงก์แชร์ หรือไปตั้งค่า Apps Script)'
                }
              </span>
              ${state.sync.lastSyncedAt ? `<span>ซิงค์ล่าสุด: ${escapeHtml(state.sync.lastSyncedAt)}</span>` : ''}
            </div>
          </div>

          <div class="flex flex-wrap items-center gap-2 shrink-0">
            <button type="button" id="db-push-sheets-btn" ${!isAppsScriptReady || dbSyncBusy ? 'disabled' : ''} class="inline-flex items-center gap-1.5 rounded-lg bg-[#742B90] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#581E6E] disabled:opacity-50">
              ${iconSvg('cloud-upload', 'h-3.5 w-3.5')}
              <span>ส่งขึ้น Sheets (Push)</span>
            </button>
            <button type="button" id="db-pull-sheets-btn" ${!state.sync.spreadsheetId.trim() || dbSyncBusy ? 'disabled' : ''} class="inline-flex items-center gap-1.5 rounded-lg border border-[#742B90] bg-white px-3.5 py-2 text-xs font-semibold text-[#742B90] hover:bg-[#F7F1FA] disabled:opacity-50">
              ${iconSvg('refresh-cw', `h-3.5 w-3.5 ${dbSyncBusy ? 'animate-spin' : ''}`)}
              <span>${isAppsScriptReady ? 'ดึงจาก Sheets (Pull)' : 'ดึงจากลิงก์แชร์ Sheets'}</span>
            </button>
            <button type="button" data-nav="workspace-sync" class="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs font-semibold text-black hover:border-[#742B90] hover:text-[#742B90]">
              ${iconSvg('code', 'h-3.5 w-3.5')}
              <span>ตั้งค่า Apps Script</span>
            </button>
          </div>
        </div>
      </section>

      ${dbStatusMsg ? `<div id="db-status-banner" role="status" class="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">${escapeHtml(dbStatusMsg)}</div>` : ''}
      ${dbErrorMsg ? `<div id="db-error-banner" role="alert" class="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">${escapeHtml(dbErrorMsg)}</div>` : ''}

      <div class="flex flex-wrap items-center gap-1.5 rounded-xl border border-zinc-200 bg-zinc-50 p-1.5 no-print">
        ${subTabs
          .map(
            (tab) => `<button type="button" data-db-subtab="${tab.id}" class="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
              dbSubTab === tab.id
                ? 'bg-[#742B90] text-white'
                : 'bg-white text-black border border-zinc-200 hover:border-[#742B90] hover:text-[#742B90]'
            }">
              ${iconSvg(tab.icon, 'h-3.5 w-3.5')}
              <span>${escapeHtml(tab.label)}</span>
            </button>`
          )
          .join('')}
      </div>

      ${tabBodyHtml}
    </div>`;

    bindEvents();
  };

  const bindMenusTableRowEvents = () => {
    const tbody = container.querySelector('#db-menus-tbody');
    if (!tbody) return;
    tbody.querySelectorAll<HTMLSelectElement>('[data-move-menu-cat]').forEach((sel) => {
      sel.addEventListener('change', () => {
        const topicId = sel.dataset.moveMenuCat;
        const state = actions.getState();
        const topic = state.topics.find((t) => t.id === topicId);
        const cat = state.categories.find((c) => c.id === sel.value);
        if (topic && cat) {
          dbStatusMsg = `จัดหมวดหมู่เมนู "${topic.menuTitle}" ไปยัง "${cat.title}" แล้ว`;
          dbErrorMsg = '';
          actions.saveTopic({
            ...topic,
            domainId: cat.id,
            domainTitle: cat.title,
            indicatorCountLabel: cat.indicatorsLabel,
            updatedAt: new Date().toISOString().slice(0, 10),
          });
        }
      });
    });

    tbody.querySelectorAll<HTMLButtonElement>('[data-menu-go-content]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const topic = actions.getState().topics.find((t) => t.id === btn.dataset.menuGoContent);
        if (topic) {
          syncContentFieldsFromTopic(topic);
          dbSubTab = 'content';
          dbErrorMsg = '';
          render();
        }
      });
    });

    tbody.querySelectorAll<HTMLButtonElement>('[data-menu-quick-edit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const topic = actions.getState().topics.find((t) => t.id === btn.dataset.menuQuickEdit);
        if (topic) {
          editingMenuOrigId = topic.id;
          menuTitleInput = topic.menuTitle;
          menuIdInput = topic.id;
          menuIdManual = true;
          menuCategoryInput = topic.domainId;
          menuIndicatorInput = topic.indicatorCode;
          menuYearInput = topic.academicYear;
          menuFiscalInput = topic.fiscalYear;
          menuStatusInput = topic.status;
          menuDescInput = topic.description;
          showMenuForm = true;
          dbErrorMsg = '';
          render();
        }
      });
    });

    tbody.querySelectorAll<HTMLButtonElement>('[data-menu-full-edit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tid = btn.dataset.menuFullEdit;
        if (tid) actions.openTopic(tid, true);
      });
    });

    tbody.querySelectorAll<HTMLButtonElement>('[data-menu-delete]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const topic = actions.getState().topics.find((t) => t.id === btn.dataset.menuDelete);
        if (!topic) return;
        actions.openConfirm({
          title: 'ยืนยันการลบเมนูออกจากฐานข้อมูล',
          description: `ต้องการลบเมนู "${topic.menuTitle}" (menu_id: ${topic.id}) พร้อมเนื้อหาและหลักฐานทั้งหมดหรือไม่?`,
          confirmLabel: 'ลบเมนู',
          onConfirm: () => {
            dbStatusMsg = `ลบเมนู "${topic.menuTitle}" ออกจากระบบแล้ว`;
            dbErrorMsg = '';
            actions.deleteTopic(topic.id);
          },
        });
      });
    });
  };

  const bindEvents = () => {
    container.querySelector<HTMLButtonElement>('#db-reset-defaults-btn')?.addEventListener('click', () => {
      actions.openConfirm({
        title: 'ยืนยันการรีเซ็ตข้อมูลกลับเป็นค่าเริ่มต้น',
        description:
          'ข้อมูลหมวดหมู่ (km01–km06), เมนู, หลักฐาน, ตารางสอน และภาระงานจะถูกรีเซ็ตกลับเป็นฐานข้อมูลเริ่มต้นจาก Google Sheets (ยังเก็บการตั้งค่า Apps Script URL ไว้)',
        confirmLabel: 'ยืนยันรีเซ็ตค่าเริ่มต้น',
        onConfirm: () => {
          dbStatusMsg = 'รีเซ็ตฐานข้อมูลกลับเป็นค่าเริ่มต้น (km01–km06) เรียบร้อยแล้ว';
          dbErrorMsg = '';
          actions.resetDatabaseToDefaults();
        },
      });
    });

    container.querySelector<HTMLButtonElement>('#db-print-btn')?.addEventListener('click', () => {
      window.print();
    });

    container.querySelector<HTMLButtonElement>('#db-xlsx-export-btn')?.addEventListener('click', () => {
      const fileName = downloadKmWorkbookXlsx(actions.getState());
      dbErrorMsg = '';
      dbStatusMsg = `ส่งออกไฟล์ฐานข้อมูล .xlsx (6 ชีต: Categories, Menus, Menu_Content, Evidence_Items, Schedule, Profile_Workload) เรียบร้อยแล้ว: ${fileName}`;
      render();
    });

    const importInput = container.querySelector<HTMLInputElement>('#db-xlsx-import-input');
    importInput?.addEventListener('change', async () => {
      const file = importInput.files?.[0];
      if (!file) return;
      dbErrorMsg = '';
      dbStatusMsg = '';
      try {
        const parsed = await parseKmWorkbookFile(file, actions.getState());
        if (parsed.importedCount === 0) {
          dbErrorMsg = 'ไม่พบข้อมูลสำหรับนำเข้าในไฟล์ Excel (.xlsx) หรือ CSV ที่เลือก';
          render();
          return;
        }
        const summary = parsed.importSummaryLabel || `${parsed.importedCount} รายการ`;
        actions.openConfirm({
          title: 'ยืนยันการนำเข้าข้อมูลจากไฟล์ (.xlsx / .csv)',
          description: `พบข้อมูล (${summary}) จากไฟล์ "${file.name}" ต้องการนำเข้าข้อมูลเข้าสู่ฐานข้อมูลหรือไม่?`,
          confirmLabel: 'นำเข้าข้อมูล',
          danger: false,
          onConfirm: () => {
            dbStatusMsg = `นำเข้าข้อมูลจาก "${file.name}" สำเร็จ (${summary})`;
            dbErrorMsg = '';
            actions.importDatabase(parsed);
          },
        });
      } catch (err) {
        dbErrorMsg = err instanceof Error ? err.message : 'ไม่สามารถอ่านไฟล์ .xlsx หรือ .csv ได้';
        render();
      } finally {
        importInput.value = '';
      }
    });

    container.querySelector<HTMLButtonElement>('#db-push-sheets-btn')?.addEventListener('click', () => {
      const state = actions.getState();
      actions.openConfirm({
        title: 'ยืนยันการซิงค์ข้อมูล 6 ชีตขึ้น Google Sheets',
        description: `ระบบจะส่งข้อมูลทั้ง 6 ชีต (${state.categories.length} หมวดหมู่ · ${state.topics.length} เมนู) ไปยังสเปรดชีต ID: ${state.sync.spreadsheetId} ต้องการดำเนินการต่อหรือไม่?`,
        confirmLabel: 'ยืนยันส่งข้อมูล (Push)',
        danger: false,
        onConfirm: () => {
          const latestCheck = actions.getState();
          const id = latestCheck.sync.spreadsheetId.trim();
          if (!id) {
            dbErrorMsg = 'กรุณาระบุ Google Spreadsheet ID ก่อนส่งข้อมูล';
            render();
            return;
          }
          actions.requestAppsScriptPassword(async (scriptPassword) => {
            const latest = actions.getState();
            dbSyncBusy = true;
            dbErrorMsg = '';
            dbStatusMsg = '';
            render();
            try {
              const res = await pushToGoogleSheets(
                latest.sync.appsScriptUrl,
                id,
                latest,
                scriptPassword
              );
              const now = new Date().toLocaleString('th-TH');
              dbStatusMsg = `ซิงค์ฐานข้อมูลทั้ง 6 ชีต (${res.updatedRows} แถว) ขึ้นสเปรดชีต "${res.sheetTitle}" เรียบร้อยแล้ว`;
              dbSyncBusy = false;
              actions.updateSyncMeta(id, latest.sync.driveFolderId, latest.sync.appsScriptUrl, now);
            } catch (err) {
              dbSyncBusy = false;
              dbErrorMsg = err instanceof Error ? err.message : 'ไม่สามารถส่งข้อมูลขึ้น Google Sheets ได้';
              render();
            }
          });
        },
      });
    });

    container.querySelector<HTMLButtonElement>('#db-pull-sheets-btn')?.addEventListener('click', () => {
      const state = actions.getState();
      actions.openConfirm({
        title: 'ยืนยันการดึงข้อมูล 6 ชีตจาก Google Sheets',
        description: `ระบบจะดึงข้อมูลทั้ง 6 ชีตจากสเปรดชีต ID: ${state.sync.spreadsheetId} มาอัปเดตฐานข้อมูลในหน้าเว็บปัจจุบัน ต้องการดำเนินการต่อหรือไม่?`,
        confirmLabel: 'ยืนยันดึงข้อมูล (Pull)',
        danger: false,
        onConfirm: async () => {
          const latest = actions.getState();
          const id = latest.sync.spreadsheetId.trim();
          if (!id) {
            dbErrorMsg = 'กรุณาระบุ Google Spreadsheet ID ก่อนดึงข้อมูล';
            render();
            return;
          }
          const isReady = validateAppsScriptUrl(latest.sync.appsScriptUrl).valid;
          dbSyncBusy = true;
          dbErrorMsg = '';
          dbStatusMsg = '';
          render();
          try {
            if (isReady) {
              const res = await pullFromGoogleSheets(latest.sync.appsScriptUrl, id, latest);
              const now = new Date().toLocaleString('th-TH');
              dbStatusMsg = `ดึงข้อมูล 6 ชีตจาก Google Sheets ("${res.sheetTitle}") ผ่าน Apps Script สำเร็จ: ${res.categories.length} หมวดหมู่ · ${res.topics.length} เมนู`;
              dbSyncBusy = false;
              actions.pullDatabase(
                {
                  categories: res.categories,
                  topics: res.topics,
                  schedule: res.schedule,
                  workload: res.workload,
                  profile: res.profile,
                },
                now
              );
            } else {
              try {
                const response = await fetch(`/api/google-sheet-export/${encodeURIComponent(id)}`);
                if (!response.ok) {
                  throw new Error(`HTTP ${response.status}`);
                }
                const buffer = await response.arrayBuffer();
                const parsed = parseKmWorkbookBuffer(buffer, latest);
                const now = new Date().toLocaleString('th-TH');
                dbStatusMsg = `นำเข้าข้อมูล 6 ชีตจาก Google Sheets (${id}) สำเร็จ: ${parsed.categories.length} หมวดหมู่ · ${parsed.topics.length} เมนู`;
                dbSyncBusy = false;
                actions.updateSyncMeta(id, latest.sync.driveFolderId, latest.sync.appsScriptUrl, now);
                actions.pullDatabase(
                  {
                    categories: parsed.categories,
                    topics: parsed.topics,
                    schedule: parsed.schedule,
                    workload: parsed.workload,
                    profile: parsed.profile,
                  },
                  now
                );
              } catch {
                const gvizRes = await pullFromPublicGoogleSheetGviz(id, latest);
                const now = new Date().toLocaleString('th-TH');
                dbStatusMsg = `ดึงข้อมูลจาก Google Sheets GViz (${gvizRes.sheetTitle}) สำเร็จ: ${gvizRes.categories.length} หมวดหมู่ · ${gvizRes.topics.length} เมนู`;
                dbSyncBusy = false;
                actions.updateSyncMeta(id, latest.sync.driveFolderId, latest.sync.appsScriptUrl, now);
                actions.pullDatabase(
                  {
                    categories: gvizRes.categories,
                    topics: gvizRes.topics,
                    schedule: gvizRes.schedule,
                    workload: gvizRes.workload,
                    profile: gvizRes.profile,
                  },
                  now
                );
              }
            }
          } catch (err) {
            dbSyncBusy = false;
            dbErrorMsg = err instanceof Error ? err.message : 'ไม่สามารถดึงข้อมูลจาก Google Sheets ได้';
            render();
          }
        },
      });
    });

    container.querySelectorAll<HTMLButtonElement>('[data-db-subtab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextTab = btn.dataset.dbSubtab as DatabaseSubTab;
        if (nextTab) {
          dbSubTab = nextTab;
          dbErrorMsg = '';
          render();
        }
      });
    });

    if (dbSubTab === 'tables') {
      const host = container.querySelector<HTMLElement>('#six-sheet-editor-host');
      if (host) {
        mountSixSheetEditorPanel(host, actions, {
          activeSheet: dbActiveSheetPreview,
          onChangeSheet: (sheet) => {
            dbActiveSheetPreview = sheet;
          },
          onNotify: (msg, isError) => {
            if (isError) {
              dbErrorMsg = msg;
              dbStatusMsg = '';
              render();
            } else {
              dbStatusMsg = msg;
              dbErrorMsg = '';
              const statusEl = container.querySelector('#db-status-banner');
              if (!statusEl) render();
            }
          },
        });
      }
    } else if (dbSubTab === 'menus') {
      container.querySelector<HTMLButtonElement>('#db-new-cat-btn')?.addEventListener('click', () => {
        const cats = actions.getState().categories;
        editingCatId = null;
        catTitleInput = '';
        catIdInput = '';
        catIdManual = false;
        catIndicatorsInput = 'ตัวชี้วัด';
        catSortOrderInput = cats.reduce((max, c) => Math.max(max, c.sortOrder), 0) + 1;
        showCatForm = true;
        dbErrorMsg = '';
        render();
      });

      container.querySelectorAll<HTMLButtonElement>('[data-edit-cat]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const cat = actions.getState().categories.find((c) => c.id === btn.dataset.editCat);
          if (cat) {
            editingCatId = cat.id;
            catTitleInput = cat.title;
            catIdInput = cat.id;
            catIdManual = true;
            catIndicatorsInput = cat.indicatorsLabel;
            catSortOrderInput = cat.sortOrder;
            showCatForm = true;
            dbErrorMsg = '';
            render();
          }
        });
      });

      container.querySelectorAll<HTMLButtonElement>('[data-del-cat]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const cat = actions.getState().categories.find((c) => c.id === btn.dataset.delCat);
          if (!cat) return;
          actions.openConfirm({
            title: 'ยืนยันการลบหมวดหมู่',
            description: `ต้องการลบหมวดหมู่ "${cat.title}" หรือไม่? เมนูที่อยู่ในหมวดหมู่นี้จะถูกย้ายไปยังหมวดหมู่อื่นโดยไม่สูญหาย`,
            confirmLabel: 'ลบหมวดหมู่',
            onConfirm: () => {
              const state = actions.getState();
              if (state.categories.length <= 1) {
                dbErrorMsg = 'ต้องมีหมวดหมู่เหลืออยู่อย่างน้อย 1 หมวดหมู่';
                render();
                return;
              }
              const remaining = state.categories.filter((c) => c.id !== cat.id);
              const fallbackCat =
                remaining.find((c) => !isSystemNavCategory(c.id)) ?? remaining[0];
              const reassignedTopics = state.topics.map((t) =>
                t.domainId === cat.id
                  ? {
                      ...t,
                      domainId: fallbackCat.id,
                      domainTitle: fallbackCat.title,
                      indicatorCountLabel: fallbackCat.indicatorsLabel,
                    }
                  : t
              );
              if (dbDomainFilter === cat.id) dbDomainFilter = 'all';
              dbStatusMsg = `ลบหมวดหมู่ "${cat.title}" แล้ว (ย้ายเมนูเดิมไปยัง "${fallbackCat.title}")`;
              dbErrorMsg = '';
              actions.saveCategories(remaining, reassignedTopics);
            },
          });
        });
      });

      if (showCatForm) {
        const catTitleEl = container.querySelector<HTMLInputElement>('#cat-title-input');
        const catIdEl = container.querySelector<HTMLInputElement>('#cat-id-input');
        const catIndEl = container.querySelector<HTMLInputElement>('#cat-ind-input');
        const catOrderEl = container.querySelector<HTMLInputElement>('#cat-order-input');

        catTitleEl?.addEventListener('input', () => {
          catTitleInput = catTitleEl.value;
          if (!catIdManual) {
            const otherIds = actions
              .getState()
              .categories.filter((c) => c.id !== editingCatId)
              .map((c) => c.id);
            catIdInput = catTitleInput.trim()
              ? generateCategoryIdFromTitle(catTitleInput, otherIds)
              : '';
            if (catIdEl) catIdEl.value = catIdInput;
          }
        });
        catIdEl?.addEventListener('input', () => {
          catIdManual = true;
          catIdInput = catIdEl.value;
        });
        catIndEl?.addEventListener('input', () => {
          catIndicatorsInput = catIndEl.value;
        });
        catOrderEl?.addEventListener('input', () => {
          catSortOrderInput = Math.max(1, Number(catOrderEl.value) || 1);
        });

        container.querySelector<HTMLButtonElement>('#cat-gen-id-btn')?.addEventListener('click', () => {
          catIdManual = false;
          const otherIds = actions
            .getState()
            .categories.filter((c) => c.id !== editingCatId)
            .map((c) => c.id);
          catIdInput = generateCategoryIdFromTitle(catTitleInput, otherIds);
          if (catIdEl) catIdEl.value = catIdInput;
        });

        container.querySelector<HTMLButtonElement>('#cat-cancel-btn')?.addEventListener('click', () => {
          showCatForm = false;
          render();
        });

        container.querySelector<HTMLFormElement>('#db-cat-form')?.addEventListener('submit', (e) => {
          e.preventDefault();
          const state = actions.getState();
          const title = catTitleInput.trim();
          if (!title) {
            dbErrorMsg = 'กรุณาระบุชื่อหมวดหมู่';
            render();
            return;
          }
          const otherIds = state.categories
            .filter((c) => c.id !== editingCatId)
            .map((c) => c.id);
          const nextId = catIdInput.trim() || generateCategoryIdFromTitle(title, otherIds);
          if (otherIds.includes(nextId)) {
            dbErrorMsg = `รหัสหมวดหมู่ "${nextId}" มีอยู่แล้วในระบบ`;
            render();
            return;
          }
          const indicatorsLabel = catIndicatorsInput.trim() || 'ตัวชี้วัด';
          const nextOrder = Math.max(1, Number(catSortOrderInput) || 1);
          showCatForm = false;
          dbErrorMsg = '';

          if (editingCatId) {
            const prevCatId = editingCatId;
            editingCatId = null;
            const updatedCategories = state.categories
              .map((c) =>
                c.id === prevCatId
                  ? { ...c, id: nextId, title, indicatorsLabel, sortOrder: nextOrder }
                  : c
              )
              .sort((a, b) => a.sortOrder - b.sortOrder);
            const updatedTopics = state.topics.map((t) =>
              t.domainId === prevCatId
                ? {
                    ...t,
                    domainId: nextId,
                    domainTitle: title,
                    indicatorCountLabel: indicatorsLabel,
                    updatedAt: new Date().toISOString().slice(0, 10),
                  }
                : t
            );
            dbStatusMsg = `อัปเดตหมวดหมู่ "${title}" (${nextId}) เรียบร้อยแล้ว`;
            actions.saveCategories(updatedCategories, updatedTopics);
          } else {
            const newCategory: KmCategory = {
              id: nextId,
              title,
              indicatorsLabel,
              sortOrder: nextOrder,
            };
            const nextCategories = [...state.categories, newCategory].sort(
              (a, b) => a.sortOrder - b.sortOrder
            );
            dbStatusMsg = `เพิ่มหมวดหมู่ใหม่ "${title}" (${nextId}) เรียบร้อยแล้ว`;
            actions.saveCategories(nextCategories);
          }
        });
      }

      container.querySelector<HTMLButtonElement>('#db-new-menu-btn')?.addEventListener('click', () => {
        const state = actions.getState();
        const sortedCats = [...state.categories].sort((a, b) => a.sortOrder - b.sortOrder);
        editingMenuOrigId = null;
        menuTitleInput = '';
        menuIdInput = '';
        menuIdManual = false;
        menuCategoryInput =
          sortedCats.find((c) => !isSystemNavCategory(c.id))?.id ??
          sortedCats[0]?.id ??
          'km03';
        menuIndicatorInput = 'ตัวชี้วัดที่ 1';
        menuYearInput = '2568';
        menuFiscalInput = '2569';
        menuStatusInput = 'กำลังดำเนินการ';
        menuDescInput = '';
        showMenuForm = true;
        dbErrorMsg = '';
        render();
      });

      if (showMenuForm) {
        const mTitleEl = container.querySelector<HTMLInputElement>('#menu-title-input');
        const mIdEl = container.querySelector<HTMLInputElement>('#menu-id-input');
        const mCatEl = container.querySelector<HTMLSelectElement>('#menu-category-select');
        const mIndEl = container.querySelector<HTMLInputElement>('#menu-ind-input');
        const mStatusEl = container.querySelector<HTMLSelectElement>('#menu-status-select');
        const mYearEl = container.querySelector<HTMLInputElement>('#menu-year-input');
        const mFiscalEl = container.querySelector<HTMLInputElement>('#menu-fiscal-input');
        const mDescEl = container.querySelector<HTMLInputElement>('#menu-desc-input');

        mTitleEl?.addEventListener('input', () => {
          menuTitleInput = mTitleEl.value;
          if (!menuIdManual) {
            const otherIds = actions
              .getState()
              .topics.filter((t) => t.id !== editingMenuOrigId)
              .map((t) => t.id);
            menuIdInput = menuTitleInput.trim()
              ? generateMenuIdFromTitle(menuTitleInput, otherIds)
              : '';
            if (mIdEl) mIdEl.value = menuIdInput;
          }
        });
        mIdEl?.addEventListener('input', () => {
          menuIdManual = true;
          menuIdInput = mIdEl.value;
        });
        mCatEl?.addEventListener('change', () => {
          menuCategoryInput = mCatEl.value;
        });
        mIndEl?.addEventListener('input', () => {
          menuIndicatorInput = mIndEl.value;
        });
        mStatusEl?.addEventListener('change', () => {
          menuStatusInput = mStatusEl.value as EvidenceStatus;
        });
        mYearEl?.addEventListener('input', () => {
          menuYearInput = mYearEl.value;
        });
        mFiscalEl?.addEventListener('input', () => {
          menuFiscalInput = mFiscalEl.value;
        });
        mDescEl?.addEventListener('input', () => {
          menuDescInput = mDescEl.value;
        });

        container.querySelector<HTMLButtonElement>('#menu-gen-id-btn')?.addEventListener('click', () => {
          menuIdManual = false;
          const otherIds = actions
            .getState()
            .topics.filter((t) => t.id !== editingMenuOrigId)
            .map((t) => t.id);
          menuIdInput = generateMenuIdFromTitle(menuTitleInput, otherIds);
          if (mIdEl) mIdEl.value = menuIdInput;
        });

        container.querySelector<HTMLButtonElement>('#menu-cancel-btn')?.addEventListener('click', () => {
          showMenuForm = false;
          render();
        });

        container.querySelector<HTMLFormElement>('#db-menu-form')?.addEventListener('submit', (e) => {
          e.preventDefault();
          const state = actions.getState();
          const sortedCats = [...state.categories].sort((a, b) => a.sortOrder - b.sortOrder);
          const title = menuTitleInput.trim();
          if (!title) {
            dbErrorMsg = 'กรุณาระบุชื่อเมนู';
            render();
            return;
          }
          const otherIds = state.topics
            .filter((t) => t.id !== editingMenuOrigId)
            .map((t) => t.id);
          const derivedId = menuIdInput.trim() || generateMenuIdFromTitle(title, otherIds);
          if (otherIds.includes(derivedId)) {
            dbErrorMsg = `รหัสเมนู (menu_id) "${derivedId}" ซ้ำกับเมนูอื่นในฐานข้อมูล`;
            render();
            return;
          }
          const cat = state.categories.find((c) => c.id === menuCategoryInput) ?? sortedCats[0];
          const today = new Date().toISOString().slice(0, 10);
          showMenuForm = false;
          dbErrorMsg = '';

          if (editingMenuOrigId) {
            const existing = state.topics.find((t) => t.id === editingMenuOrigId);
            if (!existing) return;
            const prevId = editingMenuOrigId;
            editingMenuOrigId = null;
            if (selectedContentMenuId === prevId) selectedContentMenuId = derivedId;
            dbStatusMsg = `บันทึกการแก้ไขเมนู "${title}" (ID: ${derivedId}) เรียบร้อยแล้ว`;
            actions.saveTopic(
              {
                ...existing,
                id: derivedId,
                domainId: cat?.id ?? existing.domainId,
                domainTitle: cat?.title ?? existing.domainTitle,
                indicatorCountLabel: cat?.indicatorsLabel ?? existing.indicatorCountLabel,
                indicatorCode: menuIndicatorInput.trim() || existing.indicatorCode,
                menuTitle: title,
                academicYear: menuYearInput.trim() || '2568',
                fiscalYear: menuFiscalInput.trim() || '2569',
                status: menuStatusInput,
                description: menuDescInput.trim() || existing.description,
                updatedAt: today,
              },
              prevId
            );
          } else {
            const newTopic: KmTopic = {
              id: derivedId,
              domainId:
                cat?.id ??
                sortedCats.find((c) => !isSystemNavCategory(c.id))?.id ??
                'km03',
              domainTitle: cat?.title ?? 'หมวดหมู่ทั่วไป',
              indicatorCountLabel: cat?.indicatorsLabel ?? 'ตัวชี้วัด',
              indicatorCode: menuIndicatorInput.trim() || 'ตัวชี้วัดเพิ่มเติม',
              menuTitle: title,
              academicYear: menuYearInput.trim() || '2568',
              fiscalYear: menuFiscalInput.trim() || '2569',
              description:
                menuDescInput.trim() ||
                `คลังความรู้และหลักฐานผลการดำเนินงานด้าน "${title}" โรงเรียนนครสวรรค์`,
              objectives: [
                `เพื่อรวบรวมองค์ความรู้และหลักฐานผลการปฏิบัติงานในหัวข้อ ${title}`,
              ],
              evidenceRows: [],
              attachments: [],
              workspaceLinks: {
                driveFolderUrl: '',
                sheetsUrl: '',
                docsUrl: '',
                slidesUrl: '',
                canvaUrl: '',
              },
              studentOutcomes: 'ผู้เรียนได้รับการพัฒนาทักษะและคุณลักษณะตามมาตรฐานการเรียนรู้',
              studentMetrics: [],
              reflection: 'ผลการดำเนินงานบรรลุตามเป้าหมายที่กำหนดและมีหลักฐานเชิงประจักษ์',
              improvementNotes: 'ปรับปรุงสื่อและเครื่องมือวัดประเมินผลให้สอดคล้องกับผู้เรียนรายบุคคล',
              nextSteps: 'ต่อยอดเป็นคลังความรู้ดิจิทัลและขยายผลในชุมชนการเรียนรู้ทางวิชาชีพ (PLC)',
              status: menuStatusInput,
              updatedAt: today,
            };
            selectedContentMenuId = derivedId;
            evFormMenuId = derivedId;
            dbStatusMsg = `เพิ่มเมนูใหม่ "${title}" โดยสร้าง ID "${derivedId}" จากชื่อเมนูเรียบร้อยแล้ว`;
            actions.createTopic(newTopic);
          }
        });
      }

      container.querySelectorAll<HTMLButtonElement>('[data-domain-filter]').forEach((btn) => {
        btn.addEventListener('click', () => {
          dbDomainFilter = btn.dataset.domainFilter || 'all';
          render();
        });
      });

      const searchEl = container.querySelector<HTMLInputElement>('#db-search-input');
      searchEl?.addEventListener('input', () => {
        dbSearchQuery = searchEl.value;
        const tbody = container.querySelector('#db-menus-tbody');
        if (tbody) {
          tbody.innerHTML = renderMenusTableBodyHtml();
          bindMenusTableRowEvents();
        }
      });

      bindMenusTableRowEvents();
    } else if (dbSubTab === 'content') {
      const selectEl = container.querySelector<HTMLSelectElement>('#content-menu-select');
      selectEl?.addEventListener('change', () => {
        const found = actions.getState().topics.find((t) => t.id === selectEl.value);
        syncContentFieldsFromTopic(found);
        render();
      });

      const bindField = (id: string, cb: (v: string) => void) => {
        const el = container.querySelector<HTMLInputElement | HTMLTextAreaElement>(id);
        el?.addEventListener('input', () => cb(el.value));
      };
      bindField('#mc-desc', (v) => {
        contentDesc = v;
      });
      bindField('#mc-objectives', (v) => {
        contentObjectivesText = v;
      });
      bindField('#mc-outcomes', (v) => {
        contentOutcomes = v;
      });
      bindField('#mc-reflection', (v) => {
        contentReflection = v;
      });
      bindField('#mc-improvement', (v) => {
        contentImprovement = v;
      });
      bindField('#mc-nextsteps', (v) => {
        contentNextSteps = v;
      });
      bindField('#mc-drive', (v) => {
        contentDriveUrl = v;
      });
      bindField('#mc-sheets', (v) => {
        contentSheetsUrl = v;
      });
      bindField('#mc-docs', (v) => {
        contentDocsUrl = v;
      });
      bindField('#mc-slides', (v) => {
        contentSlidesUrl = v;
      });
      bindField('#mc-canva', (v) => {
        contentCanvaUrl = v;
      });

      container.querySelector<HTMLFormElement>('#db-content-form')?.addEventListener('submit', (e) => {
        e.preventDefault();
        const state = actions.getState();
        const target = state.topics.find((t) => t.id === selectedContentMenuId) ?? state.topics[0];
        if (!target) return;
        const objectives = contentObjectivesText
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean);
        dbStatusMsg = `บันทึกเนื้อหาสำหรับ menu_id "${target.id}" (${target.menuTitle}) เรียบร้อยแล้ว`;
        dbErrorMsg = '';
        actions.saveTopic({
          ...target,
          description: contentDesc.trim() || target.description,
          objectives: objectives.length > 0 ? objectives : target.objectives,
          studentOutcomes: contentOutcomes,
          reflection: contentReflection,
          improvementNotes: contentImprovement,
          nextSteps: contentNextSteps,
          workspaceLinks: {
            driveFolderUrl: contentDriveUrl.trim(),
            sheetsUrl: contentSheetsUrl.trim(),
            docsUrl: contentDocsUrl.trim(),
            slidesUrl: contentSlidesUrl.trim(),
            canvaUrl: contentCanvaUrl.trim(),
          },
          updatedAt: new Date().toISOString().slice(0, 10),
        });
      });
    } else if (dbSubTab === 'evidence') {
      const presetSelect = container.querySelector<HTMLSelectElement>('#ev-saved-db-select');
      presetSelect?.addEventListener('change', () => {
        const savedEvId = presetSelect.value;
        dbErrorMsg = '';
        evEditingId = null;
        if (!savedEvId) {
          evSavedPresetId = '';
          evTitleInput = '';
          evLinkInput = '';
          evNoteInput = '';
        } else {
          const found = getAllEvidenceEntries().find((e) => e.row.id === savedEvId);
          if (found) {
            evSavedPresetId = found.row.id;
            evFormMenuId = found.menuId;
            evTitleInput = found.row.title;
            evTypeInput = found.row.fileType;
            evDateInput = found.row.recordedDate;
            evLinkInput = found.row.linkUrl;
            evStatusInput = found.row.status;
            evNoteInput = found.row.note;
          }
        }
        render();
      });

      container.querySelector<HTMLButtonElement>('#ev-cancel-edit-btn')?.addEventListener('click', () => {
        evEditingId = null;
        evSavedPresetId = '';
        evTitleInput = '';
        evLinkInput = '';
        evNoteInput = '';
        dbErrorMsg = '';
        render();
      });

      const evMenuSelect = container.querySelector<HTMLSelectElement>('#ev-menu-id-select');
      evMenuSelect?.addEventListener('change', () => {
        evFormMenuId = evMenuSelect.value;
        const display = container.querySelector('#ev-menu-title-display');
        if (display) {
          display.textContent =
            actions.getState().topics.find((t) => t.id === evFormMenuId)?.menuTitle ?? '—';
        }
      });

      const bindEvInput = (id: string, cb: (v: string) => void, evName: 'input' | 'change' = 'input') => {
        const el = container.querySelector<HTMLInputElement | HTMLSelectElement>(id);
        el?.addEventListener(evName, () => cb(el.value));
      };
      bindEvInput('#ev-title-input', (v) => {
        evTitleInput = v;
      });
      bindEvInput('#ev-type-select', (v) => {
        evTypeInput = v as EvidenceRow['fileType'];
      }, 'change');
      bindEvInput('#ev-date-input', (v) => {
        evDateInput = v;
      });
      bindEvInput('#ev-status-select', (v) => {
        evStatusInput = v as EvidenceStatus;
      }, 'change');
      bindEvInput('#ev-link-input', (v) => {
        evLinkInput = v;
      });
      bindEvInput('#ev-note-input', (v) => {
        evNoteInput = v;
      });

      container.querySelector<HTMLFormElement>('#db-ev-form')?.addEventListener('submit', (e) => {
        e.preventDefault();
        const state = actions.getState();
        const targetMenu = state.topics.find((t) => t.id === evFormMenuId);
        if (!targetMenu) {
          dbErrorMsg = 'กรุณาเลือกเมนู (menu_id) ที่ต้องการผูกหลักฐาน';
          render();
          return;
        }
        if (!evTitleInput.trim()) {
          dbErrorMsg = 'กรุณาระบุชื่อรายการหลักฐาน';
          render();
          return;
        }
        const today = new Date().toISOString().slice(0, 10);

        if (evEditingId) {
          const currentEditId = evEditingId;
          const ownerTopic = state.topics.find((t) =>
            t.evidenceRows.some((r) => r.id === currentEditId)
          );
          const updatedRow: EvidenceRow = {
            id: currentEditId,
            title: evTitleInput.trim(),
            fileType: evTypeInput,
            recordedDate: evDateInput || today,
            linkUrl: evLinkInput.trim(),
            status: evStatusInput,
            note: evNoteInput.trim(),
          };
          evEditingId = null;
          evSavedPresetId = '';
          evTitleInput = '';
          evLinkInput = '';
          evNoteInput = '';
          dbErrorMsg = '';
          dbStatusMsg = `บันทึกการแก้ไขหลักฐาน "${updatedRow.title}" (evidence_id: ${updatedRow.id}) เรียบร้อยแล้ว`;
          if (ownerTopic && ownerTopic.id !== targetMenu.id) {
            actions.saveTopic({
              ...ownerTopic,
              evidenceRows: ownerTopic.evidenceRows.filter((r) => r.id !== currentEditId),
              updatedAt: today,
            });
            actions.saveTopic({
              ...targetMenu,
              evidenceRows: [...targetMenu.evidenceRows, updatedRow],
              updatedAt: today,
            });
          } else {
            actions.saveTopic({
              ...targetMenu,
              evidenceRows: targetMenu.evidenceRows.map((r) =>
                r.id === currentEditId ? updatedRow : r
              ),
              updatedAt: today,
            });
          }
        } else {
          const newRow: EvidenceRow = {
            id: `ev-${Date.now()}`,
            title: evTitleInput.trim(),
            fileType: evTypeInput,
            recordedDate: evDateInput || today,
            linkUrl: evLinkInput.trim(),
            status: evStatusInput,
            note: evNoteInput.trim(),
          };
          evEditingId = null;
          evSavedPresetId = '';
          evTitleInput = '';
          evLinkInput = '';
          evNoteInput = '';
          dbErrorMsg = '';
          dbStatusMsg = `เพิ่มหลักฐาน "${newRow.title}" (evidence_id: ${newRow.id}) เข้าสู่เมนู "${targetMenu.menuTitle}" เรียบร้อยแล้ว`;
          actions.saveTopic({
            ...targetMenu,
            evidenceRows: [...targetMenu.evidenceRows, newRow],
            updatedAt: today,
          });
        }
      });

      const filterSelect = container.querySelector<HTMLSelectElement>('#ev-menu-filter');
      filterSelect?.addEventListener('change', () => {
        evMenuFilter = filterSelect.value;
        render();
      });

      container.querySelectorAll<HTMLButtonElement>('[data-ev-edit-id]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const mId = btn.dataset.evEditMenu;
          const evId = btn.dataset.evEditId;
          const owner = actions.getState().topics.find((t) => t.id === mId);
          const row = owner?.evidenceRows.find((r) => r.id === evId);
          if (owner && row) {
            dbErrorMsg = '';
            evSavedPresetId = '';
            evEditingId = row.id;
            evFormMenuId = owner.id;
            evTitleInput = row.title;
            evTypeInput = row.fileType;
            evDateInput = row.recordedDate;
            evLinkInput = row.linkUrl;
            evStatusInput = row.status;
            evNoteInput = row.note;
            render();
          }
        });
      });

      container.querySelectorAll<HTMLButtonElement>('[data-ev-del-id]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const mId = btn.dataset.evDelMenu;
          const evId = btn.dataset.evDelId;
          const owner = actions.getState().topics.find((t) => t.id === mId);
          const row = owner?.evidenceRows.find((r) => r.id === evId);
          if (!owner || !row) return;
          actions.openConfirm({
            title: 'ยืนยันการลบรายการหลักฐาน',
            description: `ต้องการลบหลักฐาน "${row.title}" ออกจาก menu_id "${owner.id}" หรือไม่?`,
            confirmLabel: 'ลบหลักฐาน',
            onConfirm: () => {
              const latestOwner = actions.getState().topics.find((t) => t.id === owner.id);
              if (latestOwner) {
                dbStatusMsg = `ลบหลักฐาน "${row.title}" จาก menu_id "${owner.id}" แล้ว`;
                dbErrorMsg = '';
                actions.saveTopic({
                  ...latestOwner,
                  evidenceRows: latestOwner.evidenceRows.filter((r) => r.id !== row.id),
                  updatedAt: new Date().toISOString().slice(0, 10),
                });
              }
            },
          });
        });
      });
    }
  };

  render();
}

function normalizeSpreadsheetIdInput(raw: string): string {
  const trimmed = raw.trim();
  const match = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/);
  return match ? match[1] : trimmed;
}

export function mountGoogleWorkspaceSyncView(
  container: HTMLElement,
  actions: AppActions
): void {
  const initial = actions.getState();
  let sheetIdInput = initial.sync.spreadsheetId;
  let sheetTitleInput = initial.sync.spreadsheetTitle ?? '';
  let folderIdInput = initial.sync.driveFolderId;
  let appsScriptUrlInput = initial.sync.appsScriptUrl;
  let scriptWritePasswordInput = getAppsScriptWritePassword();
  let wsCopiedUrl = false;
  let showChangeWebPw = false;
  let showChangeScriptPw = false;

  const render = () => {
    const latestSync = actions.getState().sync;
    const authStatus = actions.getAuthStatus();
    const scriptValidation = validateAppsScriptUrl(appsScriptUrlInput);
    const isAppsScriptReady = scriptValidation.valid;
    const appsScriptCode = generateAppsScriptCode(sheetIdInput || latestSync.spreadsheetId);

    container.innerHTML = `<div class="space-y-6">
      <div class="flex flex-col justify-between gap-4 border-b border-zinc-200 pb-4 sm:flex-row sm:items-center">
        <div>
          <div class="text-xs font-semibold text-[#742B90]">GOOGLE APPS SCRIPT · SHEETS, DRIVE &amp; DOCS SYNC</div>
          <h2 class="mt-1 text-2xl font-bold text-black">การตั้งค่า Apps Script, รหัสผ่าน และเชื่อมต่อ Google Sheets (6 ชีต)</h2>
        </div>
        <div class="inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold ${
          isAppsScriptReady
            ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
            : 'border-amber-200 bg-amber-50 text-amber-800'
        }">
          <span class="h-2 w-2 rounded-full ${isAppsScriptReady ? 'bg-emerald-600' : 'bg-amber-500'}"></span>
          <span>${isAppsScriptReady ? 'ตั้งค่า Apps Script URL แล้ว' : 'รอวาง Web App URL'}</span>
        </div>
      </div>

      ${wsNotice ? `<div role="status" class="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">${escapeHtml(wsNotice)}</div>` : ''}
      ${wsError ? `<div role="alert" class="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">${escapeHtml(wsError)}</div>` : ''}

      <section class="rounded-xl border border-zinc-200 bg-white p-5">
        <div class="text-xs font-bold text-[#742B90] mb-3">สรุปการตั้งค่าการเชื่อมต่อปัจจุบัน</div>
        <dl class="grid gap-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
          <div class="rounded-lg border border-zinc-100 bg-zinc-50 p-3">
            <dt class="text-zinc-500">Spreadsheet ปลายทาง</dt>
            <dd class="mt-1 font-semibold text-black truncate" title="${escapeHtml(sheetTitleInput || latestSync.spreadsheetTitle)}">${escapeHtml(sheetTitleInput || latestSync.spreadsheetTitle || '—')}</dd>
            <dd class="mt-0.5 font-mono text-[11px] text-[#742B90] truncate" title="${escapeHtml(sheetIdInput)}">${escapeHtml(sheetIdInput || 'ยังไม่ได้ระบุ ID')}</dd>
          </div>
          <div class="rounded-lg border border-zinc-100 bg-zinc-50 p-3">
            <dt class="text-zinc-500">Apps Script Web App</dt>
            <dd class="mt-1 font-semibold ${isAppsScriptReady ? 'text-emerald-700' : 'text-amber-700'}">${
              isAppsScriptReady ? 'พร้อมใช้งาน (ป้องกันด้วยรหัสผ่าน)' : 'ยังไม่ได้เชื่อมต่อ URL'
            }</dd>
          </div>
          <div class="rounded-lg border border-zinc-100 bg-zinc-50 p-3">
            <dt class="text-zinc-500">Google Drive Folder ID</dt>
            <dd class="mt-1 font-mono text-black truncate" title="${escapeHtml(folderIdInput)}">${escapeHtml(folderIdInput.trim() || 'Drive หลัก (Root)')}</dd>
          </div>
          <div class="rounded-lg border border-zinc-100 bg-zinc-50 p-3">
            <dt class="text-zinc-500">ซิงค์ล่าสุด</dt>
            <dd class="mt-1 font-semibold text-black">${escapeHtml(latestSync.lastSyncedAt || 'ยังไม่เคยซิงค์')}</dd>
          </div>
        </dl>
      </section>

      <section class="rounded-xl border border-[#742B90]/25 bg-white p-6 space-y-5">
        <div class="flex flex-col justify-between gap-3 border-b border-zinc-200 pb-3 sm:flex-row sm:items-center">
          <div class="flex items-center gap-2.5">
            ${iconSvg('shield-check', 'h-5 w-5 text-[#742B90]')}
            <div>
              <h3 class="text-base font-bold text-black">ระบบรหัสผ่านป้องกันการแก้ไข เพิ่ม และลบข้อมูล (Website + Google Sheets)</h3>
              <p class="text-xs text-zinc-600">แยกสิทธิ์อ่านอย่างเดียวสำหรับผู้เยี่ยมชม และต้องยืนยันรหัสผ่านทุกครั้งก่อนแก้ไข เพิ่ม หรือลบข้อมูลบน Google Sheets &amp; Drive</p>
            </div>
          </div>
          <span class="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 shrink-0">
            ${iconSvg('unlock', 'h-3.5 w-3.5')}
            <span>ปลดล็อกโหมดผู้ดูแลระบบอยู่</span>
          </span>
        </div>

        <div class="grid gap-5 lg:grid-cols-2">
          <!-- Web Admin Password Card -->
          <div class="rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 space-y-3">
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-2 text-xs font-bold text-[#742B90]">
                ${iconSvg('lock', 'h-4 w-4')}
                <span>1. รหัสผ่านปลดล็อกหน้าเว็บ (Web Admin Auth)</span>
              </div>
              <span class="rounded bg-white px-2 py-0.5 text-[11px] font-semibold text-zinc-700 border border-zinc-200">${
                authStatus.mode === 'env' ? 'Server Secrets' : 'scrypt Hash'
              }</span>
            </div>
            <p class="text-xs text-zinc-600">
              ${
                authStatus.mode === 'env'
                  ? 'รหัสผ่านถูกกำหนดไว้ในตัวแปร Secrets (KM_ADMIN_PASSCODE) บนเซิร์ฟเวอร์ สามารถแก้ไขได้ที่ Settings → Secrets'
                  : 'ป้องกันไม่ให้บุคคลทั่วไปแก้ไข เพิ่ม ลบ หรือเรียกใช้งานเมนูจัดการฐานข้อมูล 6 ชีต และ Apps Script'
              }
            </p>
            <div class="flex flex-wrap items-center gap-2">
              <button type="button" id="ws-lock-now-btn" class="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs font-semibold text-black hover:border-red-400 hover:text-red-700">
                ${iconSvg('lock', 'h-3.5 w-3.5')}
                <span>ล็อกหน้าเว็บทันที</span>
              </button>
              ${
                authStatus.canChangeInApp
                  ? `<button type="button" id="ws-toggle-change-web-pw-btn" class="inline-flex items-center gap-1.5 rounded-lg border border-[#742B90] bg-white px-3 py-1.5 text-xs font-semibold text-[#742B90] hover:bg-[#F7F1FA]">
                      ${iconSvg('key-round', 'h-3.5 w-3.5')}
                      <span>${showChangeWebPw ? 'ปิดฟอร์มเปลี่ยนรหัส' : 'เปลี่ยนรหัสผ่านหน้าเว็บ'}</span>
                    </button>`
                  : ''
              }
            </div>
            ${
              authStatus.canChangeInApp && showChangeWebPw
                ? `<form id="ws-change-web-pw-form" class="mt-2 space-y-2.5 rounded-lg border border-[#D5B9E1] bg-white p-3">
                    <div>
                      <label for="ws-web-old-pw" class="block text-[11px] font-semibold text-black">รหัสผ่านเดิม</label>
                      <input id="ws-web-old-pw" type="password" required class="mt-1 w-full rounded-lg border border-zinc-300 px-2.5 py-1.5 text-xs text-black" />
                    </div>
                    <div class="grid gap-2 sm:grid-cols-2">
                      <div>
                        <label for="ws-web-new-pw" class="block text-[11px] font-semibold text-black">รหัสผ่านใหม่ (6+ ตัว)</label>
                        <input id="ws-web-new-pw" type="password" required class="mt-1 w-full rounded-lg border border-zinc-300 px-2.5 py-1.5 text-xs text-black" />
                      </div>
                      <div>
                        <label for="ws-web-confirm-pw" class="block text-[11px] font-semibold text-black">ยืนยันรหัสใหม่</label>
                        <input id="ws-web-confirm-pw" type="password" required class="mt-1 w-full rounded-lg border border-zinc-300 px-2.5 py-1.5 text-xs text-black" />
                      </div>
                    </div>
                    <div class="flex justify-end">
                      <button type="submit" class="rounded-lg bg-[#742B90] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#581E6E]">บันทึกรหัสผ่านใหม่</button>
                    </div>
                  </form>`
                : ''
            }
          </div>

          <!-- Google Sheets Apps Script Password Card -->
          <div class="rounded-xl border border-[#D5B9E1] bg-[#FAF6FB]/80 p-4 space-y-3">
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-2 text-xs font-bold text-[#742B90]">
                ${iconSvg('key-round', 'h-4 w-4')}
                <span>2. รหัสผ่านเขียน/แก้ไข/ลบ Google Sheets (Code.gs)</span>
              </div>
              <span class="rounded bg-white px-2 py-0.5 text-[11px] font-mono font-semibold text-[#742B90] border border-[#D5B9E1]">KM_WRITE_PASSWORD</span>
            </div>
            <div>
              <label for="ws-script-password-input" class="block text-xs font-semibold text-black">รหัสผ่านสำหรับ Code.gs (ใช้ในเซสชันนี้)</label>
              <input
                id="ws-script-password-input"
                type="password"
                autocomplete="current-password"
                value="${escapeHtml(scriptWritePasswordInput)}"
                placeholder="กรอกรหัสผ่านที่ตั้งไว้ใน Google Apps Script"
                class="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs text-black"
              />
              <p class="mt-1 text-[11px] text-zinc-500">รหัสนี้ถูกเก็บเฉพาะในหน่วยความจำระหว่างใช้งาน ไม่บันทึกลง localStorage</p>
            </div>
            <div class="flex flex-wrap items-center gap-2">
              <button type="button" id="ws-verify-script-pw-btn" ${!isAppsScriptReady || wsBusy ? 'disabled' : ''} class="inline-flex items-center gap-1.5 rounded-lg bg-[#742B90] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#581E6E] disabled:opacity-50">
                ${iconSvg('shield-check', 'h-3.5 w-3.5')}
                <span>ตรวจสอบรหัสผ่านกับ Google Sheets</span>
              </button>
              <button type="button" id="ws-setup-script-pw-btn" ${!isAppsScriptReady || wsBusy ? 'disabled' : ''} class="inline-flex items-center gap-1.5 rounded-lg border border-[#742B90] bg-white px-3 py-1.5 text-xs font-semibold text-[#742B90] hover:bg-[#F7F1FA] disabled:opacity-50">
                <span>ตั้งรหัสบน Code.gs ครั้งแรก</span>
              </button>
              <button type="button" id="ws-toggle-change-script-pw-btn" class="inline-flex items-center gap-1 rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-black hover:bg-zinc-50">
                <span>${showChangeScriptPw ? 'ซ่อน' : 'เปลี่ยนรหัส Code.gs'}</span>
              </button>
            </div>
            ${
              showChangeScriptPw
                ? `<form id="ws-change-script-pw-form" class="mt-2 space-y-2 rounded-lg border border-[#D5B9E1] bg-white p-3">
                    <div class="grid gap-2 sm:grid-cols-2">
                      <div>
                        <label for="ws-script-old-pw" class="block text-[11px] font-semibold text-black">รหัสผ่านเดิมบน Sheets</label>
                        <input id="ws-script-old-pw" type="password" required class="mt-1 w-full rounded-lg border border-zinc-300 px-2.5 py-1.5 text-xs text-black" />
                      </div>
                      <div>
                        <label for="ws-script-new-pw" class="block text-[11px] font-semibold text-black">รหัสผ่านใหม่ (6+ ตัว)</label>
                        <input id="ws-script-new-pw" type="password" required class="mt-1 w-full rounded-lg border border-zinc-300 px-2.5 py-1.5 text-xs text-black" />
                      </div>
                    </div>
                    <div class="flex justify-end">
                      <button type="submit" ${!isAppsScriptReady || wsBusy ? 'disabled' : ''} class="rounded-lg bg-[#742B90] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#581E6E] disabled:opacity-50">อัปเดตรหัสบน Google Sheets</button>
                    </div>
                  </form>`
                : ''
            }
          </div>
        </div>
      </section>

      <section class="rounded-xl border border-[#742B90]/25 bg-[#F7F1FA]/50 p-6 space-y-4">
        <div class="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h3 class="text-base font-bold text-black">ตั้งค่า Google Apps Script Web App (ไม่ต้องใช้ Google Cloud OAuth)</h3>
            <p class="mt-0.5 text-xs text-zinc-600">ทำงานโดยตรงบนบัญชี @nssc.ac.th ผ่านสเปรดชีตของคุณ เพื่อซิงค์ข้อมูล 6 ชีต จัดการไฟล์ Google Drive และสร้างรายงาน Google Docs</p>
          </div>
          <button type="button" id="ws-toggle-script-btn" class="inline-flex items-center gap-1.5 rounded-lg border border-[#742B90] bg-white px-3.5 py-2 text-xs font-semibold text-[#742B90] hover:bg-[#F7F1FA] shrink-0">
            ${iconSvg('code', 'h-3.5 w-3.5')}
            <span>${wsShowScriptCode ? 'ซ่อนโค้ด Code.gs' : 'ดูโค้ด Code.gs และวิธีติดตั้ง'}</span>
          </button>
        </div>

        <div class="flex flex-col gap-2 sm:flex-row sm:items-end">
          <div class="flex-1">
            <label for="apps-script-url-input" class="block text-xs font-semibold text-black">Google Apps Script Web App URL *</label>
            <input id="apps-script-url-input" type="url" value="${escapeHtml(appsScriptUrlInput)}" placeholder="https://script.google.com/macros/s/.../exec" class="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 font-mono text-xs text-black" />
            <p id="ws-script-validation-err" class="mt-1 text-xs text-red-600 ${
              appsScriptUrlInput.trim() && !scriptValidation.valid ? '' : 'hidden'
            }">${escapeHtml(scriptValidation.error ?? '')}</p>
          </div>
          <div class="flex flex-wrap items-center gap-2 shrink-0">
            <button type="button" id="ws-copy-url-btn" ${!appsScriptUrlInput.trim() ? 'disabled' : ''} class="inline-flex items-center justify-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs font-semibold text-black hover:bg-zinc-50 disabled:opacity-50">
              ${wsCopiedUrl ? iconSvg('check', 'h-3.5 w-3.5 text-emerald-600') : iconSvg('copy', 'h-3.5 w-3.5')}
              <span>${wsCopiedUrl ? 'คัดลอก URL แล้ว' : 'คัดลอก URL'}</span>
            </button>
            <button type="button" id="ws-test-btn" ${!isAppsScriptReady || wsBusy ? 'disabled' : ''} class="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#742B90] px-4 py-2 text-xs font-semibold text-white hover:bg-[#581E6E] disabled:opacity-50">
              ${iconSvg('refresh-cw', 'h-3.5 w-3.5')}
              <span>ทดสอบการเชื่อมต่อ</span>
            </button>
          </div>
        </div>

        <div class="grid gap-4 sm:grid-cols-3 pt-2">
          <div>
            <label for="workspace-spreadsheet-title-input" class="block text-xs font-semibold text-black">ชื่อสเปรดชีตอ้างอิง</label>
            <input id="workspace-spreadsheet-title-input" type="text" value="${escapeHtml(sheetTitleInput)}" placeholder="เช่น ฐานข้อมูล KM ครู คศ.3" class="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs text-black" />
          </div>
          <div>
            <label for="workspace-spreadsheet-id-input" class="block text-xs font-semibold text-black">Google Spreadsheet ID หรือ URL</label>
            <input id="workspace-spreadsheet-id-input" type="text" value="${escapeHtml(sheetIdInput)}" placeholder="เช่น 1LyvxRuBXIDW5KiLtwMIPJ1PDrRwEZJkxVrtsv4-T8T4" class="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 font-mono text-xs text-black" />
          </div>
          <div>
            <label for="workspace-drive-folder-id-input" class="block text-xs font-semibold text-black">Google Drive Folder ID (ไม่บังคับ)</label>
            <input id="workspace-drive-folder-id-input" type="text" value="${escapeHtml(folderIdInput)}" placeholder="เว้นว่างเพื่ออัปโหลดไปยัง Drive หลัก" class="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 font-mono text-xs text-black" />
          </div>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-2 border-t border-[#742B90]/15 pt-3">
          <span class="text-[11px] text-zinc-600">บันทึกการตั้งค่าเพื่อจัดเก็บถาวรในเบราว์เซอร์และใช้สำหรับการซิงค์ Push / Pull</span>
          <div class="flex flex-wrap items-center gap-2">
            <button type="button" id="ws-reset-settings-btn" class="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs font-semibold text-zinc-700 hover:border-red-400 hover:text-red-700">
              <span>รีเซ็ตการตั้งค่า Apps Script</span>
            </button>
            <button type="button" id="ws-save-settings-btn" class="inline-flex items-center gap-1.5 rounded-lg bg-[#742B90] px-4 py-2 text-xs font-semibold text-white hover:bg-[#581E6E]">
              ${iconSvg('save', 'h-3.5 w-3.5')}
              <span>บันทึกการตั้งค่า Apps Script</span>
            </button>
          </div>
        </div>

        ${
          wsShowScriptCode
            ? `<div id="ws-code-gs-panel" class="rounded-lg border border-zinc-200 bg-white p-4 space-y-3">
                <div class="flex flex-col justify-between gap-2 sm:flex-row sm:items-start">
                  <div class="text-xs text-zinc-700 space-y-1.5">
                    <div class="font-bold text-black">วิธีติดตั้ง Code.gs และตั้งรหัสผ่านป้องกัน Google Sheets ใน 5 ขั้นตอน</div>
                    <ol class="list-decimal pl-4 space-y-1 leading-relaxed">
                      <li>เปิดสเปรดชีต Google Sheets แล้วไปที่เมนู <span class="font-semibold">ส่วนขยาย (Extensions) → Apps Script</span></li>
                      <li>ลบโค้ดเดิมทั้งหมดออก แล้ววางโค้ด <span class="font-mono font-semibold">Code.gs</span> ด้านล่างลงไป จากนั้นกด <span class="font-semibold">บันทึก (Ctrl+S)</span></li>
                      <li>
                        <span class="font-semibold text-[#742B90]">ตั้งรหัสผ่านสำหรับแก้ไข/เพิ่ม/ลบข้อมูล (เลือกทำ 1 วิธี):</span>
                        <ul class="list-disc pl-4 mt-0.5 space-y-0.5 text-[11px] text-zinc-600">
                          <li><span class="font-semibold text-black">ใน Apps Script:</span> กดไอคอนรูปเฟือง <span class="font-semibold">การตั้งค่าโปรเจกต์ (Project Settings)</span> → เลื่อนลงไปที่ <span class="font-semibold">คุณสมบัติสคริปต์ (Script Properties)</span> → กดเพิ่ม ชื่อ <span class="font-mono font-semibold text-[#742B90]">KM_WRITE_PASSWORD</span> และใส่รหัสผ่านที่ต้องการ</li>
                          <li><span class="font-semibold text-black">หรือผ่านหน้าเว็บนี้:</span> Deploy ก่อน แล้วกรอกรหัสผ่านในช่อง “รหัสผ่านสำหรับ Code.gs” ด้านบน จากนั้นกด <span class="font-semibold">ตั้งรหัสบน Code.gs ครั้งแรก</span></li>
                        </ul>
                      </li>
                      <li>กด <span class="font-semibold">ทำให้ใช้งานได้ (Deploy) → การทำให้ใช้งานได้รายการใหม่ (New deployment)</span> เลือกประเภท <span class="font-semibold">เว็บแอป (Web app)</span> แล้วตั้งค่า Execute as: <span class="font-semibold">ฉัน (Me)</span> และ Who has access: <span class="font-semibold">ทุกคน (Anyone)</span></li>
                      <li>คัดลอก <span class="font-semibold">Web App URL (/exec)</span> มาวางในช่องด้านบน กดบันทึก และทดสอบการเชื่อมต่อ + ตรวจสอบรหัสผ่าน</li>
                    </ol>
                  </div>
                  <button type="button" id="ws-copy-script-btn" class="inline-flex items-center gap-1.5 rounded-lg border border-[#742B90] bg-white px-3.5 py-2 text-xs font-semibold text-[#742B90] hover:bg-[#F7F1FA] self-start shrink-0">
                    ${wsCopiedScript ? iconSvg('check', 'h-3.5 w-3.5') : iconSvg('copy', 'h-3.5 w-3.5')}
                    <span>${wsCopiedScript ? 'คัดลอกโค้ดแล้ว' : 'คัดลอกโค้ด Code.gs'}</span>
                  </button>
                </div>
                <pre id="ws-code-gs-pre" class="max-h-80 overflow-auto rounded-lg border border-zinc-200 bg-zinc-50 p-3 font-mono text-[11px] leading-relaxed text-zinc-800">${escapeHtml(appsScriptCode)}</pre>
              </div>`
            : ''
        }
      </section>

      <section class="rounded-xl border border-zinc-200 bg-white p-6 space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-2.5">
            ${iconSvg('file-spreadsheet', 'h-5 w-5 text-[#742B90]')}
            <h3 class="text-base font-bold text-black">1. ซิงโครไนซ์ฐานข้อมูล Google Sheets (2-Way Relational Sync)</h3>
          </div>
          <span class="font-mono text-[11px] font-semibold text-[#742B90]">${RELATIONAL_SHEET_NAMES.join(' · ')}</span>
        </div>

        <div class="flex flex-wrap items-center gap-3 pt-1">
          <button type="button" id="ws-push-btn" ${!isAppsScriptReady || wsBusy ? 'disabled' : ''} class="inline-flex items-center gap-1.5 rounded-lg bg-[#742B90] px-4 py-2 text-xs font-semibold text-white hover:bg-[#581E6E] disabled:opacity-50">
            ${iconSvg('cloud-upload', 'h-4 w-4')}
            <span>ส่งข้อมูลขึ้น Sheets (Push)</span>
          </button>
          <button type="button" id="ws-pull-btn" ${!isAppsScriptReady || wsBusy ? 'disabled' : ''} class="inline-flex items-center gap-1.5 rounded-lg border border-[#742B90] bg-white px-4 py-2 text-xs font-semibold text-[#742B90] hover:bg-[#F7F1FA] disabled:opacity-50">
            ${iconSvg('refresh-cw', 'h-4 w-4')}
            <span>ดึงข้อมูลจาก Sheets (Pull)</span>
          </button>
          <button type="button" id="ws-public-pull-btn" ${!sheetIdInput.trim() || wsBusy ? 'disabled' : ''} class="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-4 py-2 text-xs font-semibold text-black hover:bg-zinc-50 disabled:opacity-50">
            ${iconSvg('download', 'h-4 w-4')}
            <span>นำเข้าจากลิงก์แชร์ Google Sheets</span>
          </button>
          ${
            sheetIdInput
              ? `<a href="https://docs.google.com/spreadsheets/d/${encodeURIComponent(sheetIdInput)}/edit" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1 text-xs font-semibold text-[#742B90] hover:underline">
                  <span>เปิดสเปรดชีต</span>
                  ${iconSvg('external-link', 'h-3.5 w-3.5')}
                </a>`
              : ''
          }
        </div>
      </section>

      <section class="rounded-xl border border-zinc-200 bg-white p-6 space-y-4">
        <div class="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div class="flex items-center gap-2.5">
            ${iconSvg('folder-open', 'h-5 w-5 text-[#742B90]')}
            <h3 class="text-base font-bold text-black">2. จัดการไฟล์รูปภาพและ PDF บน Google Drive (ผ่าน Apps Script)</h3>
          </div>
          <div class="flex flex-wrap gap-2">
            <button type="button" id="ws-load-drive-btn" ${!isAppsScriptReady || wsBusy ? 'disabled' : ''} class="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3.5 py-2 text-xs font-semibold text-black hover:bg-zinc-50 disabled:opacity-50">
              ${iconSvg('refresh-cw', 'h-3.5 w-3.5')}
              <span>ดึงรายการรูปภาพจาก Drive</span>
            </button>
            <label class="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold text-white ${
              isAppsScriptReady && !wsBusy
                ? 'cursor-pointer bg-[#742B90] hover:bg-[#581E6E]'
                : 'cursor-not-allowed bg-zinc-400'
            }">
              ${iconSvg('cloud-upload', 'h-3.5 w-3.5')}
              <span>อัปโหลดรูปภาพ / PDF</span>
              <input id="ws-drive-upload-input" type="file" accept="image/*,.pdf" ${!isAppsScriptReady || wsBusy ? 'disabled' : ''} class="sr-only" />
            </label>
          </div>
        </div>

        ${
          wsDriveFiles.length === 0
            ? `<div class="rounded-lg border border-dashed border-zinc-300 bg-zinc-50 p-6 text-center text-xs text-zinc-500">
                วาง Web App URL ของ Apps Script ด้านบน แล้วกด “ดึงรายการรูปภาพจาก Drive” หรืออัปโหลดไฟล์ใหม่
              </div>`
            : `<div class="grid gap-4 sm:grid-cols-3 lg:grid-cols-4">
                ${wsDriveFiles
                  .map(
                    (file) => `<div class="overflow-hidden rounded-lg border border-zinc-200 bg-white">
                      ${
                        file.thumbnailLink
                          ? `<img src="${escapeHtml(safeUrl(file.thumbnailLink))}" alt="${escapeHtml(file.name)}" referrerpolicy="no-referrer" class="aspect-[4/3] w-full object-cover bg-zinc-100" />`
                          : `<div class="flex aspect-[4/3] items-center justify-center bg-[#F7F1FA] text-xs font-semibold text-[#742B90]">${escapeHtml(file.mimeType)}</div>`
                      }
                      <div class="flex items-center justify-between gap-2 p-3">
                        <div class="min-w-0">
                          <div class="truncate text-xs font-semibold text-black">${escapeHtml(file.name)}</div>
                          ${
                            safeUrl(file.webViewLink)
                              ? `<a href="${escapeHtml(safeUrl(file.webViewLink))}" target="_blank" rel="noopener noreferrer" class="text-[11px] font-medium text-[#742B90] hover:underline">เปิดใน Drive</a>`
                              : ''
                          }
                        </div>
                        <button type="button" data-ws-del-drive="${escapeHtml(file.id)}" aria-label="ลบไฟล์ ${escapeHtml(file.name)} จาก Google Drive" class="rounded p-1.5 text-zinc-400 hover:bg-red-50 hover:text-red-600">
                          ${iconSvg('trash-2', 'h-4 w-4')}
                        </button>
                      </div>
                    </div>`
                  )
                  .join('')}
              </div>`
        }
      </section>
    </div>`;

    bindEvents();
  };

  const persistSyncMetaWithoutRerender = () => {
    const latest = actions.getState();
    latest.sync = {
      ...latest.sync,
      spreadsheetId: sheetIdInput.trim(),
      spreadsheetTitle: sheetTitleInput.trim(),
      driveFolderId: folderIdInput.trim(),
      appsScriptUrl: appsScriptUrlInput.trim(),
    };
    try {
      localStorage.setItem('nssc-km-k3-patchara-v1', JSON.stringify(latest));
    } catch {
      // ignore
    }
  };

  const bindEvents = () => {
    container.querySelector<HTMLButtonElement>('#ws-lock-now-btn')?.addEventListener('click', () => {
      actions.lockSession();
    });

    container.querySelector<HTMLButtonElement>('#ws-toggle-change-web-pw-btn')?.addEventListener('click', () => {
      showChangeWebPw = !showChangeWebPw;
      render();
    });

    container.querySelector<HTMLFormElement>('#ws-change-web-pw-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const oldPw = container.querySelector<HTMLInputElement>('#ws-web-old-pw')?.value ?? '';
      const newPw = container.querySelector<HTMLInputElement>('#ws-web-new-pw')?.value ?? '';
      const confirmPw = container.querySelector<HTMLInputElement>('#ws-web-confirm-pw')?.value ?? '';
      if (newPw.trim().length < 6) {
        wsError = 'รหัสผ่านใหม่ต้องมีความยาวอย่างน้อย 6 ตัวอักษร';
        wsNotice = '';
        render();
        return;
      }
      if (newPw !== confirmPw) {
        wsError = 'รหัสผ่านใหม่และยืนยันรหัสผ่านไม่ตรงกัน';
        wsNotice = '';
        render();
        return;
      }
      wsBusy = true;
      wsError = '';
      wsNotice = '';
      render();
      try {
        await changeServerAdminPassword(oldPw, newPw);
        showChangeWebPw = false;
        wsNotice = 'เปลี่ยนรหัสผ่านเข้าใช้งานเว็บไซต์เรียบร้อยแล้ว';
        actions.showToast('เปลี่ยนรหัสผ่านหน้าเว็บแล้ว');
      } catch (err) {
        wsError = err instanceof Error ? err.message : 'ไม่สามารถเปลี่ยนรหัสผ่านได้';
      } finally {
        wsBusy = false;
        render();
      }
    });

    const scriptPwEl = container.querySelector<HTMLInputElement>('#ws-script-password-input');
    scriptPwEl?.addEventListener('input', () => {
      scriptWritePasswordInput = scriptPwEl.value;
      setAppsScriptWritePassword(scriptWritePasswordInput);
    });

    container.querySelector<HTMLButtonElement>('#ws-verify-script-pw-btn')?.addEventListener('click', async () => {
      if (!scriptWritePasswordInput.trim()) {
        wsError = 'กรุณากรอกรหัสผ่าน Code.gs ก่อนกดตรวจสอบ';
        wsNotice = '';
        render();
        return;
      }
      wsBusy = true;
      wsError = '';
      wsNotice = '';
      render();
      try {
        await verifyAppsScriptWritePassword(appsScriptUrlInput, scriptWritePasswordInput);
        setAppsScriptWritePassword(scriptWritePasswordInput);
        wsNotice = 'ยืนยันรหัสผ่านบน Google Apps Script สำเร็จ พร้อมสำหรับการแก้ไข เพิ่ม และลบข้อมูลบน Google Sheets';
      } catch (err) {
        wsError = err instanceof Error ? err.message : 'รหัสผ่านบน Google Apps Script ไม่ถูกต้อง';
      } finally {
        wsBusy = false;
        render();
      }
    });

    container.querySelector<HTMLButtonElement>('#ws-setup-script-pw-btn')?.addEventListener('click', async () => {
      if (scriptWritePasswordInput.trim().length < 6) {
        wsError = 'กรุณากรอกรหัสผ่านอย่างน้อย 6 ตัวอักษรในช่องด้านบนก่อนกดตั้งรหัสบน Code.gs';
        wsNotice = '';
        render();
        return;
      }
      wsBusy = true;
      wsError = '';
      wsNotice = '';
      render();
      try {
        await setupAppsScriptWritePassword(appsScriptUrlInput, scriptWritePasswordInput);
        setAppsScriptWritePassword(scriptWritePasswordInput);
        wsNotice = 'ตั้งรหัสผ่านป้องกัน Google Sheets บน Code.gs ครั้งแรก (SHA-256) เรียบร้อยแล้ว';
      } catch (err) {
        wsError = err instanceof Error ? err.message : 'ไม่สามารถตั้งรหัสผ่านบน Code.gs ได้';
      } finally {
        wsBusy = false;
        render();
      }
    });

    container.querySelector<HTMLButtonElement>('#ws-toggle-change-script-pw-btn')?.addEventListener('click', () => {
      showChangeScriptPw = !showChangeScriptPw;
      render();
    });

    container.querySelector<HTMLFormElement>('#ws-change-script-pw-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const oldPw = container.querySelector<HTMLInputElement>('#ws-script-old-pw')?.value ?? '';
      const newPw = container.querySelector<HTMLInputElement>('#ws-script-new-pw')?.value ?? '';
      if (newPw.trim().length < 6) {
        wsError = 'รหัสผ่านใหม่บน Google Sheets ต้องมีความยาวอย่างน้อย 6 ตัวอักษร';
        wsNotice = '';
        render();
        return;
      }
      wsBusy = true;
      wsError = '';
      wsNotice = '';
      render();
      try {
        await changeAppsScriptWritePassword(appsScriptUrlInput, oldPw, newPw);
        scriptWritePasswordInput = newPw;
        setAppsScriptWritePassword(newPw);
        showChangeScriptPw = false;
        wsNotice = 'เปลี่ยนรหัสผ่านบน Google Apps Script (Code.gs) เรียบร้อยแล้ว';
      } catch (err) {
        wsError = err instanceof Error ? err.message : 'ไม่สามารถเปลี่ยนรหัสผ่านบน Code.gs ได้';
      } finally {
        wsBusy = false;
        render();
      }
    });

    container.querySelector<HTMLButtonElement>('#ws-toggle-script-btn')?.addEventListener('click', () => {
      wsShowScriptCode = !wsShowScriptCode;
      render();
    });

    container.querySelector<HTMLButtonElement>('#ws-copy-script-btn')?.addEventListener('click', async () => {
      const code = generateAppsScriptCode(sheetIdInput || actions.getState().sync.spreadsheetId);
      await navigator.clipboard.writeText(code);
      wsCopiedScript = true;
      actions.showToast('คัดลอกโค้ด Code.gs เรียบร้อยแล้ว');
      render();
      setTimeout(() => {
        wsCopiedScript = false;
        if (document.body.contains(container)) render();
      }, 2500);
    });

    container.querySelector<HTMLButtonElement>('#ws-copy-url-btn')?.addEventListener('click', async () => {
      if (!appsScriptUrlInput.trim()) return;
      await navigator.clipboard.writeText(appsScriptUrlInput.trim());
      wsCopiedUrl = true;
      actions.showToast('คัดลอก Apps Script Web App URL แล้ว');
      render();
      setTimeout(() => {
        wsCopiedUrl = false;
        if (document.body.contains(container)) render();
      }, 2500);
    });

    const urlEl = container.querySelector<HTMLInputElement>('#apps-script-url-input');
    const copyUrlBtn = container.querySelector<HTMLButtonElement>('#ws-copy-url-btn');
    const errEl = container.querySelector<HTMLElement>('#ws-script-validation-err');
    const testBtn = container.querySelector<HTMLButtonElement>('#ws-test-btn');
    const verifyPwBtn = container.querySelector<HTMLButtonElement>('#ws-verify-script-pw-btn');
    const setupPwBtn = container.querySelector<HTMLButtonElement>('#ws-setup-script-pw-btn');
    const pushBtn = container.querySelector<HTMLButtonElement>('#ws-push-btn');
    const pullBtn = container.querySelector<HTMLButtonElement>('#ws-pull-btn');

    urlEl?.addEventListener('input', () => {
      appsScriptUrlInput = urlEl.value;
      persistSyncMetaWithoutRerender();
      const v = validateAppsScriptUrl(appsScriptUrlInput);
      if (errEl) {
        if (appsScriptUrlInput.trim() && !v.valid) {
          errEl.textContent = v.error ?? '';
          errEl.classList.remove('hidden');
        } else {
          errEl.classList.add('hidden');
        }
      }
      if (copyUrlBtn) copyUrlBtn.disabled = !appsScriptUrlInput.trim();
      if (testBtn) testBtn.disabled = !v.valid || wsBusy;
      if (verifyPwBtn) verifyPwBtn.disabled = !v.valid || wsBusy;
      if (setupPwBtn) setupPwBtn.disabled = !v.valid || wsBusy;
      if (pushBtn) pushBtn.disabled = !v.valid || wsBusy;
      if (pullBtn) pullBtn.disabled = !v.valid || wsBusy;
    });

    const titleEl = container.querySelector<HTMLInputElement>('#workspace-spreadsheet-title-input');
    titleEl?.addEventListener('input', () => {
      sheetTitleInput = titleEl.value;
      persistSyncMetaWithoutRerender();
    });

    const sheetEl = container.querySelector<HTMLInputElement>('#workspace-spreadsheet-id-input');
    const publicPullBtn = container.querySelector<HTMLButtonElement>('#ws-public-pull-btn');
    sheetEl?.addEventListener('input', () => {
      const normalized = normalizeSpreadsheetIdInput(sheetEl.value);
      sheetIdInput = normalized;
      if (sheetEl.value !== normalized) sheetEl.value = normalized;
      persistSyncMetaWithoutRerender();
      if (publicPullBtn) publicPullBtn.disabled = !sheetIdInput.trim() || wsBusy;
    });

    const folderEl = container.querySelector<HTMLInputElement>('#workspace-drive-folder-id-input');
    folderEl?.addEventListener('input', () => {
      folderIdInput = folderEl.value;
      persistSyncMetaWithoutRerender();
    });

    container.querySelector<HTMLButtonElement>('#ws-save-settings-btn')?.addEventListener('click', () => {
      const cleanedUrl = appsScriptUrlInput.trim();
      if (cleanedUrl) {
        const v = validateAppsScriptUrl(cleanedUrl);
        if (!v.valid) {
          wsError = v.error ?? 'รูปแบบ Apps Script Web App URL ไม่ถูกต้อง';
          wsNotice = '';
          render();
          return;
        }
      }
      const normalizedId = normalizeSpreadsheetIdInput(sheetIdInput);
      if (!normalizedId) {
        wsError = 'กรุณาระบุ Google Spreadsheet ID';
        wsNotice = '';
        render();
        return;
      }
      sheetIdInput = normalizedId;
      wsError = '';
      wsNotice = 'บันทึกการตั้งค่า Google Apps Script และ Spreadsheet เรียบร้อยแล้ว';
      actions.showToast('บันทึกการตั้งค่า Apps Script เรียบร้อยแล้ว');
      actions.updateSyncMeta(
        normalizedId,
        folderIdInput.trim(),
        cleanedUrl,
        undefined,
        sheetTitleInput.trim() || INITIAL_KM_STATE.sync.spreadsheetTitle
      );
    });

    container.querySelector<HTMLButtonElement>('#ws-reset-settings-btn')?.addEventListener('click', () => {
      actions.openConfirm({
        title: 'ยืนยันการรีเซ็ตการตั้งค่า Apps Script',
        description:
          'ต้องการล้าง Apps Script Web App URL และคืนค่า Google Spreadsheet ID เริ่มต้นของโรงเรียนนครสวรรค์หรือไม่?',
        confirmLabel: 'รีเซ็ตการตั้งค่า',
        onConfirm: () => {
          sheetIdInput = INITIAL_KM_STATE.sync.spreadsheetId;
          sheetTitleInput = INITIAL_KM_STATE.sync.spreadsheetTitle;
          folderIdInput = INITIAL_KM_STATE.sync.driveFolderId;
          appsScriptUrlInput = '';
          wsError = '';
          wsNotice = 'รีเซ็ตการตั้งค่า Apps Script เป็นค่าเริ่มต้นเรียบร้อยแล้ว';
          actions.updateSyncMeta(
            INITIAL_KM_STATE.sync.spreadsheetId,
            INITIAL_KM_STATE.sync.driveFolderId,
            '',
            '',
            INITIAL_KM_STATE.sync.spreadsheetTitle
          );
        },
      });
    });

    testBtn?.addEventListener('click', async () => {
      wsBusy = true;
      wsError = '';
      wsNotice = '';
      render();
      try {
        const res = await testAppsScriptConnection(
          appsScriptUrlInput,
          sheetIdInput.trim() || undefined
        );
        const now = new Date().toLocaleString('th-TH');
        sheetIdInput = res.spreadsheetId;
        sheetTitleInput = res.spreadsheetTitle || sheetTitleInput;
        const pwInfo =
          res.passwordConfigured === true
            ? ' · ตั้งค่ารหัสผ่าน Code.gs แล้ว'
            : res.passwordConfigured === false
              ? ' · ยังไม่ได้ตั้งรหัสผ่าน KM_WRITE_PASSWORD'
              : '';
        wsNotice = `เชื่อมต่อ Apps Script สำเร็จ! สเปรดชีต "${res.spreadsheetTitle}" (ชีตที่มีอยู่: ${res.sheetNames.join(', ')}${pwInfo})`;
        wsBusy = false;
        actions.updateSyncMeta(
          res.spreadsheetId,
          folderIdInput.trim(),
          appsScriptUrlInput.trim(),
          now,
          res.spreadsheetTitle || undefined
        );
      } catch (err) {
        wsBusy = false;
        wsError = err instanceof Error ? err.message : 'ไม่สามารถเชื่อมต่อ Google Apps Script ได้';
        render();
      }
    });

    pushBtn?.addEventListener('click', () => {
      const latest = actions.getState();
      actions.openConfirm({
        title: 'ยืนยันการเขียนทับข้อมูลไปยัง Google Sheets',
        description: `ระบบจะซิงค์ข้อมูลทั้ง 6 ชีต (${latest.categories.length} หมวดหมู่ · ${latest.topics.length} เมนู) ไปยังสเปรดชีต ID: ${sheetIdInput} ต้องการดำเนินการต่อหรือไม่?`,
        confirmLabel: 'ยืนยันส่งข้อมูล (Push)',
        danger: false,
        onConfirm: () => {
          if (!sheetIdInput.trim()) {
            wsError = 'กรุณาระบุ Google Spreadsheet ID';
            render();
            return;
          }
          actions.requestAppsScriptPassword(async (scriptPassword) => {
            scriptWritePasswordInput = scriptPassword;
            wsBusy = true;
            wsError = '';
            wsNotice = '';
            render();
            try {
              const res = await pushToGoogleSheets(
                appsScriptUrlInput,
                sheetIdInput.trim(),
                actions.getState(),
                scriptPassword
              );
              const now = new Date().toLocaleString('th-TH');
              wsNotice = `ซิงค์ข้อมูลรวม ${res.updatedRows} แถวไปยังชีต (${res.sheetTitle}) ผ่าน Apps Script เรียบร้อยแล้ว`;
              wsBusy = false;
              actions.updateSyncMeta(
                sheetIdInput.trim(),
                folderIdInput.trim(),
                appsScriptUrlInput.trim(),
                now
              );
            } catch (err) {
              wsBusy = false;
              wsError = err instanceof Error ? err.message : 'ส่งข้อมูลไป Google Sheets ไม่สำเร็จ';
              render();
            }
          });
        },
      });
    });

    pullBtn?.addEventListener('click', () => {
      actions.openConfirm({
        title: 'ยืนยันการดึงข้อมูลจาก Google Sheets',
        description:
          'หมวดหมู่ เมนู เนื้อหา หลักฐาน ตารางสอน และภาระงานในหน้าเว็บปัจจุบันจะถูกอัปเดตให้ตรงกับ Google Sheets ที่ระบุ ต้องการดำเนินการต่อหรือไม่?',
        confirmLabel: 'ยืนยันดึงข้อมูล (Pull)',
        danger: false,
        onConfirm: async () => {
          if (!sheetIdInput.trim()) {
            wsError = 'กรุณาระบุ Google Spreadsheet ID ที่ต้องการดึงข้อมูล';
            render();
            return;
          }
          wsBusy = true;
          wsError = '';
          wsNotice = '';
          render();
          try {
            const res = await pullFromGoogleSheets(
              appsScriptUrlInput,
              sheetIdInput.trim(),
              actions.getState()
            );
            const now = new Date().toLocaleString('th-TH');
            wsNotice = `ดึงฐานข้อมูลจากชีต (${res.sheetTitle}) ผ่าน Apps Script สำเร็จ: ${res.categories.length} หมวดหมู่ · ${res.topics.length} เมนู`;
            wsBusy = false;
            actions.pullDatabase(
              {
                categories: res.categories,
                topics: res.topics,
                schedule: res.schedule,
                workload: res.workload,
                profile: res.profile,
              },
              now
            );
          } catch (err) {
            wsBusy = false;
            wsError = err instanceof Error ? err.message : 'ดึงข้อมูลจาก Google Sheets ไม่สำเร็จ';
            render();
          }
        },
      });
    });

    publicPullBtn?.addEventListener('click', () => {
      const id = sheetIdInput.trim();
      actions.openConfirm({
        title: 'ยืนยันการนำเข้าข้อมูลจากลิงก์ Google Sheets',
        description: `ระบบจะดึงข้อมูลจาก Google Spreadsheet ID: ${id} (ต้องเปิดแชร์ให้ผู้ที่มีลิงก์ดูได้) มาอัปเดตในหน้าเว็บปัจจุบัน ต้องการดำเนินการต่อหรือไม่?`,
        confirmLabel: 'ยืนยันนำเข้าข้อมูล',
        danger: false,
        onConfirm: async () => {
          if (!id) {
            wsError = 'กรุณาระบุ Google Spreadsheet ID ที่ต้องการดึงข้อมูล';
            render();
            return;
          }
          wsBusy = true;
          wsError = '';
          wsNotice = '';
          render();
          try {
            try {
              const response = await fetch(`/api/google-sheet-export/${encodeURIComponent(id)}`);
              if (!response.ok) {
                throw new Error(`HTTP ${response.status}`);
              }
              const buffer = await response.arrayBuffer();
              const parsed = parseKmWorkbookBuffer(buffer, actions.getState());
              const now = new Date().toLocaleString('th-TH');
              wsNotice = `ดึงฐานข้อมูลจาก Google Sheets (${id}) สำเร็จ: ${parsed.categories.length} หมวดหมู่ · ${parsed.topics.length} เมนู`;
              wsBusy = false;
              actions.updateSyncMeta(id, folderIdInput.trim(), appsScriptUrlInput.trim(), now);
              actions.pullDatabase(
                {
                  categories: parsed.categories,
                  topics: parsed.topics,
                  schedule: parsed.schedule,
                  workload: parsed.workload,
                  profile: parsed.profile,
                },
                now
              );
            } catch {
              const gvizRes = await pullFromPublicGoogleSheetGviz(id, actions.getState());
              const now = new Date().toLocaleString('th-TH');
              wsNotice = `ดึงฐานข้อมูลจาก Google Sheets GViz (${gvizRes.sheetTitle}) สำเร็จ: ${gvizRes.categories.length} หมวดหมู่ · ${gvizRes.topics.length} เมนู`;
              wsBusy = false;
              actions.updateSyncMeta(id, folderIdInput.trim(), appsScriptUrlInput.trim(), now);
              actions.pullDatabase(
                {
                  categories: gvizRes.categories,
                  topics: gvizRes.topics,
                  schedule: gvizRes.schedule,
                  workload: gvizRes.workload,
                  profile: gvizRes.profile,
                },
                now
              );
            }
          } catch (err) {
            wsBusy = false;
            wsError = err instanceof Error ? err.message : 'ดึงข้อมูลจาก Google Sheets ไม่สำเร็จ';
            render();
          }
        },
      });
    });

    container.querySelector<HTMLButtonElement>('#ws-load-drive-btn')?.addEventListener('click', async () => {
      wsBusy = true;
      wsError = '';
      render();
      try {
        const files = await listDriveKmFiles(
          appsScriptUrlInput,
          folderIdInput.trim() || undefined
        );
        wsDriveFiles = files;
        wsNotice = `โหลดรายการไฟล์ภาพและ PDF จาก Google Drive แล้ว (${files.length} ไฟล์)`;
      } catch (err) {
        wsError = err instanceof Error ? err.message : 'ไม่สามารถดึงรายการไฟล์จาก Google Drive ได้';
      } finally {
        wsBusy = false;
        render();
      }
    });

    const uploadInput = container.querySelector<HTMLInputElement>('#ws-drive-upload-input');
    uploadInput?.addEventListener('change', () => {
      const file = uploadInput.files?.[0];
      if (!file) return;
      actions.requestAppsScriptPassword(async (scriptPassword) => {
        scriptWritePasswordInput = scriptPassword;
        wsBusy = true;
        wsError = '';
        render();
        try {
          const uploaded = await uploadFileToDrive(
            appsScriptUrlInput,
            file,
            folderIdInput.trim() || undefined,
            scriptPassword
          );
          wsDriveFiles = [uploaded, ...wsDriveFiles];
          wsNotice = `อัปโหลดไฟล์ "${uploaded.name}" ขึ้น Google Drive ผ่าน Apps Script สำเร็จ`;
        } catch (err) {
          wsError = err instanceof Error ? err.message : 'อัปโหลดไปยัง Google Drive ไม่สำเร็จ';
        } finally {
          wsBusy = false;
          uploadInput.value = '';
          render();
        }
      });
    });

    container.querySelectorAll<HTMLButtonElement>('[data-ws-del-drive]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = wsDriveFiles.find((f) => f.id === btn.dataset.wsDelDrive);
        if (!target) return;
        actions.openConfirm({
          title: 'ยืนยันการลบไฟล์บน Google Drive',
          description: `ต้องการลบไฟล์ "${target.name}" ออกจาก Google Drive อย่างถาวรหรือไม่?`,
          confirmLabel: 'ลบไฟล์บน Drive',
          onConfirm: () => {
            actions.requestAppsScriptPassword(async (scriptPassword) => {
              scriptWritePasswordInput = scriptPassword;
              wsBusy = true;
              wsError = '';
              render();
              try {
                await deleteDriveFile(appsScriptUrlInput, target.id, scriptPassword);
                wsDriveFiles = wsDriveFiles.filter((f) => f.id !== target.id);
                wsNotice = `ลบไฟล์ "${target.name}" ออกจาก Google Drive เรียบร้อยแล้ว`;
              } catch (err) {
                wsError = err instanceof Error ? err.message : 'ลบไฟล์ใน Google Drive ไม่สำเร็จ';
              } finally {
                wsBusy = false;
                render();
              }
            });
          },
        });
      });
    });
  };

  render();
}
