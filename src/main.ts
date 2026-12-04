import { INITIAL_CATEGORIES, INITIAL_KM_STATE } from './data/seedData';
import {
  AnnouncementItem,
  KmCategory,
  KmDatabaseState,
  KmTopic,
  MediaAttachment,
  NavSection,
  ScheduleSlot,
  TeacherProfile,
  WorkloadItem,
} from './types/km';
import {
  createKmGoogleDoc,
  deleteDriveFile,
  pullFromGoogleSheets,
  pullFromPublicGoogleSheetGviz,
} from './utils/googleWorkspace';
import { ParsedWorkbookImport } from './utils/xlsxExport';
import {
  AppActions,
  ConfirmDialogOptions,
  escapeHtml,
  renderConfirmModalHtml,
  renderLightboxModalHtml,
  schoolLogoFallbackSvg,
} from './html/dom';
import {
  bindSidebarEvents,
  renderFooterHtml,
  renderHeaderHtml,
  renderSidebarHtml,
} from './html/sidebarHtml';
import {
  mountHomeMainView,
  mountScheduleView,
  mountWorkloadView,
} from './html/homeHtml';
import { mountProfileView } from './html/profileHtml';
import { mountTopicDetailView, mountTopicEditView } from './html/topicHtml';
import {
  mountDatabaseXlsxView,
  mountGoogleWorkspaceSyncView,
} from './html/databaseSyncHtml';
import { mountGoogleSitesExportView } from './html/googleSitesHtml';
import {
  claimInitialAdminPassword,
  fetchAuthStatus,
  getAppsScriptWritePassword,
  getCachedAuthStatus,
  lockAdminSession,
  loginAdminWithPassword,
  setAppsScriptWritePassword,
} from './utils/authSession';
import {
  renderAuthModalHtml,
  renderScriptPasswordPromptModalHtml,
} from './html/authModalHtml';
import { renderSearchDrawer } from './html/searchDrawerHtml';

const STORAGE_KEY = 'nssc-km-k3-patchara-v1';

