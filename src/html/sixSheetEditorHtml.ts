import {
  EvidenceRow,
  EvidenceStatus,
  KmCategory,
  KmTopic,
  ScheduleSlot,
  WorkloadItem,
} from '../types/km';
import {
  generateCategoryIdFromTitle,
  generateMenuIdFromTitle,
  isSystemNavCategory,
  RELATIONAL_SHEET_NAMES,
  RelationalSheetName,
  toRelationalDatabaseTables,
} from '../utils/kmLogic';
import { AppActions, escapeHtml } from './dom';
import { iconSvg } from './icons';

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

const SCHEDULE_DAYS: ScheduleSlot['day'][] = [
  'จันทร์',
  'อังคาร',
  'พุธ',
  'พฤหัสบดี',
  'ศุกร์',
];

type SheetEditorState =
  | { sheet: 'Categories'; editingId: string | null }
  | { sheet: 'Menus'; editingId: string | null }
  | { sheet: 'Menu_Content'; editingId: string }
  | { sheet: 'Evidence_Items'; editingId: string | null; menuId: string }
  | { sheet: 'Schedule'; editingId: string | null }
  | { sheet: 'Profile_Workload'; recordType: 'profile' | 'workload'; editingId: string | null };

export interface SixSheetEditorOptions {
  activeSheet: RelationalSheetName;
  onChangeSheet: (sheet: RelationalSheetName) => void;
  onNotify: (message: string, isError?: boolean) => void;
}