function migrateLegacyStructure(
  categories: KmCategory[],
  topics: KmTopic[]
): { categories: KmCategory[]; topics: KmTopic[] } {
  const catMap = new Map(categories.map((c) => [c.id, c]));
  const hasLegacyCat1 = catMap.get('domain1')?.title === 'ด้านที่ 1 การจัดการเรียนรู้';
  const hasLegacyCat2 =
    catMap.get('domain2')?.title === 'ด้านที่ 2 การส่งเสริมและสนับสนุนการจัดการเรียนรู้';
  const hasLegacyCat3 =
    catMap.get('domain3')?.title === 'ด้านที่ 3 การพัฒนาตนเองและวิชาชีพ';
  const missingCat4 = !catMap.has('domain4');

  const legacyTopicIds = new Set([
    'd1-learning',
    'd1-outcomes',
    'd1-character',
    'd2-care',
    'd2-curriculum',
    'd2-tsar',
    'd3-supervision',
    'd3-prof-innovation',
  ]);
  const hasLegacyTopics = topics.some((t) => legacyTopicIds.has(t.id));

  if (
    !hasLegacyCat1 &&
    !hasLegacyCat2 &&
    !hasLegacyCat3 &&
    !missingCat4 &&
    !hasLegacyTopics
  ) {
    return { categories, topics };
  }

  const seedCatById = new Map(INITIAL_CATEGORIES.map((c) => [c.id, c]));
  const coreIds = ['domain1', 'domain2', 'domain3', 'domain4'];
  const nextCoreCats = coreIds.map((id) => seedCatById.get(id)!);
  const customCats = categories.filter((c) => !coreIds.includes(c.id));
  const nextCategories = [...nextCoreCats, ...customCats];

  const existingById = new Map(topics.map((t) => [t.id, t]));
  const knownDefaultAndOldIds = new Set([
    'd1-lesson-plan',
    'd1-supervision',
    'd1-research',
    'd1-media',
    'd1-learning',
    'd1-outcomes',
    'd1-character',
    'd2-student-works',
    'd2-character',
    'd2-competency',
    'd2-care',
    'd2-curriculum',
    'd2-tsar',
    'd3-pa',
    'd3-plc',
    'd3-tsar',
    'd3-supervision',
    'd3-prof-innovation',
    'd4-curriculum',
    'd4-care',
  ]);

  const legacyAliasMap: Record<string, string> = {
    'd3-tsar': 'd2-tsar',
    'd4-curriculum': 'd2-curriculum',
    'd4-care': 'd2-care',
  };

  const preservedIds = new Set([
    'd1-lesson-plan',
    'd1-supervision',
    'd1-research',
    'd1-media',
    'd2-student-works',
    'd2-character',
    'd2-competency',
    'd3-pa',
    'd3-plc',
    'd3-tsar',
    'd4-curriculum',
    'd4-care',
  ]);

  const legacyDefaultDescriptions = new Set([
    'การวิเคราะห์หลักสูตร ออกแบบหน่วยการเรียนรู้ และจัดทำแผนการจัดการเรียนรู้เชิงรุก (Active Learning) กลุ่มสาระการเรียนรู้สังคมศึกษา ศาสนา และวัฒนธรรม ระดับชั้น ม.2–ม.3 ที่สอดคล้องกับมาตรฐานการเรียนรู้ ตัวชี้วัด และบริบทของผู้เรียนโรงเรียนนครสวรรค์',
    'การเปิดชั้นเรียน (Open Class) และรับการนิเทศการจัดการเรียนรู้แบบกัลยาณมิตร การสะท้อนคิดหลังสอน (Post-Conference) รวมถึงการนิเทศภายในกลุ่มสาระการเรียนรู้สังคมศึกษา ศาสนา และวัฒนธรรม เพื่อพัฒนาคุณภาพการจัดการเรียนรู้',
    'การศึกษาวิเคราะห์และสังเคราะห์ปัญหาที่เกิดจากการจัดการเรียนรู้ เพื่อพัฒนาผลสัมฤทธิ์และทักษะการคิดวิเคราะห์ทางสังคมศึกษาด้วยกระบวนการวิจัยปฏิบัติการในชั้นเรียน (Classroom Action Research)',
    'การริเริ่มคิดค้นและพัฒนาสื่อการเรียนรู้ นวัตกรรม และแพลตฟอร์มดิจิทัลที่สอดคล้องกับบทเรียนสังคมศึกษาฯ ช่วยลดความซับซ้อนของเนื้อหาและส่งเสริมการเรียนรู้ด้วยตนเองได้ทุกที่ทุกเวลา',
    'การรวบรวมผลงาน โครงงาน ชิ้นงานสร้างสรรค์ และรางวัลความสำเร็จของนักเรียนจากการจัดการเรียนรู้สังคมศึกษาฯ และการประกวดแข่งขันทักษะทางวิชาการ',
    'การส่งเสริมและปลูกฝังคุณลักษณะอันพึงประสงค์ 8 ประการของนักเรียนควบคู่กับความเป็นพลเมืองดี คุณธรรมจริยธรรม ความรับผิดชอบ วินัย และจิตสาธารณะในการอยู่ร่วมกันในสังคม',
    'การจัดกิจกรรมชุมนุม (วันอังคาร คาบ 7) กิจกรรมลูกเสือ ม.2 (วันพุธ คาบ 8) และค่ายพัฒนาทักษะพลเมืองดีที่ช่วยเสริมสร้างสมรรถนะสำคัญ 5 ประการของผู้เรียนอย่างรอบด้าน',
    'ข้อตกลงในการพัฒนางาน (Performance Agreement: PA) สำหรับข้าราชการครูและบุคลากรทางการศึกษา วิทยฐานะครูชำนาญการพิเศษ (คศ.3) กลุ่มสาระการเรียนรู้สังคมศึกษา ศาสนา และวัฒนธรรม ตามหลักเกณฑ์ ว9/2564',
    'การเข้าร่วมประชุมกลุ่มสาระฯ สังคมศึกษาฯ (ทุกวันศุกร์ คาบ 5 เวลา 12:15–13:10 น.) และชุมชนการเรียนรู้ทางวิชาชีพ (PLC) กลุ่มสาระการเรียนรู้สังคมศึกษา ศาสนา และวัฒนธรรม อย่างสม่ำเสมอไม่น้อยกว่า 50 ชั่วโมงต่อปีการศึกษา',
    'รายงานผลการประเมินตนเองของครูผู้สอน (Teacher Self-Assessment Report: T-SAR) ประจำปีการศึกษา 2569 เพื่อสะท้อนคุณภาพการปฏิบัติงานตามมาตรฐานวิชาชีพและวางแผนพัฒนาคุณภาพการศึกษา',
    'การติดตาม ประเมิน และรายงานผลการใช้หลักสูตรสถานศึกษา กลุ่มสาระการเรียนรู้สังคมศึกษา ศาสนา และวัฒนธรรม เพื่อปรับปรุงรายวิชาพื้นฐานและเพิ่มเติม (ส22107, ส23105, ส20232) ให้ทันสมัย',
    'การดำเนินงานระบบดูแลช่วยเหลือนักเรียน 5 ขั้นตอน การรู้จักนักเรียนเป็นรายบุคคล การคัดกรอง SDQ การเยี่ยมบ้าน การจัดกิจกรรมโฮมรูม (วันพฤหัสบดี คาบ 0) และการส่งเสริมพัฒนานักเรียนในที่ปรึกษา',
  ]);

  const migratedCoreTopics: KmTopic[] = INITIAL_KM_STATE.topics.map((seedTopic) => {
    if (!preservedIds.has(seedTopic.id)) return seedTopic;
    const directExisting = existingById.get(seedTopic.id);
    const aliasedId = legacyAliasMap[seedTopic.id];
    const existing = directExisting ?? (aliasedId ? existingById.get(aliasedId) : undefined);

    if (!existing) return seedTopic;

    const targetCat = seedCatById.get(seedTopic.domainId);
    const keepSeedMenuTitle =
      (seedTopic.id === 'd1-media' &&
        existing.menuTitle === 'สื่อ นวัตกรรม และเทคโนโลยีการเรียนรู้') ||
      (seedTopic.id === 'd4-curriculum' &&
        existing.menuTitle === 'รายงานผลการใช้หลักสูตร') ||
      (seedTopic.id === 'd4-care' &&
        existing.menuTitle === 'ระบบดูแลช่วยเหลือนักเรียน');

    const shouldUpgradeSeedContext = legacyDefaultDescriptions.has(existing.description.trim());

    return {
      ...existing,
      id: seedTopic.id,
      domainId: seedTopic.domainId,
      domainTitle: targetCat?.title ?? seedTopic.domainTitle,
      indicatorCountLabel: targetCat?.indicatorsLabel ?? seedTopic.indicatorCountLabel,
      menuTitle: keepSeedMenuTitle ? seedTopic.menuTitle : existing.menuTitle,
      description: shouldUpgradeSeedContext ? seedTopic.description : existing.description,
      objectives: shouldUpgradeSeedContext ? seedTopic.objectives : existing.objectives,
    };
  });

  const customTopics = topics
    .filter((t) => !knownDefaultAndOldIds.has(t.id))
    .map((t) => {
      const targetCat = seedCatById.get(t.domainId);
      return targetCat
        ? {
            ...t,
            domainTitle: targetCat.title,
            indicatorCountLabel: targetCat.indicatorsLabel,
          }
        : t;
    });

  return {
    categories: nextCategories,
    topics: [...migratedCoreTopics, ...customTopics],
  };
}

function loadInitialState(): KmDatabaseState {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) return INITIAL_KM_STATE;
    const parsed = JSON.parse(saved) as Partial<KmDatabaseState>;
    const rawCategories =
      Array.isArray(parsed.categories) && parsed.categories.length > 0
        ? parsed.categories
        : INITIAL_CATEGORIES;
    const rawTopics =
      Array.isArray(parsed.topics) && parsed.topics.length > 0
        ? parsed.topics
        : INITIAL_KM_STATE.topics;
    const migrated = migrateLegacyStructure(rawCategories, rawTopics);

    const isLegacyScienceSeed =
      parsed.profile?.subjectGroup === 'กลุ่มสาระการเรียนรู้วิทยาศาสตร์และเทคโนโลยี' ||
      (Array.isArray(parsed.schedule) &&
        parsed.schedule.some(
          (s) => s.subjectCode === 'ว31103' || s.subjectCode === 'ว32281'
        ));

    const rawAvatarUrl = parsed.profile?.avatarUrl?.trim() || '';
    const resolvedAvatarUrl =
      !rawAvatarUrl ||
      rawAvatarUrl === '/src/assets/images/teacher_patchara_avatar_1796050570378.jpg'
        ? INITIAL_KM_STATE.profile.avatarUrl
        : rawAvatarUrl;

    if (isLegacyScienceSeed) {
      const seedIds = new Set(INITIAL_KM_STATE.topics.map((t) => t.id));
      const customUserTopics = migrated.topics.filter((t) => !seedIds.has(t.id));
      return {
        ...INITIAL_KM_STATE,
        headerBannerUrl: parsed.headerBannerUrl || INITIAL_KM_STATE.headerBannerUrl,
        categories: migrated.categories,
        profile: {
          ...INITIAL_KM_STATE.profile,
          fullName: parsed.profile?.fullName || INITIAL_KM_STATE.profile.fullName,
          email: parsed.profile?.email || INITIAL_KM_STATE.profile.email,
          phone: parsed.profile?.phone || INITIAL_KM_STATE.profile.phone,
          avatarUrl: resolvedAvatarUrl,
        },
        topics: [...INITIAL_KM_STATE.topics, ...customUserTopics],
        sync: {
          ...INITIAL_KM_STATE.sync,
          ...(parsed.sync ?? {}),
          spreadsheetId:
            parsed.sync?.spreadsheetId?.trim() || INITIAL_KM_STATE.sync.spreadsheetId,
          appsScriptUrl: parsed.sync?.appsScriptUrl?.trim() || '',
        },
      };
    }

    return {
      ...INITIAL_KM_STATE,
      ...parsed,
      categories: migrated.categories,
      profile: {
        ...INITIAL_KM_STATE.profile,
        ...(parsed.profile ?? {}),
        avatarUrl: resolvedAvatarUrl,
      },
      sync: {
        ...INITIAL_KM_STATE.sync,
        ...(parsed.sync ?? {}),
        spreadsheetId:
          parsed.sync?.spreadsheetId?.trim() || INITIAL_KM_STATE.sync.spreadsheetId,
        appsScriptUrl: parsed.sync?.appsScriptUrl?.trim() || '',
      },
      topics: migrated.topics,
      schedule: Array.isArray(parsed.schedule)
        ? parsed.schedule
        : INITIAL_KM_STATE.schedule,
      workload: Array.isArray(parsed.workload)
        ? parsed.workload
        : INITIAL_KM_STATE.workload,
      announcements: Array.isArray(parsed.announcements)
        ? parsed.announcements
        : INITIAL_KM_STATE.announcements,
    };
  } catch {
    return INITIAL_KM_STATE;
  }
}

const PROFILE_MENU_ITEMS: Array<{
  section: NavSection;
  href: string;
  label: string;
}> = [
  { section: 'profile-personal', href: '#profile-personal', label: 'ประวัติส่วนตัว' },
  { section: 'profile-career', href: '#profile-career', label: 'ประวัติการทำงาน' },
  { section: 'profile-subjects', href: '#profile-subjects', label: 'รายวิชาที่สอน' },
  { section: 'home-schedule', href: '#profile-schedule', label: 'ตารางสอน' },
  { section: 'home-workload', href: '#profile-workload', label: 'ภาระงาน' },
];