export function mountSixSheetEditorPanel(
  container: HTMLElement,
  actions: AppActions,
  options: SixSheetEditorOptions
): void {
  let activeSheet: RelationalSheetName = options.activeSheet;
  let editor: SheetEditorState | null = null;

  // Categories fields
  let catId = '';
  let catTitle = '';
  let catIndicators = 'ตัวชี้วัด';
  let catSortOrder = 1;

  // Menus fields
  let menuId = '';
  let menuCategoryId = actions.getState().categories[0]?.id ?? '';
  let menuTitle = '';
  let menuIndicatorCode = 'ตัวชี้วัดที่ 1';
  let menuAcademicYear = '2568';
  let menuFiscalYear = '2569';
  let menuStatus: EvidenceStatus = 'กำลังดำเนินการ';

  // Menu_Content fields
  let contentDesc = '';
  let contentObjectives = '';
  let contentOutcomes = '';
  let contentReflection = '';
  let contentImprovement = '';
  let contentNextSteps = '';
  let contentDriveUrl = '';
  let contentSheetsUrl = '';
  let contentDocsUrl = '';
  let contentSlidesUrl = '';
  let contentCanvaUrl = '';

  // Evidence_Items fields
  let evMenuId = actions.getState().topics[0]?.id ?? '';
  let evTitle = '';
  let evType: EvidenceRow['fileType'] = 'PDF';
  let evDate = new Date().toISOString().slice(0, 10);
  let evLinkUrl = '';
  let evStatus: EvidenceStatus = 'ครบถ้วน';
  let evNote = '';

  // Schedule fields
  let schDay: ScheduleSlot['day'] = 'จันทร์';
  let schPeriod = 1;
  let schTimeRange = '08:30-09:20';
  let schCode = '';
  let schName = '';
  let schClassroom = '';
  let schRoom = '';
  let schIsActivity = false;

  // Profile / Workload fields
  let pwProfileKey = '';
  let pwProfileValue = '';
  let pwCategory = 'งานสอนตามตาราง';
  let pwTitle = '';
  let pwHours = 1;
  let pwDetail = '';

  const openEditRow = (sheet: RelationalSheetName, rowIndex: number) => {
    const state = actions.getState();
    const relationalTables = toRelationalDatabaseTables(state);
    const row = relationalTables[sheet][rowIndex + 1];
    if (!row) return;

    if (sheet === 'Categories') {
      const found = state.categories.find((c) => c.id === row[0]);
      if (!found) return;
      catId = found.id;
      catTitle = found.title;
      catIndicators = found.indicatorsLabel;
      catSortOrder = found.sortOrder;
      editor = { sheet: 'Categories', editingId: found.id };
    } else if (sheet === 'Menus') {
      const found = state.topics.find((t) => t.id === row[0]);
      if (!found) return;
      menuId = found.id;
      menuCategoryId = found.domainId;
      menuTitle = found.menuTitle;
      menuIndicatorCode = found.indicatorCode;
      menuAcademicYear = found.academicYear;
      menuFiscalYear = found.fiscalYear;
      menuStatus = found.status;
      editor = { sheet: 'Menus', editingId: found.id };
    } else if (sheet === 'Menu_Content') {
      const found = state.topics.find((t) => t.id === row[0]);
      if (!found) return;
      contentDesc = found.description;
      contentObjectives = found.objectives.join('\n');
      contentOutcomes = found.studentOutcomes;
      contentReflection = found.reflection;
      contentImprovement = found.improvementNotes ?? '';
      contentNextSteps = found.nextSteps;
      contentDriveUrl = found.workspaceLinks.driveFolderUrl;
      contentSheetsUrl = found.workspaceLinks.sheetsUrl;
      contentDocsUrl = found.workspaceLinks.docsUrl;
      contentSlidesUrl = found.workspaceLinks.slidesUrl;
      contentCanvaUrl = found.workspaceLinks.canvaUrl ?? '';
      editor = { sheet: 'Menu_Content', editingId: found.id };
    } else if (sheet === 'Evidence_Items') {
      const targetEvId = row[0];
      const ownerMenuId = row[1];
      const ownerTopic = state.topics.find((t) => t.id === ownerMenuId);
      const foundEv = ownerTopic?.evidenceRows.find((ev) => ev.id === targetEvId);
      if (!ownerTopic || !foundEv) return;
      evMenuId = ownerTopic.id;
      evTitle = foundEv.title;
      evType = foundEv.fileType;
      evDate = foundEv.recordedDate;
      evLinkUrl = foundEv.linkUrl;
      evStatus = foundEv.status;
      evNote = foundEv.note;
      editor = {
        sheet: 'Evidence_Items',
        editingId: foundEv.id,
        menuId: ownerTopic.id,
      };
    } else if (sheet === 'Schedule') {
      const foundSlot = state.schedule.find((s) => s.id === row[0]);
      if (!foundSlot) return;
      schDay = foundSlot.day;
      schPeriod = foundSlot.period;
      schTimeRange = foundSlot.timeRange;
      schCode = foundSlot.subjectCode;
      schName = foundSlot.subjectName;
      schClassroom = foundSlot.classroom;
      schRoom = foundSlot.room;
      schIsActivity = Boolean(foundSlot.isActivity);
      editor = { sheet: 'Schedule', editingId: foundSlot.id };
    } else if (sheet === 'Profile_Workload') {
      const recordType = row[0];
      const recordId = row[1];
      if (recordType === 'profile') {
        pwProfileKey = row[2];
        pwProfileValue = row[3];
        editor = { sheet: 'Profile_Workload', recordType: 'profile', editingId: recordId };
      } else {
        const foundW = state.workload.find((w) => w.id === recordId);
        if (!foundW) return;
        pwCategory = foundW.category;
        pwTitle = foundW.taskTitle;
        pwHours = foundW.hoursPerWeek;
        pwDetail = foundW.detail;
        editor = { sheet: 'Profile_Workload', recordType: 'workload', editingId: foundW.id };
      }
    }
    render();
  };

  const openAddForSheet = (sheet: RelationalSheetName) => {
    const state = actions.getState();
    if (sheet === 'Categories') {
      catId = '';
      catTitle = '';
      catIndicators = 'ตัวชี้วัด';
      catSortOrder = state.categories.length + 1;
      editor = { sheet: 'Categories', editingId: null };
      render();
    } else if (sheet === 'Menus') {
      menuId = '';
      menuCategoryId =
        state.categories.find((c) => !isSystemNavCategory(c.id))?.id ??
        state.categories[0]?.id ??
        'km03';
      menuTitle = '';
      menuIndicatorCode = 'ตัวชี้วัดที่ 1';
      menuAcademicYear = '2568';
      menuFiscalYear = '2569';
      menuStatus = 'กำลังดำเนินการ';
      editor = { sheet: 'Menus', editingId: null };
      render();
    } else if (sheet === 'Menu_Content') {
      const firstTopic = state.topics[0];
      if (!firstTopic) {
        options.onNotify('กรุณาเพิ่มเมนูในชีต Menus ก่อนแก้ไขเนื้อหา', true);
        return;
      }
      openEditRow('Menu_Content', 0);
    } else if (sheet === 'Evidence_Items') {
      evMenuId = state.topics[0]?.id ?? '';
      evTitle = '';
      evType = 'PDF';
      evDate = new Date().toISOString().slice(0, 10);
      evLinkUrl = '';
      evStatus = 'ครบถ้วน';
      evNote = '';
      editor = { sheet: 'Evidence_Items', editingId: null, menuId: state.topics[0]?.id ?? '' };
      render();
    } else if (sheet === 'Schedule') {
      schDay = 'จันทร์';
      schPeriod = 1;
      schTimeRange = '08:30-09:20';
      schCode = '';
      schName = '';
      schClassroom = '';
      schRoom = '';
      schIsActivity = false;
      editor = { sheet: 'Schedule', editingId: null };
      render();
    } else if (sheet === 'Profile_Workload') {
      pwCategory = 'งานสอนตามตาราง';
      pwTitle = '';
      pwHours = 2;
      pwDetail = '';
      editor = { sheet: 'Profile_Workload', recordType: 'workload', editingId: null };
      render();
    }
  };

  const requestDeleteRow = (sheet: RelationalSheetName, rowIndex: number) => {
    const state = actions.getState();
    const relationalTables = toRelationalDatabaseTables(state);
    const row = relationalTables[sheet][rowIndex + 1];
    if (!row) return;
    const today = new Date().toISOString().slice(0, 10);

    if (sheet === 'Categories') {
      if (state.categories.length <= 1) {
        options.onNotify('ต้องมีหมวดหมู่อย่างน้อย 1 หมวดหมู่ในระบบ', true);
        return;
      }
      const cat = state.categories.find((c) => c.id === row[0]);
      if (!cat) return;
      actions.openConfirm({
        title: 'ยืนยันการลบข้อมูลจากชีต Categories',
        description: `ต้องการลบหมวดหมู่ "${cat.title}" ออกจากฐานข้อมูล 6 ชีตหรือไม่? (เมนูภายในจะถูกย้ายไปยังหมวดหมู่อื่น)`,
        confirmLabel: 'ยืนยันลบข้อมูล',
        onConfirm: () => {
          const latest = actions.getState();
          const remaining = latest.categories.filter((c) => c.id !== cat.id);
          const fallback = remaining[0];
          const reassigned = latest.topics.map((t) =>
            t.domainId === cat.id
              ? {
                  ...t,
                  domainId: fallback.id,
                  domainTitle: fallback.title,
                  indicatorCountLabel: fallback.indicatorsLabel,
                  updatedAt: today,
                }
              : t
          );
          actions.saveCategories(remaining, reassigned);
          options.onNotify(`ลบหมวดหมู่ "${cat.title}" จากชีต Categories แล้ว`);
        },
      });
    } else if (sheet === 'Menus') {
      if (state.topics.length <= 1) {
        options.onNotify('ต้องมีเมนูอย่างน้อย 1 เมนูในระบบ', true);
        return;
      }
      const topic = state.topics.find((t) => t.id === row[0]);
      if (!topic) return;
      actions.openConfirm({
        title: 'ยืนยันการลบข้อมูลจากชีต Menus',
        description: `ต้องการลบเมนู "${topic.menuTitle}" ออกจากฐานข้อมูล 6 ชีตหรือไม่?`,
        confirmLabel: 'ยืนยันลบข้อมูล',
        onConfirm: () => {
          actions.deleteTopic(topic.id);
          options.onNotify(`ลบเมนู "${topic.menuTitle}" จากชีต Menus แล้ว`);
        },
      });
    } else if (sheet === 'Menu_Content') {
      options.onNotify('แถวใน Menu_Content ผูกกับ Menus 1:1 หากต้องการลบให้ลบเมนูในชีต Menus', true);
    } else if (sheet === 'Evidence_Items') {
      const ownerTopic = state.topics.find((t) => t.id === row[1]);
      const ev = ownerTopic?.evidenceRows.find((r) => r.id === row[0]);
      if (!ownerTopic || !ev) return;
      actions.openConfirm({
        title: 'ยืนยันการลบข้อมูลจากชีต Evidence_Items',
        description: `ต้องการลบหลักฐาน "${ev.title}" จากชีต Evidence_Items หรือไม่?`,
        confirmLabel: 'ยืนยันลบข้อมูล',
        onConfirm: () => {
          const latestOwner = actions.getState().topics.find((t) => t.id === ownerTopic.id);
          if (latestOwner) {
            actions.saveTopic({
              ...latestOwner,
              evidenceRows: latestOwner.evidenceRows.filter((r) => r.id !== ev.id),
              updatedAt: today,
            });
            options.onNotify(`ลบหลักฐาน "${ev.title}" จากชีต Evidence_Items แล้ว`);
          }
        },
      });
    } else if (sheet === 'Schedule') {
      const slot = state.schedule.find((s) => s.id === row[0]);
      if (!slot) return;
      actions.openConfirm({
        title: 'ยืนยันการลบข้อมูลจากชีต Schedule',
        description: `ต้องการลบคาบสอน "${slot.subjectName}" จากชีต Schedule หรือไม่?`,
        confirmLabel: 'ยืนยันลบข้อมูล',
        onConfirm: () => {
          actions.updateSchedule(actions.getState().schedule.filter((s) => s.id !== slot.id));
          options.onNotify(`ลบคาบสอน "${slot.subjectName}" จากชีต Schedule แล้ว`);
        },
      });
    } else if (sheet === 'Profile_Workload') {
      if (row[0] === 'profile') {
        options.onNotify('ข้อมูลโปรไฟล์หลักไม่สามารถลบได้ สามารถกดแก้ไขค่าได้โดยตรง', true);
        return;
      }
      const item = state.workload.find((w) => w.id === row[1]);
      if (!item) return;
      actions.openConfirm({
        title: 'ยืนยันการลบข้อมูลจากชีต Profile_Workload',
        description: `ต้องการลบภาระงาน "${item.taskTitle}" จากชีต Profile_Workload หรือไม่?`,
        confirmLabel: 'ยืนยันลบข้อมูล',
        onConfirm: () => {
          actions.updateWorkload(actions.getState().workload.filter((w) => w.id !== item.id));
          options.onNotify(`ลบภาระงาน "${item.taskTitle}" จากชีต Profile_Workload แล้ว`);
        },
      });
    }
  };

  const handleSaveEditor = () => {
    if (!editor) return;
    const state = actions.getState();
    const today = new Date().toISOString().slice(0, 10);

    if (editor.sheet === 'Categories') {
      const trimmedTitle = catTitle.trim();
      if (!trimmedTitle) {
        options.onNotify('กรุณาระบุชื่อหมวดหมู่', true);
        return;
      }
      const otherIds = state.categories
        .filter((c) => c.id !== editor?.editingId)
        .map((c) => c.id);
      const finalId = catId.trim() || generateCategoryIdFromTitle(trimmedTitle, otherIds);
      if (otherIds.includes(finalId)) {
        options.onNotify(`รหัสหมวดหมู่ "${finalId}" ถูกใช้งานแล้ว`, true);
        return;
      }

      if (editor.editingId) {
        const prevEditId = editor.editingId;
        const updatedCats = state.categories
          .map((c) =>
            c.id === prevEditId
              ? {
                  ...c,
                  id: finalId,
                  title: trimmedTitle,
                  indicatorsLabel: catIndicators.trim() || 'ตัวชี้วัด',
                  sortOrder: Number(catSortOrder) || c.sortOrder,
                }
              : c
          )
          .sort((a, b) => a.sortOrder - b.sortOrder);
        const reassigned = state.topics.map((t) =>
          t.domainId === prevEditId
            ? {
                ...t,
                domainId: finalId,
                domainTitle: trimmedTitle,
                indicatorCountLabel: catIndicators.trim() || 'ตัวชี้วัด',
                updatedAt: today,
              }
            : t
        );
        editor = null;
        actions.saveCategories(updatedCats, reassigned);
        options.onNotify(`แก้ไขหมวดหมู่ "${trimmedTitle}" ในชีต Categories แล้ว`);
      } else {
        const nextCat: KmCategory = {
          id: finalId,
          title: trimmedTitle,
          indicatorsLabel: catIndicators.trim() || 'ตัวชี้วัด',
          sortOrder: Number(catSortOrder) || state.categories.length + 1,
        };
        editor = null;
        actions.saveCategories([...state.categories, nextCat]);
        options.onNotify(`เพิ่มหมวดหมู่ "${trimmedTitle}" ลงในชีต Categories แล้ว`);
      }
    } else if (editor.sheet === 'Menus') {
      const trimmedTitle = menuTitle.trim();
      if (!trimmedTitle) {
        options.onNotify('กรุณาระบุชื่อเมนู', true);
        return;
      }
      const otherIds = state.topics
        .filter((t) => t.id !== editor?.editingId)
        .map((t) => t.id);
      const finalId = menuId.trim() || generateMenuIdFromTitle(trimmedTitle, otherIds);
      if (otherIds.includes(finalId)) {
        options.onNotify(`รหัส menu_id "${finalId}" ซ้ำกับเมนูอื่นในระบบ`, true);
        return;
      }
      const cat = state.categories.find((c) => c.id === menuCategoryId) ?? state.categories[0];

      if (editor.editingId) {
        const existing = state.topics.find((t) => t.id === editor?.editingId);
        if (!existing) return;
        const prevId = editor.editingId;
        editor = null;
        actions.saveTopic(
          {
            ...existing,
            id: finalId,
            domainId: cat?.id ?? existing.domainId,
            domainTitle: cat?.title ?? existing.domainTitle,
            indicatorCountLabel: cat?.indicatorsLabel ?? existing.indicatorCountLabel,
            indicatorCode: menuIndicatorCode.trim() || existing.indicatorCode,
            menuTitle: trimmedTitle,
            academicYear: menuAcademicYear.trim() || existing.academicYear,
            fiscalYear: menuFiscalYear.trim() || existing.fiscalYear,
            status: menuStatus,
            updatedAt: today,
          },
          prevId
        );
        options.onNotify(`แก้ไขเมนู "${trimmedTitle}" ในชีต Menus แล้ว`);
      } else {
        const created: KmTopic = {
          id: finalId,
          domainId:
            cat?.id ??
            state.categories.find((c) => !isSystemNavCategory(c.id))?.id ??
            'km03',
          domainTitle: cat?.title ?? 'หมวดหมู่',
          indicatorCountLabel: cat?.indicatorsLabel ?? 'ตัวชี้วัด',
          indicatorCode: menuIndicatorCode.trim() || 'ตัวชี้วัดที่ 1',
          menuTitle: trimmedTitle,
          academicYear: menuAcademicYear.trim() || '2568',
          fiscalYear: menuFiscalYear.trim() || '2569',
          description: `เอกสาร KM และหลักฐานการปฏิบัติงานหัวข้อ ${trimmedTitle}`,
          objectives: [`เพื่อรวบรวมองค์ความรู้และหลักฐานในหัวข้อ ${trimmedTitle}`],
          evidenceRows: [],
          attachments: [],
          workspaceLinks: {
            driveFolderUrl: 'https://drive.google.com',
            sheetsUrl: 'https://sheets.google.com',
            docsUrl: 'https://docs.google.com',
            slidesUrl: 'https://slides.google.com',
          },
          studentOutcomes: 'ผู้เรียนได้รับการพัฒนาตามเป้าหมายของตัวชี้วัด',
          studentMetrics: [],
          reflection: 'การดำเนินงานบรรลุตามแผนที่กำหนด',
          improvementNotes: '',
          nextSteps: 'ต่อยอดและขยายผลในภาคเรียนถัดไป',
          status: menuStatus,
          updatedAt: today,
        };
        editor = null;
        actions.createTopic(created);
        options.onNotify(`เพิ่มเมนู "${trimmedTitle}" (${finalId}) ลงในชีต Menus แล้ว`);
      }
    } else if (editor.sheet === 'Menu_Content') {
      const target = state.topics.find((t) => t.id === editor?.editingId);
      if (!target) return;
      editor = null;
      actions.saveTopic({
        ...target,
        description: contentDesc.trim(),
        objectives: contentObjectives
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean),
        studentOutcomes: contentOutcomes.trim(),
        reflection: contentReflection.trim(),
        improvementNotes: contentImprovement.trim(),
        nextSteps: contentNextSteps.trim(),
        workspaceLinks: {
          driveFolderUrl: contentDriveUrl.trim(),
          sheetsUrl: contentSheetsUrl.trim(),
          docsUrl: contentDocsUrl.trim(),
          slidesUrl: contentSlidesUrl.trim(),
          canvaUrl: contentCanvaUrl.trim(),
        },
        updatedAt: today,
      });
      options.onNotify(`บันทึกเนื้อหาของเมนู "${target.menuTitle}" ในชีต Menu_Content แล้ว`);
    } else if (editor.sheet === 'Evidence_Items') {
      const targetMenu = state.topics.find((t) => t.id === evMenuId);
      if (!targetMenu || !evTitle.trim()) {
        options.onNotify('กรุณาเลือกเมนูและระบุชื่อรายการหลักฐาน', true);
        return;
      }

      if (editor.editingId) {
        const editEvId = editor.editingId;
        const ownerTopic = state.topics.find((t) =>
          t.evidenceRows.some((r) => r.id === editEvId)
        );
        const updatedRow: EvidenceRow = {
          id: editEvId,
          title: evTitle.trim(),
          fileType: evType,
          recordedDate: evDate || today,
          linkUrl: evLinkUrl.trim(),
          status: evStatus,
          note: evNote.trim(),
        };
        editor = null;
        if (ownerTopic && ownerTopic.id !== targetMenu.id) {
          actions.saveTopic({
            ...ownerTopic,
            evidenceRows: ownerTopic.evidenceRows.filter((r) => r.id !== editEvId),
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
              r.id === editEvId ? updatedRow : r
            ),
            updatedAt: today,
          });
        }
        options.onNotify(`แก้ไขหลักฐาน "${updatedRow.title}" ในชีต Evidence_Items แล้ว`);
      } else {
        const newRow: EvidenceRow = {
          id: `ev-${Date.now()}`,
          title: evTitle.trim(),
          fileType: evType,
          recordedDate: evDate || today,
          linkUrl: evLinkUrl.trim(),
          status: evStatus,
          note: evNote.trim(),
        };
        editor = null;
        actions.saveTopic({
          ...targetMenu,
          evidenceRows: [...targetMenu.evidenceRows, newRow],
          updatedAt: today,
        });
        options.onNotify(`เพิ่มหลักฐาน "${newRow.title}" ลงในชีต Evidence_Items แล้ว`);
      }
    } else if (editor.sheet === 'Schedule') {
      if (!schName.trim()) {
        options.onNotify('กรุณาระบุชื่อวิชาหรือกิจกรรม', true);
        return;
      }
      const editSchId = editor.editingId;
      const nextSlot: ScheduleSlot = {
        id: editSchId ?? `sch-${Date.now()}`,
        day: schDay,
        period: Math.min(8, Math.max(1, Number(schPeriod) || 1)),
        timeRange: schTimeRange.trim() || '08:30-09:20',
        subjectCode: schCode.trim() || '-',
        subjectName: schName.trim(),
        classroom: schClassroom.trim() || '-',
        room: schRoom.trim() || '-',
        isActivity: schIsActivity,
      };
      const nextList = editSchId
        ? state.schedule.map((s) => (s.id === editSchId ? nextSlot : s))
        : [...state.schedule, nextSlot];
      editor = null;
      actions.updateSchedule(nextList);
      options.onNotify(
        editSchId
          ? `แก้ไขตารางสอน "${nextSlot.subjectName}" ในชีต Schedule แล้ว`
          : `เพิ่มตารางสอน "${nextSlot.subjectName}" ลงในชีต Schedule แล้ว`
      );
    } else if (editor.sheet === 'Profile_Workload') {
      if (editor.recordType === 'profile') {
        const nextVal = pwProfileValue.trim();
        if (!nextVal) {
          options.onNotify('กรุณาระบุข้อมูลโปรไฟล์', true);
          return;
        }
        const nextProfile = { ...state.profile };
        if (editor.editingId === 'name') nextProfile.fullName = nextVal;
        else if (editor.editingId === 'position') nextProfile.position = nextVal;
        else if (editor.editingId === 'academic_standing') nextProfile.academicStanding = nextVal;
        else if (editor.editingId === 'school') nextProfile.schoolName = nextVal;
        else if (editor.editingId === 'subject_group') nextProfile.subjectGroup = nextVal;
        else if (editor.editingId === 'affiliation') nextProfile.affiliation = nextVal;
        else if (editor.editingId === 'email') nextProfile.email = nextVal;
        else if (editor.editingId === 'phone') nextProfile.phone = nextVal;
        else if (editor.editingId === 'motto') nextProfile.motto = nextVal;
        editor = null;
        actions.updateProfile(nextProfile);
        options.onNotify(`อัปเดตข้อมูล "${pwProfileKey}" ในชีต Profile_Workload แล้ว`);
      } else {
        if (!pwTitle.trim()) {
          options.onNotify('กรุณาระบุชื่องาน/หน้าที่', true);
          return;
        }
        const editWlId = editor.editingId;
        const nextItem: WorkloadItem = {
          id: editWlId ?? `wl-${Date.now()}`,
          category: pwCategory.trim() || 'งานพิเศษ',
          taskTitle: pwTitle.trim(),
          hoursPerWeek: Number(pwHours) || 0,
          detail: pwDetail.trim(),
        };
        const nextList = editWlId
          ? state.workload.map((w) => (w.id === editWlId ? nextItem : w))
          : [...state.workload, nextItem];
        editor = null;
        actions.updateWorkload(nextList);
        options.onNotify(
          editWlId
            ? `แก้ไขภาระงาน "${nextItem.taskTitle}" ในชีต Profile_Workload แล้ว`
            : `เพิ่มภาระงาน "${nextItem.taskTitle}" ลงในชีต Profile_Workload แล้ว`
        );
      }
    }
  };

  const renderFormFields = (): string => {
    if (!editor || editor.sheet !== activeSheet) return '';
    const state = actions.getState();

    const heading =
      editor.sheet === 'Profile_Workload' && editor.recordType === 'profile'
        ? `แก้ไขข้อมูลโปรไฟล์ในชีต Profile_Workload (${pwProfileKey})`
        : 'editingId' in editor && editor.editingId
          ? `แก้ไขแถวข้อมูลในชีต ${editor.sheet}`
          : `เพิ่มแถวใหม่ลงในชีต ${editor.sheet}`;

    let fieldsHtml = '';

    if (editor.sheet === 'Categories') {
      fieldsHtml = `<div class="grid gap-3 sm:grid-cols-4">
        <div>
          <label for="ss-cat-title" class="block text-xs font-semibold text-black">ชื่อหมวดหมู่ *</label>
          <input id="ss-cat-title" type="text" value="${escapeHtml(catTitle)}" class="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs text-black" />
        </div>
        <div>
          <label for="ss-cat-id" class="block text-xs font-semibold text-black">category_id</label>
          <input id="ss-cat-id" type="text" value="${escapeHtml(catId)}" class="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-1.5 font-mono text-xs text-black" />
        </div>
        <div>
          <label for="ss-cat-ind" class="block text-xs font-semibold text-black">ป้ายตัวชี้วัด</label>
          <input id="ss-cat-ind" type="text" value="${escapeHtml(catIndicators)}" class="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs text-black" />
        </div>
        <div>
          <label for="ss-cat-order" class="block text-xs font-semibold text-black">ลำดับ (sort_order)</label>
          <input id="ss-cat-order" type="number" min="1" value="${escapeHtml(catSortOrder)}" class="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs text-black" />
        </div>
      </div>`;
    } else if (editor.sheet === 'Menus') {
      fieldsHtml = `<div class="grid gap-3 sm:grid-cols-3 lg:grid-cols-4">
        <div class="lg:col-span-2">
          <label for="ss-menu-title" class="block text-xs font-semibold text-black">ชื่อเมนู *</label>
          <input id="ss-menu-title" type="text" value="${escapeHtml(menuTitle)}" class="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs text-black" />
        </div>
        <div>
          <label for="ss-menu-id" class="block text-xs font-semibold text-black">menu_id</label>
          <input id="ss-menu-id" type="text" value="${escapeHtml(menuId)}" class="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-1.5 font-mono text-xs text-black" />
        </div>
        <div>
          <label for="ss-menu-cat" class="block text-xs font-semibold text-black">หมวดหมู่</label>
          <select id="ss-menu-cat" class="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-2 py-1.5 text-xs text-black">
            ${state.categories
              .map(
                (c) =>
                  `<option value="${escapeHtml(c.id)}" ${c.id === menuCategoryId ? 'selected' : ''}>${escapeHtml(c.title)}</option>`
              )
              .join('')}
          </select>
        </div>
        <div>
          <label for="ss-menu-ind" class="block text-xs font-semibold text-black">รหัสตัวชี้วัด</label>
          <input id="ss-menu-ind" type="text" value="${escapeHtml(menuIndicatorCode)}" class="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs text-black" />
        </div>
        <div>
          <label for="ss-menu-year" class="block text-xs font-semibold text-black">ปีการศึกษา</label>
          <input id="ss-menu-year" type="text" value="${escapeHtml(menuAcademicYear)}" class="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-1.5 font-mono text-xs text-black tabular-nums" />
        </div>
        <div>
          <label for="ss-menu-fiscal" class="block text-xs font-semibold text-black">ปีงบประมาณ</label>
          <input id="ss-menu-fiscal" type="text" value="${escapeHtml(menuFiscalYear)}" class="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-1.5 font-mono text-xs text-black tabular-nums" />
        </div>
        <div>
          <label for="ss-menu-status" class="block text-xs font-semibold text-black">สถานะ</label>
          <select id="ss-menu-status" class="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-2 py-1.5 text-xs text-black">
            <option value="ครบถ้วน" ${menuStatus === 'ครบถ้วน' ? 'selected' : ''}>ครบถ้วน</option>
            <option value="กำลังดำเนินการ" ${menuStatus === 'กำลังดำเนินการ' ? 'selected' : ''}>กำลังดำเนินการ</option>
            <option value="รอตรวจสอบ" ${menuStatus === 'รอตรวจสอบ' ? 'selected' : ''}>รอตรวจสอบ</option>
          </select>
        </div>
      </div>`;
    } else if (editor.sheet === 'Menu_Content') {
      fieldsHtml = `<div class="space-y-3">
        <div class="grid gap-3 sm:grid-cols-2">
          <div>
            <label for="ss-mc-desc" class="block text-xs font-semibold text-black">คำอธิบาย</label>
            <textarea id="ss-mc-desc" rows="2" class="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs text-black">${escapeHtml(contentDesc)}</textarea>
          </div>
          <div>
            <label for="ss-mc-obj" class="block text-xs font-semibold text-black">วัตถุประสงค์ (1 บรรทัดต่อ 1 ข้อ)</label>
            <textarea id="ss-mc-obj" rows="2" class="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs text-black">${escapeHtml(contentObjectives)}</textarea>
          </div>
          <div>
            <label for="ss-mc-out" class="block text-xs font-semibold text-black">ผลลัพธ์ผู้เรียน</label>
            <textarea id="ss-mc-out" rows="2" class="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs text-black">${escapeHtml(contentOutcomes)}</textarea>
          </div>
          <div>
            <label for="ss-mc-ref" class="block text-xs font-semibold text-black">จุดเด่นและความสำเร็จ</label>
            <textarea id="ss-mc-ref" rows="2" class="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs text-black">${escapeHtml(contentReflection)}</textarea>
          </div>
          <div>
            <label for="ss-mc-imp" class="block text-xs font-semibold text-black">สิ่งที่ควรปรับปรุงพัฒนา</label>
            <input id="ss-mc-imp" type="text" value="${escapeHtml(contentImprovement)}" class="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs text-black" />
          </div>
          <div>
            <label for="ss-mc-next" class="block text-xs font-semibold text-black">แนวทางพัฒนาต่อยอด</label>
            <input id="ss-mc-next" type="text" value="${escapeHtml(contentNextSteps)}" class="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs text-black" />
          </div>
        </div>
        <div class="grid gap-2 sm:grid-cols-5">
          <div>
            <label for="ss-mc-drive" class="block text-[11px] font-semibold text-zinc-700">Drive URL</label>
            <input id="ss-mc-drive" type="url" value="${escapeHtml(contentDriveUrl)}" placeholder="https://..." class="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 font-mono text-xs text-black" />
          </div>
          <div>
            <label for="ss-mc-sheets" class="block text-[11px] font-semibold text-zinc-700">Sheets URL</label>
            <input id="ss-mc-sheets" type="url" value="${escapeHtml(contentSheetsUrl)}" placeholder="https://..." class="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 font-mono text-xs text-black" />
          </div>
          <div>
            <label for="ss-mc-docs" class="block text-[11px] font-semibold text-zinc-700">Docs URL</label>
            <input id="ss-mc-docs" type="url" value="${escapeHtml(contentDocsUrl)}" placeholder="https://..." class="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 font-mono text-xs text-black" />
          </div>
          <div>
            <label for="ss-mc-slides" class="block text-[11px] font-semibold text-zinc-700">Slides URL</label>
            <input id="ss-mc-slides" type="url" value="${escapeHtml(contentSlidesUrl)}" placeholder="https://..." class="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 font-mono text-xs text-black" />
          </div>
          <div>
            <label for="ss-mc-canva" class="block text-[11px] font-semibold text-zinc-700">Canva URL</label>
            <input id="ss-mc-canva" type="url" value="${escapeHtml(contentCanvaUrl)}" placeholder="https://..." class="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 font-mono text-xs text-black" />
          </div>
        </div>
      </div>`;
    } else if (editor.sheet === 'Evidence_Items') {
      const selectedEvMenuTitle =
        state.topics.find((t) => t.id === evMenuId)?.menuTitle ?? '—';
      fieldsHtml = `<div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label for="ss-ev-menu" class="block text-xs font-semibold text-black">เมนูที่ผูกหลักฐาน (menu_id)</label>
          <select id="ss-ev-menu" class="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs text-black">
            ${state.topics
              .map(
                (t) =>
                  `<option value="${escapeHtml(t.id)}" ${t.id === evMenuId ? 'selected' : ''}>[${escapeHtml(t.id)}] ${escapeHtml(t.menuTitle)}</option>`
              )
              .join('')}
          </select>
        </div>
        <div>
          <span class="block text-xs font-semibold text-black">ชื่อเมนู (menu_title)</span>
          <div id="ss-ev-menu-title" class="mt-1 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#742B90]">
            ${escapeHtml(selectedEvMenuTitle)}
          </div>
        </div>
        <div class="lg:col-span-2">
          <label for="ss-ev-title" class="block text-xs font-semibold text-black">ชื่อรายการหลักฐาน *</label>
          <input id="ss-ev-title" type="text" value="${escapeHtml(evTitle)}" class="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs text-black" />
        </div>
        <div>
          <label for="ss-ev-type" class="block text-xs font-semibold text-black">ประเภทไฟล์</label>
          <select id="ss-ev-type" class="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs text-black">
            ${EVIDENCE_FILE_TYPES.map(
              (ft) => `<option value="${escapeHtml(ft)}" ${ft === evType ? 'selected' : ''}>${escapeHtml(ft)}</option>`
            ).join('')}
          </select>
        </div>
        <div>
          <label for="ss-ev-date" class="block text-xs font-semibold text-black">วันที่บันทึก</label>
          <input id="ss-ev-date" type="date" value="${escapeHtml(evDate)}" class="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs text-black" />
        </div>
        <div>
          <label for="ss-ev-status" class="block text-xs font-semibold text-black">สถานะ</label>
          <select id="ss-ev-status" class="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs text-black">
            <option value="ครบถ้วน" ${evStatus === 'ครบถ้วน' ? 'selected' : ''}>ครบถ้วน</option>
            <option value="กำลังดำเนินการ" ${evStatus === 'กำลังดำเนินการ' ? 'selected' : ''}>กำลังดำเนินการ</option>
            <option value="รอตรวจสอบ" ${evStatus === 'รอตรวจสอบ' ? 'selected' : ''}>รอตรวจสอบ</option>
          </select>
        </div>
        <div>
          <label for="ss-ev-url" class="block text-xs font-semibold text-black">ลิงก์ (URL)</label>
          <input id="ss-ev-url" type="url" value="${escapeHtml(evLinkUrl)}" placeholder="https://..." class="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-1.5 font-mono text-xs text-black" />
        </div>
        <div class="sm:col-span-2 lg:col-span-4">
          <label for="ss-ev-note" class="block text-xs font-semibold text-black">หมายเหตุ (note)</label>
          <input id="ss-ev-note" type="text" value="${escapeHtml(evNote)}" placeholder="รายละเอียดเพิ่มเติม..." class="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs text-black" />
        </div>
      </div>`;
    } else if (editor.sheet === 'Schedule') {
      fieldsHtml = `<div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label for="ss-sch-day" class="block text-xs font-semibold text-black">วัน</label>
          <select id="ss-sch-day" class="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs text-black">
            ${SCHEDULE_DAYS.map(
              (d) => `<option value="${escapeHtml(d)}" ${d === schDay ? 'selected' : ''}>${escapeHtml(d)}</option>`
            ).join('')}
          </select>
        </div>
        <div>
          <label for="ss-sch-period" class="block text-xs font-semibold text-black">คาบที่ (1-8)</label>
          <input id="ss-sch-period" type="number" min="1" max="8" value="${escapeHtml(schPeriod)}" class="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs text-black" />
        </div>
        <div>
          <label for="ss-sch-time" class="block text-xs font-semibold text-black">เวลา</label>
          <input id="ss-sch-time" type="text" value="${escapeHtml(schTimeRange)}" class="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs text-black" />
        </div>
        <div>
          <label for="ss-sch-code" class="block text-xs font-semibold text-black">รหัสวิชา</label>
          <input id="ss-sch-code" type="text" value="${escapeHtml(schCode)}" class="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs text-black" />
        </div>
        <div class="lg:col-span-2">
          <label for="ss-sch-name" class="block text-xs font-semibold text-black">ชื่อรายวิชา / กิจกรรม *</label>
          <input id="ss-sch-name" type="text" value="${escapeHtml(schName)}" class="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs text-black" />
        </div>
        <div>
          <label for="ss-sch-class" class="block text-xs font-semibold text-black">ชั้นเรียน</label>
          <input id="ss-sch-class" type="text" value="${escapeHtml(schClassroom)}" class="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs text-black" />
        </div>
        <div>
          <label for="ss-sch-room" class="block text-xs font-semibold text-black">ห้องเรียน</label>
          <input id="ss-sch-room" type="text" value="${escapeHtml(schRoom)}" class="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs text-black" />
        </div>
        <div class="sm:col-span-2 lg:col-span-4 flex items-center gap-2">
          <input id="ss-sch-activity" type="checkbox" ${schIsActivity ? 'checked' : ''} class="h-4 w-4 accent-[#742B90]" />
          <label for="ss-sch-activity" class="text-xs font-medium text-black">เป็นกิจกรรมพัฒนาผู้เรียน / ประชุม PLC / กิจกรรมโรงเรียน</label>
        </div>
      </div>`;
    } else if (editor.sheet === 'Profile_Workload' && editor.recordType === 'profile') {
      fieldsHtml = `<div class="grid gap-3 sm:grid-cols-2">
        <div>
          <span class="block text-xs font-semibold text-black">หัวข้อข้อมูล</span>
          <div class="mt-1 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#742B90]">
            ${escapeHtml(pwProfileKey)}
          </div>
        </div>
        <div>
          <label for="ss-pw-pval" class="block text-xs font-semibold text-black">ค่าข้อมูล *</label>
          <input id="ss-pw-pval" type="text" value="${escapeHtml(pwProfileValue)}" class="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs text-black" />
        </div>
      </div>`;
    } else if (editor.sheet === 'Profile_Workload' && editor.recordType === 'workload') {
      fieldsHtml = `<div class="grid gap-3 sm:grid-cols-4">
        <div>
          <label for="ss-pw-cat" class="block text-xs font-semibold text-black">หมวดภาระงาน</label>
          <input id="ss-pw-cat" type="text" value="${escapeHtml(pwCategory)}" class="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs text-black" />
        </div>
        <div>
          <label for="ss-pw-title" class="block text-xs font-semibold text-black">ชื่องาน / หน้าที่ *</label>
          <input id="ss-pw-title" type="text" value="${escapeHtml(pwTitle)}" class="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs text-black" />
        </div>
        <div>
          <label for="ss-pw-hours" class="block text-xs font-semibold text-black">ชั่วโมง/สัปดาห์</label>
          <input id="ss-pw-hours" type="number" min="0" step="0.5" value="${escapeHtml(pwHours)}" class="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs text-black" />
        </div>
        <div>
          <label for="ss-pw-detail" class="block text-xs font-semibold text-black">รายละเอียด</label>
          <input id="ss-pw-detail" type="text" value="${escapeHtml(pwDetail)}" class="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs text-black" />
        </div>
      </div>`;
    }

    return `<form id="ss-editor-form" class="border-b border-[#742B90]/25 bg-[#F7F1FA]/60 p-4 space-y-3">
      <div class="flex items-center justify-between">
        <div class="text-xs font-bold text-[#742B90]">${escapeHtml(heading)}</div>
        <button type="button" id="ss-cancel-btn" class="inline-flex items-center gap-1 text-xs font-semibold text-zinc-600 hover:text-black">
          ${iconSvg('x', 'h-3.5 w-3.5')}
          <span>ยกเลิก</span>
        </button>
      </div>
      ${fieldsHtml}
      <div class="flex justify-end">
        <button type="submit" class="inline-flex items-center gap-1.5 rounded-lg bg-[#742B90] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#581E6E]">
          ${iconSvg('save', 'h-3.5 w-3.5')}
          <span>บันทึกข้อมูลลงชีต ${escapeHtml(editor.sheet)}</span>
        </button>
      </div>
    </form>`;
  };

  const render = () => {
    const state = actions.getState();
    const relationalTables = toRelationalDatabaseTables(state);
    const sheetRows = relationalTables[activeSheet] ?? [];
    const headerCols = sheetRows[0] ?? [];
    const bodyRows = sheetRows.slice(1);

    const sheetButtonsHtml = RELATIONAL_SHEET_NAMES.map((sheetName) => {
      const count = Math.max(0, (relationalTables[sheetName]?.length ?? 1) - 1);
      const isActive = activeSheet === sheetName;
      return `<button
        type="button"
        data-ss-sheet="${escapeHtml(sheetName)}"
        class="rounded-md px-3 py-1.5 font-mono text-xs font-semibold transition-colors ${
          isActive
            ? 'bg-[#742B90] text-white'
            : 'bg-white text-black border border-zinc-200 hover:border-[#742B90]'
        }"
      >${escapeHtml(sheetName)} (${count})</button>`;
    }).join('');

    const toolbarRightHtml =
      activeSheet !== 'Menu_Content'
        ? `<button type="button" id="ss-add-btn" class="inline-flex items-center gap-1.5 rounded-lg bg-[#742B90] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#581E6E] whitespace-nowrap">
            ${iconSvg('plus', 'h-3.5 w-3.5')}
            <span>เพิ่มข้อมูลในชีต ${escapeHtml(activeSheet)}</span>
          </button>`
        : `<span class="text-xs text-zinc-600">กด “แก้ไข” ในแถวที่ต้องการ เพื่อปรับปรุงเนื้อหาของเมนูนั้น</span>`;

    const theadHtml = `<tr class="border-b border-zinc-200 bg-[#F7F1FA] font-mono text-[#742B90]">
      ${headerCols
        .map((col) => `<th class="px-3 py-2.5 font-bold whitespace-nowrap">${escapeHtml(col)}</th>`)
        .join('')}
      <th class="sticky right-0 border-l border-zinc-200 bg-[#F7F1FA] px-3 py-2.5 text-right font-sans font-bold whitespace-nowrap">จัดการ</th>
    </tr>`;

    const tbodyHtml = bodyRows
      .map((row, rIdx) => {
        const isProfileRow = activeSheet === 'Profile_Workload' && row[0] === 'profile';
        const canDelete = activeSheet !== 'Menu_Content' && !isProfileRow;
        return `<tr class="group hover:bg-zinc-50">
          ${row
            .map(
              (cell) =>
                `<td class="max-w-[220px] truncate px-3 py-2 text-zinc-800" title="${escapeHtml(cell)}">${escapeHtml(cell) || '—'}</td>`
            )
            .join('')}
          <td class="sticky right-0 border-l border-zinc-100 bg-white group-hover:bg-zinc-50 px-3 py-2 text-right whitespace-nowrap">
            <button type="button" data-ss-edit="${rIdx}" class="mr-2.5 inline-flex items-center gap-1 font-semibold text-[#742B90] hover:underline">
              ${iconSvg('pencil', 'h-3 w-3')}
              <span>แก้ไข</span>
            </button>
            ${
              canDelete
                ? `<button type="button" data-ss-del="${rIdx}" class="inline-flex items-center gap-1 font-semibold text-red-600 hover:underline">
                    ${iconSvg('trash-2', 'h-3 w-3')}
                    <span>ลบ</span>
                  </button>`
                : ''
            }
          </td>
        </tr>`;
      })
      .join('');

    container.innerHTML = `<section class="rounded-xl border border-zinc-200 bg-white overflow-hidden">
      <div class="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 bg-zinc-50 px-4 py-3">
        <div class="flex flex-wrap items-center gap-1.5">${sheetButtonsHtml}</div>
        ${toolbarRightHtml}
      </div>
      ${renderFormFields()}
      <div class="overflow-x-auto">
        <table class="w-full text-left text-xs">
          <thead>${theadHtml}</thead>
          <tbody class="divide-y divide-zinc-100">${tbodyHtml}</tbody>
        </table>
      </div>
    </section>`;

    bindEvents();
  };

  const bindEvents = () => {
    container.querySelectorAll<HTMLButtonElement>('[data-ss-sheet]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextSheet = btn.dataset.ssSheet as RelationalSheetName;
        if (nextSheet) {
          activeSheet = nextSheet;
          editor = null;
          options.onChangeSheet(nextSheet);
          render();
        }
      });
    });

    container.querySelector<HTMLButtonElement>('#ss-add-btn')?.addEventListener('click', () => {
      openAddForSheet(activeSheet);
    });

    container.querySelector<HTMLButtonElement>('#ss-cancel-btn')?.addEventListener('click', () => {
      editor = null;
      render();
    });

    container.querySelectorAll<HTMLButtonElement>('[data-ss-edit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        openEditRow(activeSheet, Number(btn.dataset.ssEdit));
      });
    });

    container.querySelectorAll<HTMLButtonElement>('[data-ss-del]').forEach((btn) => {
      btn.addEventListener('click', () => {
        requestDeleteRow(activeSheet, Number(btn.dataset.ssDel));
      });
    });

    const form = container.querySelector<HTMLFormElement>('#ss-editor-form');
    if (form && editor) {
      const bindVal = (id: string, cb: (v: string) => void) => {
        const el = container.querySelector<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(id);
        if (!el) return;
        const evName = el.tagName === 'SELECT' ? 'change' : 'input';
        el.addEventListener(evName, () => cb(el.value));
      };

      if (editor.sheet === 'Categories') {
        const catIdEl = container.querySelector<HTMLInputElement>('#ss-cat-id');
        bindVal('#ss-cat-title', (val) => {
          catTitle = val;
          if (editor && editor.sheet === 'Categories' && !editor.editingId) {
            catId = generateCategoryIdFromTitle(
              val,
              actions.getState().categories.map((c) => c.id)
            );
            if (catIdEl) catIdEl.value = catId;
          }
        });
        bindVal('#ss-cat-id', (val) => {
          catId = val;
        });
        bindVal('#ss-cat-ind', (val) => {
          catIndicators = val;
        });
        bindVal('#ss-cat-order', (val) => {
          catSortOrder = Number(val);
        });
      } else if (editor.sheet === 'Menus') {
        const menuIdEl = container.querySelector<HTMLInputElement>('#ss-menu-id');
        bindVal('#ss-menu-title', (val) => {
          menuTitle = val;
          if (editor && editor.sheet === 'Menus' && !editor.editingId) {
            menuId = generateMenuIdFromTitle(
              val,
              actions.getState().topics.map((t) => t.id)
            );
            if (menuIdEl) menuIdEl.value = menuId;
          }
        });
        bindVal('#ss-menu-id', (val) => {
          menuId = val;
        });
        bindVal('#ss-menu-cat', (val) => {
          menuCategoryId = val;
        });
        bindVal('#ss-menu-ind', (val) => {
          menuIndicatorCode = val;
        });
        bindVal('#ss-menu-year', (val) => {
          menuAcademicYear = val;
        });
        bindVal('#ss-menu-fiscal', (val) => {
          menuFiscalYear = val;
        });
        bindVal('#ss-menu-status', (val) => {
          menuStatus = val as EvidenceStatus;
        });
      } else if (editor.sheet === 'Menu_Content') {
        bindVal('#ss-mc-desc', (val) => {
          contentDesc = val;
        });
        bindVal('#ss-mc-obj', (val) => {
          contentObjectives = val;
        });
        bindVal('#ss-mc-out', (val) => {
          contentOutcomes = val;
        });
        bindVal('#ss-mc-ref', (val) => {
          contentReflection = val;
        });
        bindVal('#ss-mc-imp', (val) => {
          contentImprovement = val;
        });
        bindVal('#ss-mc-next', (val) => {
          contentNextSteps = val;
        });
        bindVal('#ss-mc-drive', (val) => {
          contentDriveUrl = val;
        });
        bindVal('#ss-mc-sheets', (val) => {
          contentSheetsUrl = val;
        });
        bindVal('#ss-mc-docs', (val) => {
          contentDocsUrl = val;
        });
        bindVal('#ss-mc-slides', (val) => {
          contentSlidesUrl = val;
        });
        bindVal('#ss-mc-canva', (val) => {
          contentCanvaUrl = val;
        });
      } else if (editor.sheet === 'Evidence_Items') {
        const titleDisplay = container.querySelector<HTMLElement>('#ss-ev-menu-title');
        bindVal('#ss-ev-menu', (val) => {
          evMenuId = val;
          if (titleDisplay) {
            titleDisplay.textContent =
              actions.getState().topics.find((t) => t.id === val)?.menuTitle ?? '—';
          }
        });
        bindVal('#ss-ev-title', (val) => {
          evTitle = val;
        });
        bindVal('#ss-ev-type', (val) => {
          evType = val as EvidenceRow['fileType'];
        });
        bindVal('#ss-ev-date', (val) => {
          evDate = val;
        });
        bindVal('#ss-ev-status', (val) => {
          evStatus = val as EvidenceStatus;
        });
        bindVal('#ss-ev-url', (val) => {
          evLinkUrl = val;
        });
        bindVal('#ss-ev-note', (val) => {
          evNote = val;
        });
      } else if (editor.sheet === 'Schedule') {
        bindVal('#ss-sch-day', (val) => {
          schDay = val as ScheduleSlot['day'];
        });
        bindVal('#ss-sch-period', (val) => {
          schPeriod = Number(val);
        });
        bindVal('#ss-sch-time', (val) => {
          schTimeRange = val;
        });
        bindVal('#ss-sch-code', (val) => {
          schCode = val;
        });
        bindVal('#ss-sch-name', (val) => {
          schName = val;
        });
        bindVal('#ss-sch-class', (val) => {
          schClassroom = val;
        });
        bindVal('#ss-sch-room', (val) => {
          schRoom = val;
        });
        const actEl = container.querySelector<HTMLInputElement>('#ss-sch-activity');
        actEl?.addEventListener('change', () => {
          schIsActivity = actEl.checked;
        });
      } else if (editor.sheet === 'Profile_Workload') {
        bindVal('#ss-pw-pval', (val) => {
          pwProfileValue = val;
        });
        bindVal('#ss-pw-cat', (val) => {
          pwCategory = val;
        });
        bindVal('#ss-pw-title', (val) => {
          pwTitle = val;
        });
        bindVal('#ss-pw-hours', (val) => {
          pwHours = Number(val);
        });
        bindVal('#ss-pw-detail', (val) => {
          pwDetail = val;
        });
      }

      form.addEventListener('submit', (e) => {
        e.preventDefault();
        handleSaveEditor();
      });
    }
  };

  render();
}