const HASH_TO_SECTION: Record<string, NavSection> = {
  '#home': 'home',
  '#profile-personal': 'profile-personal',
  '#profile-career': 'profile-career',
  '#profile-subjects': 'profile-subjects',
  '#profile-schedule': 'home-schedule',
  '#profile-workload': 'home-workload',
};

let appState: KmDatabaseState = loadInitialState();
let activeSection: NavSection =
  typeof window !== 'undefined' && window.location.hash in HASH_TO_SECTION
    ? HASH_TO_SECTION[window.location.hash]
    : 'home';
let activeTopicId: string = appState.topics[0]?.id ?? INITIAL_KM_STATE.topics[0].id;
let editingTopic = false;
let mobileMenuOpen = false;
let searchDrawerOpen = false;
let searchContextOverride: string | undefined;
const urlParams =
  typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
const urlReadOnly = urlParams?.get('mode') === 'readonly';
const urlSheetId = urlParams?.get('sheetId')?.trim() || '';
const urlScriptUrl = urlParams?.get('scriptUrl')?.trim() || '';
if (urlSheetId) {
  appState.sync.spreadsheetId = urlSheetId;
}
if (urlScriptUrl) {
  appState.sync.appsScriptUrl = urlScriptUrl;
}

const collapsedGroups: Record<string, boolean> = {};
let activeConfirm: ConfirmDialogOptions | null = null;
let activeLightbox: MediaAttachment | null = null;
let authModalState: {
  open: boolean;
  errorMsg: string;
  busy: boolean;
  redirectSection?: NavSection;
} = { open: false, errorMsg: '', busy: false };
let scriptPwModalState: {
  open: boolean;
  errorMsg: string;
  onVerified?: (password: string) => void | Promise<void>;
} = { open: false, errorMsg: '' };
let sessionLocked = false;
let toastTimeout: number | undefined;

function persistState(): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(appState));
  } catch {
    // Ignore quota exceeded on large local attachments
  }
}

function isReadOnlyMode(): boolean {
  return urlReadOnly || sessionLocked;
}

function getActiveTopic(): KmTopic {
  return appState.topics.find((t) => t.id === activeTopicId) ?? appState.topics[0];
}

function renderToast(message: string): void {
  const toastRoot = document.getElementById('toast-root');
  if (!toastRoot) return;
  if (toastTimeout) {
    window.clearTimeout(toastTimeout);
    toastTimeout = undefined;
  }
  if (!message) {
    toastRoot.textContent = '';
    toastRoot.classList.add('hidden');
    return;
  }
  toastRoot.textContent = message;
  toastRoot.classList.remove('hidden');
  toastTimeout = window.setTimeout(() => {
    toastRoot.classList.add('hidden');
    toastRoot.textContent = '';
  }, 3500);
}

function renderModal(): void {
  const modalRoot = document.getElementById('modal-root');
  if (!modalRoot) return;

  if (activeConfirm) {
    modalRoot.innerHTML = renderConfirmModalHtml(activeConfirm);
    const confirmOpts = activeConfirm;
    modalRoot.querySelectorAll('[data-confirm-cancel]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeConfirm = null;
        renderModal();
      });
    });
    modalRoot.querySelector('#confirm-dialog-overlay')?.addEventListener('click', (e) => {
      if ((e.target as HTMLElement)?.id === 'confirm-dialog-overlay') {
        activeConfirm = null;
        renderModal();
      }
    });
    modalRoot.querySelector('[data-confirm-ok]')?.addEventListener('click', () => {
      activeConfirm = null;
      renderModal();
      void confirmOpts.onConfirm();
    });
    return;
  }

  if (activeLightbox) {
    modalRoot.innerHTML = renderLightboxModalHtml(activeLightbox);
    modalRoot.querySelector('[data-lightbox-close]')?.addEventListener('click', () => {
      activeLightbox = null;
      renderModal();
    });
    modalRoot.querySelector('#lightbox-overlay')?.addEventListener('click', (e) => {
      if ((e.target as HTMLElement)?.id === 'lightbox-overlay') {
        activeLightbox = null;
        renderModal();
      }
    });
    return;
  }

  if (authModalState.open) {
    modalRoot.innerHTML = renderAuthModalHtml({
      status: getCachedAuthStatus(),
      errorMsg: authModalState.errorMsg,
      busy: authModalState.busy,
    });
    modalRoot.querySelectorAll('[data-auth-close]').forEach((btn) => {
      btn.addEventListener('click', () => {
        authModalState = { open: false, errorMsg: '', busy: false };
        renderModal();
      });
    });
    modalRoot.querySelector('#auth-modal-overlay')?.addEventListener('click', (e) => {
      if ((e.target as HTMLElement)?.id === 'auth-modal-overlay') {
        authModalState = { open: false, errorMsg: '', busy: false };
        renderModal();
      }
    });
    modalRoot.querySelector<HTMLFormElement>('#auth-modal-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const pw = modalRoot.querySelector<HTMLInputElement>('#auth-password-input')?.value ?? '';
      const confirmInput = modalRoot.querySelector<HTMLInputElement>('#auth-password-confirm-input');
      const syncCheck = modalRoot.querySelector<HTMLInputElement>('#auth-sync-script-pw-check');
      const status = getCachedAuthStatus();

      if (status.needsSetup && confirmInput && pw !== confirmInput.value) {
        authModalState = { ...authModalState, errorMsg: 'รหัสผ่านและยืนยันรหัสผ่านไม่ตรงกัน' };
        renderModal();
        return;
      }

      authModalState = { ...authModalState, busy: true, errorMsg: '' };
      renderModal();
      try {
        if (status.needsSetup) {
          await claimInitialAdminPassword(pw);
        } else {
          await loginAdminWithPassword(pw);
        }
        if (syncCheck?.checked) {
          setAppsScriptWritePassword(pw);
        }
        sessionLocked = false;
        const redirect = authModalState.redirectSection;
        authModalState = { open: false, errorMsg: '', busy: false };
        renderModal();
        if (redirect) {
          actions.navigateToSection(redirect);
        } else {
          renderAll();
        }
        renderToast('ปลดล็อกสิทธิ์ผู้ดูแลระบบเรียบร้อยแล้ว');
      } catch (err) {
        authModalState = {
          ...authModalState,
          busy: false,
          errorMsg: err instanceof Error ? err.message : 'ยืนยันรหัสผ่านไม่สำเร็จ',
        };
        renderModal();
      }
    });
    return;
  }

  if (scriptPwModalState.open) {
    modalRoot.innerHTML = renderScriptPasswordPromptModalHtml(scriptPwModalState.errorMsg);
    modalRoot.querySelectorAll('[data-script-pw-cancel]').forEach((btn) => {
      btn.addEventListener('click', () => {
        scriptPwModalState = { open: false, errorMsg: '' };
        renderModal();
      });
    });
    modalRoot.querySelector('#script-pw-modal-overlay')?.addEventListener('click', (e) => {
      if ((e.target as HTMLElement)?.id === 'script-pw-modal-overlay') {
        scriptPwModalState = { open: false, errorMsg: '' };
        renderModal();
      }
    });
    modalRoot.querySelector<HTMLFormElement>('#script-pw-modal-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const pw = modalRoot.querySelector<HTMLInputElement>('#script-pw-prompt-input')?.value.trim() ?? '';
      if (!pw) {
        scriptPwModalState = { ...scriptPwModalState, errorMsg: 'กรุณากรอกรหัสผ่าน Google Sheets (Code.gs)' };
        renderModal();
        return;
      }
      setAppsScriptWritePassword(pw);
      const cb = scriptPwModalState.onVerified;
      scriptPwModalState = { open: false, errorMsg: '' };
      renderModal();
      if (cb) void cb(pw);
    });
    return;
  }

  modalRoot.innerHTML = '';
}

function renderSearchDrawerRoot(): void {
  const host = document.getElementById('search-drawer-root');
  if (!host) return;
  const ctx =
    searchContextOverride ??
    (activeSection === 'topic-view' ? getActiveTopic()?.menuTitle : undefined);
  renderSearchDrawer(host, searchDrawerOpen, ctx, actions);
}

function renderChrome(): void {
  const headerEl = document.getElementById('top-header');
  if (headerEl) {
    headerEl.innerHTML = renderHeaderHtml(
      appState,
      activeSection,
      activeTopicId,
      mobileMenuOpen,
      isReadOnlyMode()
    );
  }

  const sidebarHtml = renderSidebarHtml(
    appState,
    activeSection,
    activeTopicId,
    isReadOnlyMode(),
    collapsedGroups
  );

  const toggleGroup = (groupId: string) => {
    collapsedGroups[groupId] = !collapsedGroups[groupId];
    renderChrome();
  };

  const desktopSidebarEl = document.getElementById('desktop-sidebar-scroll');
  if (desktopSidebarEl) {
    desktopSidebarEl.innerHTML = sidebarHtml;
    bindSidebarEvents(desktopSidebarEl, actions, collapsedGroups, toggleGroup);
  }

  const mobileDrawerEl = document.getElementById('mobile-drawer');
  const mobileHostEl = document.getElementById('mobile-sidebar-host');
  if (mobileDrawerEl && mobileHostEl) {
    if (mobileMenuOpen) {
      mobileDrawerEl.classList.remove('hidden');
      mobileDrawerEl.classList.add('flex');
      mobileHostEl.innerHTML = sidebarHtml;
      bindSidebarEvents(mobileHostEl, actions, collapsedGroups, toggleGroup);
    } else {
      mobileDrawerEl.classList.add('hidden');
      mobileDrawerEl.classList.remove('flex');
      mobileHostEl.innerHTML = '';
    }
  }

  const footerEl = document.getElementById('app-footer');
  if (footerEl) {
    footerEl.innerHTML = renderFooterHtml(appState);
  }
}

function renderProfileSubNavHtml(): string {
  if (!PROFILE_MENU_ITEMS.some((item) => item.section === activeSection)) {
    return '';
  }
  const linksHtml = PROFILE_MENU_ITEMS.map((item) => {
    const active = activeSection === item.section;
    return `<a
      href="${escapeHtml(item.href)}"
      data-nav="${escapeHtml(item.section)}"
      class="rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
        active
          ? 'bg-[#742B90] text-white'
          : 'bg-white text-black border border-zinc-200 hover:border-[#742B90] hover:text-[#742B90]'
      }"
    >${escapeHtml(item.label)}</a>`;
  }).join('');

  return `<div class="mb-6 rounded-xl border border-zinc-200 bg-zinc-50/80 p-3">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <span class="px-2 text-xs font-bold tracking-wider text-[#742B90]">PROFILE</span>
      <nav aria-label="แถบเมนู PROFILE" class="flex flex-wrap items-center gap-1.5">
        ${linksHtml}
      </nav>
    </div>
  </div>`;
}

function renderMainViewport(): void {
  const mainEl = document.getElementById('main-viewport');
  if (!mainEl) return;

  mainEl.innerHTML = `${renderProfileSubNavHtml()}<div id="page-content-host"></div>`;
  const host = mainEl.querySelector<HTMLElement>('#page-content-host');
  if (!host) return;

  const activeTopic = getActiveTopic();

  if (activeSection === 'home') {
    mountHomeMainView(host, actions);
  } else if (activeSection === 'home-schedule') {
    mountScheduleView(host, actions);
  } else if (activeSection === 'home-workload') {
    mountWorkloadView(host, actions);
  } else if (activeSection === 'profile-personal') {
    mountProfileView(host, 'personal', actions);
  } else if (activeSection === 'profile-career') {
    mountProfileView(host, 'career', actions);
  } else if (activeSection === 'profile-subjects') {
    mountProfileView(host, 'subjects', actions);
  } else if (activeSection === 'topic-view' && activeTopic) {
    if (!isReadOnlyMode() && editingTopic) {
      mountTopicEditView(host, activeTopic, actions);
    } else {
      mountTopicDetailView(host, activeTopic, actions);
    }
  } else if (activeSection === 'database-xlsx') {
    mountDatabaseXlsxView(host, actions);
  } else if (activeSection === 'workspace-sync') {
    mountGoogleWorkspaceSyncView(host, actions);
  } else if (activeSection === 'google-sites') {
    mountGoogleSitesExportView(host, actions);
  }
}

function renderAll(): void {
  renderChrome();
  renderMainViewport();
}

const actions: AppActions = {
  getState: () => appState,
  getActiveSection: () => activeSection,
  getActiveTopicId: () => activeTopicId,
  isEditingTopic: () => editingTopic,
  isReadOnlyMode,
  isUrlReadOnly: () => urlReadOnly,
  getAuthStatus: () => getCachedAuthStatus(),
  openAuthModal: (redirectSection?: NavSection) => {
    authModalState = { open: true, errorMsg: '', busy: false, redirectSection };
    renderModal();
    void fetchAuthStatus().then(() => {
      if (authModalState.open) renderModal();
    });
  },
  lockSession: () => {
    lockAdminSession();
    sessionLocked = true;
    editingTopic = false;
    renderAll();
    renderToast('ล็อกหน้าเว็บเป็นโหมดอ่านอย่างเดียวแล้ว');
  },
  requestAppsScriptPassword: (onVerified: (password: string) => void | Promise<void>) => {
    const cached = getAppsScriptWritePassword().trim();
    if (cached) {
      void onVerified(cached);
      return;
    }
    scriptPwModalState = { open: true, errorMsg: '', onVerified };
    renderModal();
  },

  navigateToSection: (section: NavSection) => {
    if (
      isReadOnlyMode() &&
      (section === 'database-xlsx' ||
        section === 'workspace-sync' ||
        section === 'google-sites')
    ) {
      return;
    }
    activeSection = section;
    editingTopic = false;
    mobileMenuOpen = false;
    const matchedProfile = PROFILE_MENU_ITEMS.find((item) => item.section === section);
    if (matchedProfile) {
      window.history.replaceState(null, '', matchedProfile.href);
    } else if (section === 'home') {
      window.history.replaceState(null, '', '#home');
    } else if (window.location.hash) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
    renderAll();
    window.scrollTo({ top: 0, behavior: 'auto' });
  },

  openTopic: (topicId: string, editMode = false) => {
    activeTopicId = topicId;
    activeSection = 'topic-view';
    editingTopic = isReadOnlyMode() ? false : editMode;
    mobileMenuOpen = false;
    renderAll();
    window.scrollTo({ top: 0, behavior: 'auto' });
  },

  setEditingTopic: (editing: boolean) => {
    editingTopic = isReadOnlyMode() ? false : editing;
    renderMainViewport();
    window.scrollTo({ top: 0, behavior: 'auto' });
  },

  openSearchDrawer: (contextTitle?: string) => {
    searchContextOverride = contextTitle;
    searchDrawerOpen = true;
    renderSearchDrawerRoot();
  },

  closeSearchDrawer: () => {
    searchDrawerOpen = false;
    searchContextOverride = undefined;
    renderSearchDrawerRoot();
  },

  showToast: (msg: string) => {
    renderToast(msg);
  },

  openConfirm: (options: ConfirmDialogOptions) => {
    activeConfirm = options;
    renderModal();
  },

  openLightbox: (att: MediaAttachment) => {
    activeLightbox = att;
    renderModal();
  },

  saveTopic: (updated: KmTopic, previousId?: string) => {
    const targetId = previousId ?? updated.id;
    appState = {
      ...appState,
      topics: appState.topics.map((t) => (t.id === targetId ? updated : t)),
    };
    if (activeTopicId === targetId) {
      activeTopicId = updated.id;
    }
    editingTopic = false;
    persistState();
    renderAll();
    renderToast(`บันทึกข้อมูล "${updated.menuTitle}" (ID: ${updated.id}) เรียบร้อยแล้ว`);
  },

  createTopic: (newTopic: KmTopic) => {
    appState = {
      ...appState,
      topics: [...appState.topics, newTopic],
    };
    persistState();
    renderAll();
    renderToast(`เพิ่มเมนู "${newTopic.menuTitle}" (ID: ${newTopic.id}) แล้ว`);
  },

  deleteTopic: (topicId: string) => {
    const remaining = appState.topics.filter((t) => t.id !== topicId);
    if (activeTopicId === topicId && remaining.length > 0) {
      activeTopicId = remaining[0].id;
    }
    appState = {
      ...appState,
      topics: remaining,
    };
    persistState();
    renderAll();
    renderToast('ลบเมนูออกจากฐานข้อมูลแล้ว');
  },

  saveCategories: (categories: KmCategory[], reassignedTopics?: KmTopic[]) => {
    appState = {
      ...appState,
      categories,
      topics: reassignedTopics ?? appState.topics,
    };
    persistState();
    renderAll();
    renderToast('อัปเดตหมวดหมู่เมนูเรียบร้อยแล้ว');
  },

  updateAnnouncements: (items: AnnouncementItem[]) => {
    appState = { ...appState, announcements: items };
    persistState();
    renderChrome();
    renderMainViewport();
    renderToast('อัปเดตข่าวสารและกิจกรรมเรียบร้อยแล้ว');
  },

  updateBanner: (dataUrl: string) => {
    appState = { ...appState, headerBannerUrl: dataUrl };
    persistState();
    renderMainViewport();
    renderToast('อัปเดตภาพหัวเว็บเรียบร้อยแล้ว');
  },

  updateSchedule: (slots: ScheduleSlot[]) => {
    appState = { ...appState, schedule: slots };
    persistState();
    renderMainViewport();
    renderToast('อัปเดตตารางสอนเรียบร้อยแล้ว');
  },

  updateScheduleImage: (url: string) => {
    appState = { ...appState, scheduleReferenceUrl: url };
    persistState();
    renderMainViewport();
  },

  updateWorkload: (items: WorkloadItem[]) => {
    appState = { ...appState, workload: items };
    persistState();
    renderMainViewport();
    renderToast('อัปเดตภาระงานเรียบร้อยแล้ว');
  },

  updateProfile: (profile: TeacherProfile) => {
    appState = { ...appState, profile };
    persistState();
    renderChrome();
    renderMainViewport();
    renderToast('บันทึกข้อมูลส่วนตัวเรียบร้อยแล้ว');
  },

  deleteAttachment: async (topicId: string, att: MediaAttachment) => {
    const appsScriptUrl = appState.sync.appsScriptUrl.trim();
    if (att.driveFileId && appsScriptUrl) {
      try {
        await deleteDriveFile(appsScriptUrl, att.driveFileId);
      } catch (err) {
        renderToast(
          err instanceof Error ? err.message : 'ไม่สามารถลบไฟล์บน Google Drive ได้'
        );
      }
    }
    appState = {
      ...appState,
      topics: appState.topics.map((t) =>
        t.id === topicId
          ? {
              ...t,
              attachments: t.attachments.filter((a) => a.id !== att.id),
              updatedAt: new Date().toISOString().slice(0, 10),
            }
          : t
      ),
    };
    persistState();
    renderAll();
    renderToast(`ลบไฟล์ "${att.name}" แล้ว`);
  },

  createGoogleDoc: async (topic: KmTopic) => {
    const appsScriptUrl = appState.sync.appsScriptUrl.trim();
    try {
      const created = await createKmGoogleDoc(
        appsScriptUrl,
        topic,
        appState.profile.fullName,
        appState.sync.driveFolderId
      );
      appState = {
        ...appState,
        topics: appState.topics.map((t) =>
          t.id === topic.id
            ? {
                ...t,
                workspaceLinks: {
                  ...t.workspaceLinks,
                  docsUrl: created.documentUrl,
                },
              }
            : t
        ),
      };
      persistState();
      renderMainViewport();
      renderToast('สร้างเอกสารรายงานใน Google Docs ผ่าน Apps Script เรียบร้อยแล้ว');
    } catch (err) {
      renderToast(err instanceof Error ? err.message : 'สร้าง Google Docs ไม่สำเร็จ');
    }
  },

  importDatabase: (imported: ParsedWorkbookImport) => {
    appState = {
      ...appState,
      categories: imported.categories,
      topics: imported.topics,
      schedule: imported.schedule,
      workload: imported.workload,
      profile: imported.profile,
    };
    if (
      imported.topics.length > 0 &&
      !imported.topics.some((t) => t.id === activeTopicId)
    ) {
      activeTopicId = imported.topics[0].id;
    }
    persistState();
    renderAll();
    renderToast('นำเข้าข้อมูลฐานข้อมูลจากไฟล์ .xlsx เรียบร้อยแล้ว');
  },

  updateSyncMeta: (
    spreadsheetId: string,
    driveFolderId: string,
    appsScriptUrlNext: string,
    lastSyncedAt?: string,
    spreadsheetTitle?: string
  ) => {
    appState = {
      ...appState,
      sync: {
        ...appState.sync,
        spreadsheetId,
        driveFolderId,
        appsScriptUrl: appsScriptUrlNext,
        lastSyncedAt: lastSyncedAt ?? appState.sync.lastSyncedAt,
        spreadsheetTitle: spreadsheetTitle ?? appState.sync.spreadsheetTitle,
      },
    };
    persistState();
    renderAll();
  },

  resetDatabaseToDefaults: () => {
    appState = {
      ...INITIAL_KM_STATE,
      sync: {
        ...INITIAL_KM_STATE.sync,
        appsScriptUrl: appState.sync.appsScriptUrl,
      },
    };
    activeTopicId = INITIAL_KM_STATE.topics[0]?.id ?? '';
    persistState();
    renderAll();
    renderToast('รีเซ็ตฐานข้อมูลกลับเป็นค่าเริ่มต้นเรียบร้อยแล้ว');
  },

  pullDatabase: (pulled, lastSyncedAt) => {
    appState = {
      ...appState,
      categories: pulled.categories,
      topics: pulled.topics,
      schedule: pulled.schedule,
      workload: pulled.workload,
      profile: pulled.profile,
      sync: { ...appState.sync, lastSyncedAt },
    };
    if (
      pulled.topics.length > 0 &&
      !pulled.topics.some((t) => t.id === activeTopicId)
    ) {
      activeTopicId = pulled.topics[0].id;
    }
    persistState();
    renderAll();
    renderToast('ดึงฐานข้อมูลจาก Google Sheets สำเร็จ');
  },
};

function bindGlobalDelegation(): void {
  const headerEl = document.getElementById('top-header');
  headerEl?.addEventListener('click', (e) => {
    const target = e.target as HTMLElement;
    if (target.closest('#mobile-menu-toggle')) {
      mobileMenuOpen = !mobileMenuOpen;
      renderChrome();
      return;
    }
    const catBtn = target.closest<HTMLElement>('[data-header-cat]');
    if (catBtn) {
      const firstTopicId = catBtn.dataset.firstTopic;
      if (firstTopicId) {
        actions.openTopic(firstTopicId, false);
      } else {
        actions.navigateToSection('database-xlsx');
      }
      return;
    }
    const navBtn = target.closest<HTMLElement>('[data-nav]');
    if (navBtn) {
      e.preventDefault();
      const sec = navBtn.dataset.nav as NavSection | undefined;
      if (sec) actions.navigateToSection(sec);
    }
  });

  const mainEl = document.getElementById('main-viewport');
  mainEl?.addEventListener('click', (e) => {
    const target = e.target as HTMLElement;
    const topicBtn = target.closest<HTMLElement>('[data-open-topic]');
    if (topicBtn) {
      e.preventDefault();
      const tid = topicBtn.dataset.openTopic;
      if (tid) actions.openTopic(tid, false);
      return;
    }
    const navBtn = target.closest<HTMLElement>('[data-nav]');
    if (navBtn) {
      e.preventDefault();
      const sec = navBtn.dataset.nav as NavSection | undefined;
      if (sec) actions.navigateToSection(sec);
    }
  });

  document.getElementById('mobile-drawer-backdrop')?.addEventListener('click', () => {
    mobileMenuOpen = false;
    renderChrome();
  });

  // Fallback SVG when /api/school-logo fails to load
  document.addEventListener(
    'error',
    (e) => {
      const el = e.target as HTMLElement | null;
      if (el instanceof HTMLImageElement && el.dataset.schoolLogo === 'true') {
        el.outerHTML = schoolLogoFallbackSvg(el.className);
      }
    },
    true
  );

  window.addEventListener('hashchange', () => {
    const mapped = HASH_TO_SECTION[window.location.hash];
    if (mapped) {
      activeSection = mapped;
      editingTopic = false;
      renderAll();
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (activeConfirm || activeLightbox) {
        activeConfirm = null;
        activeLightbox = null;
        renderModal();
        return;
      }
      if (searchDrawerOpen) {
        actions.closeSearchDrawer();
        return;
      }
      if (mobileMenuOpen) {
        mobileMenuOpen = false;
        renderChrome();
      }
    }
  });
}

async function autoSyncFromGoogleSheetsOnBoot(): Promise<void> {
  const sheetId = appState.sync.spreadsheetId.trim();
  const scriptUrl = appState.sync.appsScriptUrl.trim();
  if (!scriptUrl && !urlSheetId) return;

  try {
    if (scriptUrl) {
      const res = await pullFromGoogleSheets(scriptUrl, sheetId, appState);
      actions.pullDatabase(
        {
          categories: res.categories,
          topics: res.topics,
          schedule: res.schedule,
          workload: res.workload,
          profile: res.profile,
        },
        new Date().toLocaleString('th-TH')
      );
      return;
    }
    if (sheetId) {
      const res = await pullFromPublicGoogleSheetGviz(sheetId, appState);
      actions.pullDatabase(
        {
          categories: res.categories,
          topics: res.topics,
          schedule: res.schedule,
          workload: res.workload,
          profile: res.profile,
        },
        new Date().toLocaleString('th-TH')
      );
    }
  } catch {
    // Keep cached/seed data silently if Sheet is private or offline
  }
}

function bootstrap(): void {
  bindGlobalDelegation();
  renderAll();
  void fetchAuthStatus().catch(() => {
    // Ignore offline status check failure
  });
  void autoSyncFromGoogleSheetsOnBoot();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrap);
} else {
  bootstrap();
}
