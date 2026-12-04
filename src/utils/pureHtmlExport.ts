import { KmDatabaseState } from '../types/km';

export interface PureHtmlExportOptions {
  spreadsheetId?: string;
  appsScriptUrl?: string;
  assetBaseUrl?: string;
  bannerUrlOverride?: string;
  avatarUrlOverride?: string;
  defaultReadOnly?: boolean;
  embedMode?: 'google-sites' | 'apps-script';
}

function resolveAssetUrl(rawUrl: string | undefined, assetBaseUrl: string): string {
  const trimmed = (rawUrl ?? '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('data:') || /^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  const cleanBase = assetBaseUrl.trim().replace(/\/+$/, '');
  if (cleanBase && trimmed.startsWith('/')) {
    return `${cleanBase}${trimmed}`;
  }
  return trimmed;
}

function safeJsonForHtmlScript(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

function escapeHtmlAttr(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function generatePureHtmlGoogleSitesPage(
  sourceState: KmDatabaseState,
  options: PureHtmlExportOptions = {}
): string {
  const assetBaseUrl = (options.assetBaseUrl ?? '').trim();
  const spreadsheetId = (options.spreadsheetId ?? sourceState.sync.spreadsheetId ?? '').trim();
  const appsScriptUrl = (options.appsScriptUrl ?? sourceState.sync.appsScriptUrl ?? '').trim();
  const defaultReadOnly = options.defaultReadOnly ?? true;

  const homeBannerUrl =
    (options.bannerUrlOverride ?? '').trim() ||
    resolveAssetUrl('/assets/aistudio/head300_6401f763.png', assetBaseUrl) ||
    resolveAssetUrl(sourceState.headerBannerUrl, assetBaseUrl);

  const dashboardBannerUrl =
    (options.bannerUrlOverride ?? '').trim() ||
    resolveAssetUrl(sourceState.headerBannerUrl, assetBaseUrl);

  const avatarUrl =
    (options.avatarUrlOverride ?? '').trim() ||
    resolveAssetUrl(sourceState.profile.avatarUrl, assetBaseUrl);

  const normalizedTopics = sourceState.topics.map((topic) => ({
    ...topic,
    attachments: topic.attachments.map((att) => ({
      ...att,
      url: resolveAssetUrl(att.url, assetBaseUrl),
      embedUrl: att.embedUrl ? resolveAssetUrl(att.embedUrl, assetBaseUrl) : undefined,
    })),
  }));

  const cleanSeedState: KmDatabaseState & { homeBannerUrl?: string } = {
    ...sourceState,
    headerBannerUrl: dashboardBannerUrl,
    homeBannerUrl,
    scheduleReferenceUrl: resolveAssetUrl(sourceState.scheduleReferenceUrl, assetBaseUrl),
    profile: {
      ...sourceState.profile,
      avatarUrl,
    },
    topics: normalizedTopics,
    sync: {
      ...sourceState.sync,
      spreadsheetId,
      appsScriptUrl,
    },
  };

  const pageTitle = `KM ครู คศ.3 ${sourceState.profile.schoolName} · ${sourceState.profile.fullName}`;
  const seedJson = safeJsonForHtmlScript({
    state: cleanSeedState,
    config: {
      spreadsheetId,
      appsScriptUrl,
      defaultReadOnly,
      embedMode: options.embedMode ?? 'google-sites',
    },
  });

  return `<!DOCTYPE html>
<html lang="th">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtmlAttr(pageTitle)}</title>
  <script src="https://cdn.tailwindcss.com"></script>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Thai:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&family=Prompt:wght@500;600;700&display=swap" rel="stylesheet" />
  <script>
    tailwind.config = {
      theme: {
        extend: {
          fontFamily: {
            display: ['Prompt', 'IBM Plex Sans Thai', 'sans-serif'],
            sans: ['IBM Plex Sans Thai', 'sans-serif'],
            mono: ['JetBrains Mono', 'monospace']
          }
        }
      }
    };
  </script>
  <style>
    html, body { font-family: 'IBM Plex Sans Thai', -apple-system, BlinkMacSystemFont, sans-serif; color: #09090b; background: #ffffff; margin: 0; padding: 0; }
    h1, h2, h3, .font-display { font-family: 'Prompt', 'IBM Plex Sans Thai', sans-serif; }
    .tabular-nums { font-variant-numeric: tabular-nums; }
    @media print { .no-print { display: none !important; } }
  </style>
</head>
<body class="bg-white text-black antialiased selection:bg-[#742B90] selection:text-white">
  <div id="app-shell" class="flex min-h-screen flex-col bg-white text-black">
    <header id="top-header" class="sticky top-0 z-30 border-b border-zinc-200 bg-white no-print"></header>

    <div class="mx-auto flex w-full max-w-[1440px] flex-1">
      <aside id="desktop-sidebar" aria-label="แถบนำทางด้านซ้าย" class="hidden w-[296px] shrink-0 border-r border-zinc-200 bg-[#FAF6FB] lg:block no-print">
        <div id="desktop-sidebar-scroll" class="sticky top-16 h-[calc(100vh-4rem)] overflow-y-auto"></div>
      </aside>

      <div id="mobile-drawer" class="fixed inset-0 z-40 hidden lg:hidden" role="dialog" aria-modal="true">
        <div id="mobile-drawer-backdrop" class="fixed inset-0 bg-black/40"></div>
        <aside id="mobile-sidebar-host" class="relative z-10 h-full w-72 overflow-y-auto bg-white shadow-xl"></aside>
      </div>

      <main id="main-viewport" class="min-w-0 flex-1 bg-white p-4 sm:p-8"></main>
    </div>

    <footer id="app-footer" class="border-t border-zinc-200 bg-zinc-50 px-6 py-4 text-xs text-zinc-600 no-print"></footer>
  </div>

  <div id="modal-root"></div>
  <div id="toast-root" role="status" aria-live="polite" class="hidden fixed bottom-5 right-5 z-50 rounded-lg bg-black px-4 py-3 text-xs font-semibold text-white shadow-lg"></div>

  <script id="km-seed-json" type="application/json">${seedJson}</script>

  <script>
  (function () {
    'use strict';

    var SEED_BUNDLE = JSON.parse(document.getElementById('km-seed-json').textContent || '{}');
    var CONFIG = SEED_BUNDLE.config || {};
    var STORAGE_KEY = 'nssc-km-pure-html-v1-' + (CONFIG.spreadsheetId || 'default');
    var SHEET_NAMES = ['Categories', 'Menus', 'Menu_Content', 'Evidence_Items', 'Schedule', 'Profile_Workload'];
    var DAYS = ['จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์'];
    var PERIOD_TIMES = {
      0: '07:40–08:35',
      1: '08:35–09:30', 2: '09:30–10:25', 3: '10:25–11:20', 4: '11:20–12:15',
      5: '12:15–13:10', 6: '13:10–14:05', 7: '14:05–15:00', 8: '15:00–15:55'
    };

    var params = new URLSearchParams(window.location.search);
    var SPREADSHEET_ID = (params.get('sheetId') || CONFIG.spreadsheetId || '').trim();
    var APPS_SCRIPT_URL = (params.get('scriptUrl') || CONFIG.appsScriptUrl || '').trim();
    var urlMode = params.get('mode');
    var isAdminUnlocked = urlMode === 'admin' ? false : false;
    var writePassword = '';
    var activeSection = 'home';
    var activeTopicId = '';
    var editingTopic = false;
    var mobileMenuOpen = false;
    var collapsedGroups = {};
    var searchFilter = '';
    var lightboxAttachment = null;
    var showUnlockModal = false;
    var unlockError = '';
    var syncStatus = { loading: false, source: 'ข้อมูลเริ่มต้น (Local)', error: '', lastSynced: '' };

    function clone(obj) {
      return JSON.parse(JSON.stringify(obj));
    }

    function loadInitialState() {
      var base = clone(SEED_BUNDLE.state || {});
      try {
        var cached = localStorage.getItem(STORAGE_KEY);
        if (cached) {
          var parsed = JSON.parse(cached);
          var hasLegacySchedule = parsed && Array.isArray(parsed.schedule) && parsed.schedule.some(function (s) {
            return s.subjectCode === 'ว31103' || s.subjectCode === 'ว32281';
          });
          var isLegacyProfile = parsed && parsed.profile && parsed.profile.subjectGroup === 'กลุ่มสาระการเรียนรู้วิทยาศาสตร์และเทคโนโลยี';
          if (parsed && Array.isArray(parsed.topics) && parsed.topics.length > 0 && !hasLegacySchedule && !isLegacyProfile) {
            base = Object.assign({}, base, parsed);
          }
        }
      } catch (e) {}
      if (!base.sync) base.sync = {};
      if (SPREADSHEET_ID) base.sync.spreadsheetId = SPREADSHEET_ID;
      if (APPS_SCRIPT_URL) base.sync.appsScriptUrl = APPS_SCRIPT_URL;
      return base;
    }

    var state = loadInitialState();
    activeTopicId = (state.topics && state.topics[0] && state.topics[0].id) || '';

    function persistLocal() {
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) {}
    }

    function esc(v) {
      return String(v == null ? '' : v)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    }

    function safeUrl(raw) {
      var t = String(raw || '').trim();
      if (!t) return '';
      if (t.indexOf('/') === 0) return t;
      if (/^data:(image\\/[a-zA-Z0-9+.-]+|application\\/pdf);base64,/i.test(t)) return t;
      try {
        var u = new URL(t);
        return (u.protocol === 'https:' || u.protocol === 'http:') ? u.toString() : '';
      } catch (e) {
        return '';
      }
    }

    function showToast(msg) {
      var el = document.getElementById('toast-root');
      if (!el) return;
      if (!msg) { el.classList.add('hidden'); return; }
      el.textContent = msg;
      el.classList.remove('hidden');
      clearTimeout(window.__kmToastTimer);
      window.__kmToastTimer = setTimeout(function () { el.classList.add('hidden'); }, 3500);
    }

    function schoolCrestSvg(cls) {
      return '<svg viewBox="0 0 64 64" class="' + esc(cls || 'h-8 w-8') + ' shrink-0" role="img" aria-label="ตราโรงเรียนนครสวรรค์">' +
        '<rect width="64" height="64" rx="12" fill="#742B90"/>' +
        '<circle cx="32" cy="32" r="23" fill="none" stroke="#FFFFFF" stroke-width="2.5"/>' +
        '<path d="M32 14 L38 24 L46 24 L40 31 L43 42 L32 36 L21 42 L24 31 L18 24 L26 24 Z" fill="#FFFFFF"/>' +
        '<text x="32" y="53" text-anchor="middle" fill="#FFFFFF" font-size="8" font-weight="700" font-family="sans-serif">นว</text>' +
      '</svg>';
    }

    function svgIcon(name, cls) {
      var c = esc(cls || 'h-4 w-4');
      var paths = {
        home: '<path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>',
        dashboard: '<rect width="7" height="9" x="3" y="3" rx="1"/><rect width="7" height="5" x="14" y="3" rx="1"/><rect width="7" height="9" x="14" y="12" rx="1"/><rect width="7" height="5" x="3" y="16" rx="1"/>',
        user: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
        book: '<path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>',
        calendar: '<rect width="18" height="18" x="3" y="4" rx="2"/><line x1="16" x2="16" y1="2" y2="6"/><line x1="8" x2="8" y1="2" y2="6"/><line x1="3" x2="21" y1="10" y2="10"/>',
        clipboard: '<rect width="8" height="4" x="8" y="2" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="M12 11h4"/><path d="M12 16h4"/><path d="M8 11h.01"/><path d="M8 16h.01"/>',
        folder: '<path d="m6 14 1.5-2.9A2 2 0 0 1 9.24 10H20a2 2 0 0 1 1.94 2.5l-1.54 6a2 2 0 0 1-1.95 1.5H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H18a2 2 0 0 1 2 2v2"/>',
        chevron: '<path d="m6 9 6 6 6-6"/>',
        menu: '<line x1="4" x2="20" y1="12" y2="12"/><line x1="4" x2="20" y1="6" y2="6"/><line x1="4" x2="20" y1="18" y2="18"/>',
        x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
        ext: '<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
        refresh: '<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>',
        arrow: '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
        file: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/>',
        sparkles: '<path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z"/>',
        list: '<line x1="8" x2="21" y1="6" y2="6"/><line x1="8" x2="21" y1="12" y2="12"/><line x1="8" x2="21" y1="18" y2="18"/><line x1="3" x2="3.01" y1="6" y2="6"/><line x1="3" x2="3.01" y1="12" y2="12"/><line x1="3" x2="3.01" y1="18" y2="18"/>',
        lock: '<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
        edit: '<path d="M12 20h9"/><path d="M16.376 3.622a1 1 0 0 1 3.002 3.002L7.368 18.635a2 2 0 0 1-.855.506l-2.872.838a.5.5 0 0 1-.62-.62l.838-2.872a2 2 0 0 1 .506-.854z"/>',
        save: '<path d="M15.2 3a2 2 0 0 1 1.4.6l3.8 3.8a2 2 0 0 1 .6 1.4V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/><path d="M17 21v-7a1 1 0 0 0-1-1H8a1 1 0 0 0-1 1v7"/><path d="M7 3v4a1 1 0 0 0 1 1h7"/>',
        sheet: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M8 13h2"/><path d="M14 13h2"/><path d="M8 17h2"/><path d="M14 17h2"/>'
      };
      return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="' + c + '" aria-hidden="true">' + (paths[name] || paths.file) + '</svg>';
    }

    function computeMetrics() {
      var topics = state.topics || [];
      var totalMenus = topics.length;
      var completedMenus = topics.filter(function (t) { return t.status === 'ครบถ้วน'; }).length;
      var totalEvidenceRows = topics.reduce(function (s, t) { return s + (t.evidenceRows || []).length; }, 0);
      var totalAttachments = topics.reduce(function (s, t) { return s + (t.attachments || []).length; }, 0);
      var totalTeachingHours = (state.workload || []).reduce(function (s, w) { return s + (Number(w.hoursPerWeek) || 0); }, 0);
      var completionPercent = totalMenus === 0 ? 0 : Math.round((completedMenus / totalMenus) * 100);
      var cats = (state.categories || []).slice().sort(function (a, b) { return (a.sortOrder || 0) - (b.sortOrder || 0); });
      var domainStats = cats.map(function (c) {
        var items = topics.filter(function (t) { return t.domainId === c.id; });
        return {
          domainId: c.id,
          title: c.title,
          indicatorsLabel: c.indicatorsLabel || 'ตัวชี้วัด',
          menuCount: items.length,
          completedCount: items.filter(function (t) { return t.status === 'ครบถ้วน'; }).length,
          evidenceCount: items.reduce(function (s, t) { return s + (t.evidenceRows || []).length; }, 0)
        };
      });
      return { totalMenus: totalMenus, completedMenus: completedMenus, totalEvidenceRows: totalEvidenceRows, totalAttachments: totalAttachments, totalTeachingHours: totalTeachingHours, completionPercent: completionPercent, domainStats: domainStats };
    }

    // ---------- GOOGLE SHEETS RELATIONAL HYDRATION (6 SHEETS) ----------
    function normalizeStatus(raw, fallback) {
      return (raw === 'ครบถ้วน' || raw === 'กำลังดำเนินการ' || raw === 'รอตรวจสอบ') ? raw : fallback;
    }

    function applyRelationalTables(tables, sourceLabel) {
      if (!tables || typeof tables !== 'object') return false;
      var changed = false;

      if (Array.isArray(tables.Categories) && tables.Categories.length >= 2) {
        var nextCats = [];
        for (var i = 1; i < tables.Categories.length; i++) {
          var cr = tables.Categories[i];
          if (!cr || !String(cr[0] || '').trim()) continue;
          nextCats.push({
            id: String(cr[0]).trim(),
            title: String(cr[1] || cr[0]).trim(),
            indicatorsLabel: String(cr[2] || 'ตัวชี้วัด').trim(),
            sortOrder: Number(cr[3]) || i
          });
        }
        if (nextCats.length > 0) {
          state.categories = nextCats.sort(function (a, b) { return a.sortOrder - b.sortOrder; });
          changed = true;
        }
      }

      var catMap = {};
      (state.categories || []).forEach(function (c) { catMap[c.id] = c; });

      var contentByMenu = {};
      if (Array.isArray(tables.Menu_Content) && tables.Menu_Content.length >= 2) {
        for (var ci = 1; ci < tables.Menu_Content.length; ci++) {
          var mcr = tables.Menu_Content[ci];
          if (mcr && String(mcr[0] || '').trim()) {
            contentByMenu[String(mcr[0]).trim()] = mcr;
          }
        }
      }

      var evByMenu = {};
      var hasEvSheet = Array.isArray(tables.Evidence_Items) && tables.Evidence_Items.length >= 2;
      if (hasEvSheet) {
        for (var ei = 1; ei < tables.Evidence_Items.length; ei++) {
          var er = tables.Evidence_Items[ei];
          if (!er || !String(er[1] || '').trim()) continue;
          var mid = String(er[1]).trim();
          if (!evByMenu[mid]) evByMenu[mid] = [];
          evByMenu[mid].push({
            id: String(er[0] || ('ev-' + ei)).trim(),
            title: String(er[3] || ''),
            fileType: String(er[4] || 'เอกสาร'),
            recordedDate: String(er[5] || ''),
            linkUrl: String(er[6] || ''),
            status: normalizeStatus(String(er[7] || ''), 'ครบถ้วน'),
            note: String(er[8] || '')
          });
        }
      }

      var existingById = {};
      (state.topics || []).forEach(function (t) { existingById[t.id] = t; });

      if (Array.isArray(tables.Menus) && tables.Menus.length >= 2) {
        var nextTopics = [];
        for (var mi = 1; mi < tables.Menus.length; mi++) {
          var mr = tables.Menus[mi];
          if (!mr || !String(mr[0] || '').trim()) continue;
          var id = String(mr[0]).trim();
          var prev = existingById[id] || {};
          var c = contentByMenu[id];
          var domId = String(mr[1] || prev.domainId || (state.categories[0] && state.categories[0].id) || 'domain1').trim();
          var catMeta = catMap[domId];

          var metrics = prev.studentMetrics || [];
          if (c && c[5]) {
            try {
              var pm = JSON.parse(c[5]);
              if (Array.isArray(pm)) metrics = pm;
            } catch (err) {}
          }

          var objRaw = c ? String(c[3] || '') : '';
          var objectives = objRaw
            ? objRaw.split('|').map(function (s) { return s.trim(); }).filter(Boolean)
            : (prev.objectives || []);

          nextTopics.push({
            id: id,
            domainId: domId,
            domainTitle: (catMeta && catMeta.title) || String(mr[2] || prev.domainTitle || domId).trim(),
            indicatorCountLabel: (catMeta && catMeta.indicatorsLabel) || prev.indicatorCountLabel || 'ตัวชี้วัด',
            indicatorCode: String(mr[3] != null ? mr[3] : (prev.indicatorCode || '')),
            menuTitle: String(mr[4] || (c && c[1]) || prev.menuTitle || id).trim(),
            academicYear: String(mr[5] || prev.academicYear || '2568').trim(),
            fiscalYear: String(mr[6] || prev.fiscalYear || '2569').trim(),
            status: normalizeStatus(String(mr[7] || ''), prev.status || 'กำลังดำเนินการ'),
            description: c ? String(c[2] || prev.description || '') : (prev.description || ''),
            objectives: objectives,
            studentOutcomes: c ? String(c[4] || prev.studentOutcomes || '') : (prev.studentOutcomes || ''),
            studentMetrics: metrics,
            reflection: c ? String(c[6] || prev.reflection || '') : (prev.reflection || ''),
            improvementNotes: c ? String(c[7] || prev.improvementNotes || '') : (prev.improvementNotes || ''),
            nextSteps: c ? String(c[8] || prev.nextSteps || '') : (prev.nextSteps || ''),
            workspaceLinks: {
              driveFolderUrl: c ? String(c[9] || (prev.workspaceLinks && prev.workspaceLinks.driveFolderUrl) || '') : ((prev.workspaceLinks && prev.workspaceLinks.driveFolderUrl) || ''),
              sheetsUrl: c ? String(c[10] || (prev.workspaceLinks && prev.workspaceLinks.sheetsUrl) || '') : ((prev.workspaceLinks && prev.workspaceLinks.sheetsUrl) || ''),
              docsUrl: c ? String(c[11] || (prev.workspaceLinks && prev.workspaceLinks.docsUrl) || '') : ((prev.workspaceLinks && prev.workspaceLinks.docsUrl) || ''),
              slidesUrl: c ? String(c[12] || (prev.workspaceLinks && prev.workspaceLinks.slidesUrl) || '') : ((prev.workspaceLinks && prev.workspaceLinks.slidesUrl) || ''),
              canvaUrl: c ? String(c[13] || (prev.workspaceLinks && prev.workspaceLinks.canvaUrl) || '') : ((prev.workspaceLinks && prev.workspaceLinks.canvaUrl) || '')
            },
            evidenceRows: evByMenu[id] || (hasEvSheet ? [] : (prev.evidenceRows || [])),
            attachments: prev.attachments || [],
            updatedAt: String(mr[9] || (c && c[14]) || prev.updatedAt || '')
          });
        }
        if (nextTopics.length > 0) {
          state.topics = nextTopics;
          if (!nextTopics.some(function (t) { return t.id === activeTopicId; })) {
            activeTopicId = nextTopics[0].id;
          }
          changed = true;
        }
      }

      if (Array.isArray(tables.Schedule) && tables.Schedule.length >= 2) {
        var nextSch = [];
        for (var si = 1; si < tables.Schedule.length; si++) {
          var sr = tables.Schedule[si];
          if (!sr || !sr[1]) continue;
          nextSch.push({
            id: String(sr[0] || ('sc-' + si)).trim(),
            day: DAYS.indexOf(String(sr[1])) >= 0 ? String(sr[1]) : 'จันทร์',
            period: Number(sr[2]) || 1,
            timeRange: String(sr[3] || ''),
            subjectCode: String(sr[4] || ''),
            subjectName: String(sr[5] || ''),
            classroom: String(sr[6] || ''),
            room: String(sr[7] || ''),
            isActivity: String(sr[8]) === 'true'
          });
        }
        if (nextSch.length > 0) {
          state.schedule = nextSch;
          changed = true;
        }
      }

      if (Array.isArray(tables.Profile_Workload) && tables.Profile_Workload.length >= 2) {
        var nextWl = [];
        for (var wi = 1; wi < tables.Profile_Workload.length; wi++) {
          var wr = tables.Profile_Workload[wi];
          if (!wr || !wr[0]) continue;
          if (wr[0] === 'workload') {
            nextWl.push({
              id: String(wr[1] || ('wl-' + wi)).trim(),
              category: String(wr[2] || 'ภาระงาน'),
              taskTitle: String(wr[3] || ''),
              hoursPerWeek: Number(wr[4]) || 0,
              detail: String(wr[5] || '')
            });
          } else if (wr[0] === 'profile') {
            if (wr[1] === 'name' && wr[3]) state.profile.fullName = String(wr[3]);
            if (wr[1] === 'school' && wr[3]) state.profile.schoolName = String(wr[3]);
            if (wr[1] === 'email' && wr[3]) state.profile.email = String(wr[3]);
          }
        }
        if (nextWl.length > 0) {
          state.workload = nextWl;
          changed = true;
        }
      }

      if (changed) {
        syncStatus.source = sourceLabel;
        syncStatus.lastSynced = new Date().toLocaleString('th-TH');
        syncStatus.error = '';
        persistLocal();
      }
      return changed;
    }

    function toRelationalTables() {
      var cats = (state.categories || []).slice().sort(function (a, b) { return (a.sortOrder || 0) - (b.sortOrder || 0); });
      return {
        Categories: [['category_id', 'category_title', 'indicators_label', 'sort_order']].concat(
          cats.map(function (c) { return [c.id, c.title, c.indicatorsLabel || '', String(c.sortOrder || 1)]; })
        ),
        Menus: [['menu_id', 'category_id', 'category_title', 'indicator_code', 'menu_title', 'academic_year', 'fiscal_year', 'status', 'sort_order', 'updated_at']].concat(
          (state.topics || []).map(function (t, i) {
            return [t.id, t.domainId, t.domainTitle, t.indicatorCode, t.menuTitle, t.academicYear, t.fiscalYear, t.status, String(i + 1), t.updatedAt || ''];
          })
        ),
        Menu_Content: [['menu_id', 'menu_title', 'description', 'objectives_pipe', 'student_outcomes', 'student_metrics_json', 'reflection', 'improvement_notes', 'next_steps', 'drive_url', 'sheets_url', 'docs_url', 'slides_url', 'canva_url', 'updated_at']].concat(
          (state.topics || []).map(function (t) {
            var wl = t.workspaceLinks || {};
            return [t.id, t.menuTitle, t.description, (t.objectives || []).join(' | '), t.studentOutcomes, JSON.stringify(t.studentMetrics || []), t.reflection, t.improvementNotes || '', t.nextSteps, wl.driveFolderUrl || '', wl.sheetsUrl || '', wl.docsUrl || '', wl.slidesUrl || '', wl.canvaUrl || '', t.updatedAt || ''];
          })
        ),
        Evidence_Items: [['evidence_id', 'menu_id', 'menu_title', 'title', 'file_type', 'recorded_date', 'link_url', 'status', 'note']].concat(
          (state.topics || []).reduce(function (acc, t) {
            (t.evidenceRows || []).forEach(function (ev) {
              acc.push([ev.id, t.id, t.menuTitle, ev.title, ev.fileType, ev.recordedDate, ev.linkUrl, ev.status, ev.note || '']);
            });
            return acc;
          }, [])
        ),
        Schedule: [['slot_id', 'day', 'period', 'time_range', 'subject_code', 'subject_name', 'classroom', 'room', 'is_activity']].concat(
          (state.schedule || []).map(function (s) {
            return [s.id, s.day, String(s.period), s.timeRange, s.subjectCode, s.subjectName, s.classroom, s.room, s.isActivity ? 'true' : 'false'];
          })
        ),
        Profile_Workload: [
          ['record_type', 'record_id', 'key_or_category', 'title', 'hours_per_week', 'detail'],
          ['profile', 'name', 'ชื่อ-สกุล', state.profile.fullName, '', ''],
          ['profile', 'position', 'ตำแหน่ง/วิทยฐานะ', state.profile.position + ' ' + state.profile.academicStanding, '', ''],
          ['profile', 'school', 'โรงเรียน', state.profile.schoolName, '', ''],
          ['profile', 'email', 'อีเมล', state.profile.email, '', '']
        ].concat(
          (state.workload || []).map(function (w) {
            return ['workload', w.id, w.category, w.taskTitle, String(w.hoursPerWeek), w.detail];
          })
        )
      };
    }

    function parseGvizText(txt) {
      var s = txt.indexOf('{');
      var e = txt.lastIndexOf('}');
      if (s < 0 || e <= s) return null;
      var parsed = JSON.parse(txt.slice(s, e + 1));
      if (!parsed || parsed.status === 'error' || !parsed.table) return null;
      var cols = parsed.table.cols || [];
      var rows = parsed.table.rows || [];
      var header = cols.map(function (c) { return String(c.label || c.id || '').trim(); });
      var hasHeader = header.some(function (h) { return h.length > 0 && !/^[A-Z]+$/.test(h); });
      var matrix = rows.map(function (r) {
        return (r.c || []).map(function (cell) {
          if (!cell) return '';
          if (cell.f !== undefined && cell.f !== null) return String(cell.f);
          if (cell.v !== undefined && cell.v !== null) return String(cell.v);
          return '';
        });
      });
      return hasHeader ? [header].concat(matrix) : matrix;
    }

    function jsonpCall(url) {
      return new Promise(function (resolve, reject) {
        var cbName = '__kmJsonpCb_' + Date.now() + '_' + Math.floor(Math.random() * 10000);
        var script = document.createElement('script');
        var timer = setTimeout(function () {
          cleanup();
          reject(new Error('หมดเวลาเชื่อมต่อ Google Apps Script'));
        }, 12000);
        function cleanup() {
          clearTimeout(timer);
          try { delete window[cbName]; } catch (e) { window[cbName] = undefined; }
          if (script.parentNode) script.parentNode.removeChild(script);
        }
        window[cbName] = function (data) {
          cleanup();
          resolve(data);
        };
        script.onerror = function () {
          cleanup();
          reject(new Error('ไม่สามารถโหลด JSONP จาก Apps Script ได้'));
        };
        var sep = url.indexOf('?') >= 0 ? '&' : '?';
        script.src = url + sep + 'callback=' + encodeURIComponent(cbName);
        document.head.appendChild(script);
      });
    }

    function pullFromGoogleSheetsLive(silent) {
      if (!SPREADSHEET_ID && !APPS_SCRIPT_URL && !(window.google && window.google.script && window.google.script.run)) {
        return Promise.resolve(false);
      }
      syncStatus.loading = true;
      if (!silent) renderAll();

      // 1. กรณีรันเป็น Google Apps Script Web App (Index.html)
      if (window.google && window.google.script && window.google.script.run) {
        return new Promise(function (resolve) {
          window.google.script.run
            .withSuccessHandler(function (res) {
              syncStatus.loading = false;
              if (res && res.tables && applyRelationalTables(res.tables, 'Google Sheets (Apps Script)')) {
                if (!silent) showToast('ซิงค์ฐานข้อมูล 6 ชีตจาก Google Sheets แล้ว');
                renderAll();
                resolve(true);
                return;
              }
              renderAll();
              resolve(false);
            })
            .withFailureHandler(function (err) {
              syncStatus.loading = false;
              syncStatus.error = (err && err.message) || 'ไม่สามารถดึงข้อมูลจาก Apps Script ได้';
              renderAll();
              resolve(false);
            })
            .getKmDatabaseFromSheets(SPREADSHEET_ID);
        });
      }

      // 2. กรณีมี Apps Script Web App URL (ใช้ JSONP หรือ fetch ?mode=json)
      if (APPS_SCRIPT_URL) {
        var jsonUrl = APPS_SCRIPT_URL + (APPS_SCRIPT_URL.indexOf('?') >= 0 ? '&' : '?') + 'mode=json&spreadsheetId=' + encodeURIComponent(SPREADSHEET_ID);
        return jsonpCall(jsonUrl)
          .then(function (res) {
            syncStatus.loading = false;
            if (res && res.tables && applyRelationalTables(res.tables, 'Google Sheets (Apps Script)')) {
              if (!silent) showToast('ซิงค์ข้อมูล 6 ชีตจาก Google Sheets สำเร็จ');
              renderAll();
              return true;
            }
            return pullViaGviz(silent);
          })
          .catch(function () {
            return pullViaGviz(silent);
          });
      }

      // 3. กรณีเชื่อมต่อ Google Sheets โดยตรงผ่าน GViz API (สำหรับ Embed ใน Google Sites)
      return pullViaGviz(silent);
    }

    function pullViaGviz(silent) {
      if (!SPREADSHEET_ID) {
        syncStatus.loading = false;
        renderAll();
        return Promise.resolve(false);
      }
      var tables = {};
      var loaded = 0;
      return Promise.all(
        SHEET_NAMES.map(function (name) {
          var url = 'https://docs.google.com/spreadsheets/d/' + encodeURIComponent(SPREADSHEET_ID) + '/gviz/tq?tqx=out:json&headers=1&sheet=' + encodeURIComponent(name);
          return fetch(url)
            .then(function (r) { return r.ok ? r.text() : ''; })
            .then(function (txt) {
              if (!txt) return;
              var m = parseGvizText(txt);
              if (m && m.length >= 2) {
                tables[name] = m;
                loaded += 1;
              }
            })
            .catch(function () {});
        })
      ).then(function () {
        syncStatus.loading = false;
        if (loaded > 0 && applyRelationalTables(tables, 'Google Sheets (' + loaded + ' ชีต)')) {
          if (!silent) showToast('อัปเดตข้อมูลจาก Google Sheets (' + loaded + ' ชีต) แล้ว');
          renderAll();
          return true;
        }
        renderAll();
        return false;
      });
    }

    function pushToGoogleSheetsLive() {
      var tables = toRelationalTables();
      if (window.google && window.google.script && window.google.script.run) {
        return new Promise(function (resolve, reject) {
          window.google.script.run
            .withSuccessHandler(function (res) {
              if (res && res.ok === false) { reject(new Error(res.error || 'รหัสผ่านไม่ถูกต้อง')); return; }
              syncStatus.lastSynced = new Date().toLocaleString('th-TH');
              syncStatus.source = 'Google Sheets (Apps Script)';
              resolve(res);
            })
            .withFailureHandler(function (err) { reject(new Error((err && err.message) || 'ซิงค์ไม่สำเร็จ')); })
            .saveKmDatabaseToSheets(tables, writePassword, SPREADSHEET_ID);
        });
      }
      if (!APPS_SCRIPT_URL) {
        return Promise.reject(new Error('กรุณาตั้งค่า Google Apps Script Web App URL เพื่อบันทึกข้อมูลขึ้น Google Sheets'));
      }
      return fetch(APPS_SCRIPT_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'pushDatabase',
          payload: { spreadsheetId: SPREADSHEET_ID, password: writePassword, tables: tables }
        })
      })
      .then(function (r) { return r.json(); })
      .then(function (res) {
        if (!res || res.ok === false) throw new Error((res && res.error) || 'บันทึกขึ้น Google Sheets ไม่สำเร็จ');
        syncStatus.lastSynced = new Date().toLocaleString('th-TH');
        syncStatus.source = 'Google Sheets (Apps Script)';
        return res;
      });
    }

    // ---------- RENDERING VIEWS (PURE HTML) ----------
    function renderHeader() {
      var host = document.getElementById('top-header');
      if (!host) return;
      var cats = (state.categories || []).slice().sort(function (a, b) { return (a.sortOrder || 0) - (b.sortOrder || 0); }).slice(0, 4);
      var activeTopic = (state.topics || []).find(function (t) { return t.id === activeTopicId; }) || (state.topics || [])[0];
      var catButtons = cats.map(function (cat, idx) {
        var first = (state.topics || []).find(function (t) { return t.domainId === cat.id; });
        var m = cat.title.match(/^(ด้านที่\\s+\\S+)/);
        var label = (cat.id === 'domain4' || cat.title === 'ระบบสนับสนุนและดูแลผู้เรียน') ? 'ดูแลผู้เรียน' : (m ? m[1] : (cat.title.split(/\\s+/).slice(0, 2).join(' ') || ('หมวด ' + (idx + 1))));
        var isAct = activeSection === 'topic-view' && activeTopic && activeTopic.domainId === cat.id;
        return '<button type="button" data-open-topic="' + esc((first && first.id) || '') + '" class="whitespace-nowrap shrink-0 transition-colors hover:text-[#742B90] ' + (isAct ? 'font-bold text-[#742B90]' : '') + '">' + esc(label) + '</button>';
      }).join('');

      host.innerHTML = '<div class="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-3 px-4 sm:gap-6 sm:px-6">' +
        '<div class="flex min-w-0 items-center gap-2 sm:gap-3">' +
          '<button type="button" id="mobile-menu-toggle" aria-label="เปิดเมนูนำทาง" class="rounded-lg p-2 text-black hover:bg-zinc-100 lg:hidden shrink-0">' +
            svgIcon(mobileMenuOpen ? 'x' : 'menu', 'h-5 w-5') +
          '</button>' +
          '<button type="button" data-nav="home" class="flex min-w-0 items-center gap-2 text-left">' +
            schoolCrestSvg('h-8 w-8 sm:h-9 sm:w-9') +
            '<span class="font-display truncate text-sm font-bold tracking-tight text-[#742B90] sm:text-base whitespace-nowrap">KM ' + esc(state.profile.fullName) + ' · ' + esc(state.profile.schoolName) + '</span>' +
          '</button>' +
        '</div>' +
        '<nav class="hidden lg:flex items-center gap-4 text-sm font-medium text-zinc-700">' +
          '<button type="button" data-nav="home" class="whitespace-nowrap hover:text-[#742B90] ' + (activeSection === 'home' ? 'font-bold text-[#742B90]' : '') + '">หน้าแรก</button>' +
          '<button type="button" data-nav="profile-personal" class="whitespace-nowrap hover:text-[#742B90] ' + (activeSection.indexOf('profile-') === 0 ? 'font-bold text-[#742B90]' : '') + '">ประวัติครู</button>' +
          catButtons +
        '</nav>' +
        '<div class="flex items-center gap-2 shrink-0">' +
          '<button type="button" id="hdr-sync-btn" title="ซิงค์ข้อมูลล่าสุดจาก Google Sheets" class="inline-flex items-center gap-1.5 rounded-lg border border-[#D5B9E1] bg-[#FAF6FB] px-2.5 py-1.5 text-xs font-semibold text-[#742B90] hover:bg-[#F4ECF7]">' +
            svgIcon('refresh', 'h-3.5 w-3.5 ' + (syncStatus.loading ? 'animate-spin' : '')) +
            '<span class="hidden sm:inline">' + (syncStatus.loading ? 'กำลังโหลด...' : 'ซิงค์ Sheets') + '</span>' +
          '</button>' +
          (isAdminUnlocked
            ? '<button type="button" id="hdr-lock-btn" class="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700">โหมดแก้ไข (ล็อก)</button>'
            : '<button type="button" id="hdr-unlock-btn" class="rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-zinc-700 hover:border-[#742B90] hover:text-[#742B90]">ผู้ดูแล</button>') +
        '</div>' +
      '</div>';
    }

    function buildSidebarHtml() {
      var cats = (state.categories || []).slice().sort(function (a, b) { return (a.sortOrder || 0) - (b.sortOrder || 0); });
      var groups = [
        {
          id: 'group-home', title: 'HOME', icon: 'home', total: 1,
          items: [
            { label: 'หน้าแรก', icon: 'home', active: activeSection === 'home', nav: 'home' }
          ]
        },
        {
          id: 'group-profile', title: 'PROFILE', icon: 'user', total: 5,
          items: [
            { label: 'ประวัติส่วนตัว', icon: 'user', active: activeSection === 'profile-personal', nav: 'profile-personal' },
            { label: 'ประวัติการทำงาน', icon: 'book', active: activeSection === 'profile-career', nav: 'profile-career' },
            { label: 'รายวิชาที่สอน', icon: 'book', active: activeSection === 'profile-subjects', nav: 'profile-subjects' },
            { label: 'ตารางสอน', icon: 'calendar', active: activeSection === 'home-schedule', nav: 'home-schedule' },
            { label: 'ภาระงาน', icon: 'clipboard', active: activeSection === 'home-workload', nav: 'home-workload' }
          ]
        }
      ].concat(cats.map(function (c) {
        var domTopics = (state.topics || []).filter(function (t) { return t.domainId === c.id; });
        return {
          id: c.id, title: c.title, subtitle: c.indicatorsLabel, icon: 'book', total: domTopics.length, isDomain: true,
          items: domTopics.map(function (t) {
            return { label: t.menuTitle, icon: 'file', active: activeSection === 'topic-view' && activeTopicId === t.id, topicId: t.id, count: (t.evidenceRows || []).length };
          })
        };
      }));

      var driveUrl = state.sync && state.sync.driveFolderId
        ? 'https://drive.google.com/drive/folders/' + encodeURIComponent(state.sync.driveFolderId)
        : 'https://drive.google.com/drive/folders/1JzU4mtcXEM2ZDHTSdqS8wbbej-Ce7Mbs';

      var groupsHtml = groups.map(function (g) {
        var collapsed = !!collapsedGroups[g.id];
        var hasAct = g.items.some(function (i) { return i.active; });
        var itemsHtml = g.items.length === 0
          ? '<div class="px-2 py-2 text-center text-[11px] text-zinc-500">ยังไม่มีเมนูย่อย</div>'
          : g.items.map(function (it) {
              var cls = 'flex w-full cursor-pointer items-center gap-2 rounded-lg border px-2 py-1.5 text-left transition-all ' +
                (it.active ? 'border-[#B98CCA] bg-[#814297] font-bold text-white shadow-sm' : 'border-[#D5B9E1] bg-[#E7D8EF]/85 text-[#2A0F35] hover:border-[#B98CCA]');
              var attr = it.nav ? 'data-nav="' + esc(it.nav) + '"' : 'data-open-topic="' + esc(it.topicId) + '"';
              return '<button type="button" ' + attr + ' class="' + cls + '">' +
                '<span class="flex h-6 w-6 shrink-0 items-center justify-center rounded-md ' + (it.active ? 'bg-white/20 text-[#FDE68A]' : 'bg-white/85 text-[#742B90]') + '">' + svgIcon(it.icon, 'h-3.5 w-3.5') + '</span>' +
                '<span class="min-w-0 flex-1 text-xs leading-tight">' + esc(it.label) + '</span>' +
                (typeof it.count === 'number' ? '<span class="shrink-0 rounded-full px-1.5 py-0.5 text-[11px] font-bold tabular-nums ' + (it.active ? 'bg-[#FBBF24] text-[#2A0F35]' : 'bg-[#9A5DAE] text-white') + '">' + it.count + '</span>' : '') +
              '</button>';
            }).join('');

        return '<div class="overflow-hidden rounded-xl border ' + (hasAct ? 'border-[#B98CCA] bg-[#F4ECF7]' : 'border-[#D5B9E1] bg-[#F4ECF7]/75') + '">' +
          '<button type="button" data-group-toggle="' + esc(g.id) + '" class="flex w-full cursor-pointer items-center justify-between gap-2 px-2.5 py-2 text-left ' + (hasAct ? 'bg-[#814297] text-white' : 'bg-[#9A5DAE] text-white hover:bg-[#814297]') + '">' +
            '<div class="flex min-w-0 items-center gap-2">' +
              svgIcon(g.icon, 'h-4 w-4 shrink-0 text-[#FDE68A]') +
              '<div class="min-w-0"><div class="text-xs font-bold leading-tight">' + esc(g.title) + '</div>' + (g.subtitle ? '<div class="text-[10px] text-white/85">' + esc(g.subtitle) + '</div>' : '') + '</div>' +
            '</div>' +
            '<div class="flex items-center gap-1 shrink-0">' +
              '<span class="rounded-full bg-white/95 px-1.5 py-0.5 text-[11px] font-bold text-[#431853] tabular-nums">' + g.total + '</span>' +
              svgIcon('chevron', 'h-4 w-4 text-[#FDE68A]') +
            '</div>' +
          '</button>' +
          '<div class="' + (collapsed ? 'hidden' : 'block') + ' space-y-1 border-t border-[#D5B9E1] bg-[#F4ECF7]/85 p-1.5">' + itemsHtml + '</div>' +
        '</div>';
      }).join('');

      return '<div class="h-full space-y-3.5 bg-[#FAF6FB] p-3 text-sm">' +
        '<div class="overflow-hidden rounded-2xl border-[1.5px] border-[#B98CCA] bg-white shadow-sm">' +
          '<div class="flex min-h-[50px] items-center justify-between bg-gradient-to-r from-[#742B90] via-[#8D4AA2] to-[#A56AB7] px-3.5 py-2.5 text-white">' +
            '<div class="flex items-center gap-2 font-display text-sm font-bold">' + svgIcon('list', 'h-4 w-4 text-[#FDE68A]') + '<span>เมนูหลัก</span></div>' +
            '<button type="button" data-nav="home" class="rounded-xl bg-white/15 p-1.5 text-white hover:bg-white/30">' + svgIcon('home', 'h-4 w-4') + '</button>' +
          '</div>' +
          '<div class="space-y-2.5 bg-[#FAF6FB]/80 p-2.5">' + groupsHtml + '</div>' +
        '</div>' +
        '<div class="rounded-2xl border border-purple-500/30 bg-gradient-to-br from-[#5B2072] to-[#2A0F35] p-3.5 text-white shadow-md">' +
          '<div class="flex items-center gap-2 text-xs font-bold text-[#FDE68A]">' + svgIcon('sparkles', 'h-4 w-4') + '<span>คลังข้อมูล Teacher KMS</span></div>' +
          '<p class="mt-1 text-[11px] leading-relaxed text-purple-200">ฐานข้อมูล Google Sheets 6 ชีต พร้อมไฟล์แนบบน Google Drive</p>' +
          '<a href="' + esc(driveUrl) + '" target="_blank" rel="noopener noreferrer" class="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#FBBF24] px-3 py-2 text-xs font-bold text-[#2A0F35] hover:bg-[#F59E0B]">' + svgIcon('folder', 'h-4 w-4') + '<span>เปิดโฟลเดอร์ Google Drive</span></a>' +
          (SPREADSHEET_ID ? '<a href="https://docs.google.com/spreadsheets/d/' + encodeURIComponent(SPREADSHEET_ID) + '/edit" target="_blank" rel="noopener noreferrer" class="mt-2 flex w-full items-center justify-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-white/20">' + svgIcon('sheet', 'h-3.5 w-3.5') + '<span>เปิดฐานข้อมูล Google Sheets</span></a>' : '') +
        '</div>' +
      '</div>';
    }

    function renderHomeView() {
      var m = computeMetrics();
      var cats = (state.categories || []).slice().sort(function (a, b) { return (a.sortOrder || 0) - (b.sortOrder || 0); }).slice(0, 4);
      var bannerUrl = safeUrl(state.homeBannerUrl || state.headerBannerUrl);

      var domainCards = cats.map(function (c) {
        var domTopics = (state.topics || []).filter(function (t) { return t.domainId === c.id; });
        var first = domTopics[0];
        return '<button type="button" ' + (first ? 'data-open-topic="' + esc(first.id) + '"' : 'data-nav="home"') + ' class="group flex flex-col justify-between rounded-2xl border border-[#D5B9E1] bg-white p-4 text-left shadow-sm transition hover:border-[#814297] hover:bg-[#FAF6FB]">' +
          '<div>' +
            '<div class="flex items-center justify-between gap-2">' +
              '<span class="inline-flex items-center gap-1 rounded-lg bg-[#F4ECF7] px-2.5 py-1 text-[11px] font-bold text-[#742B90]">' + esc(c.indicatorsLabel || 'ตัวชี้วัด') + '</span>' +
              '<span class="text-xs font-semibold text-zinc-500 tabular-nums">' + domTopics.length + ' เมนู</span>' +
            '</div>' +
            '<h2 class="mt-2.5 text-sm font-bold text-[#2A0F35] group-hover:text-[#742B90]">' + esc(c.title) + '</h2>' +
          '</div>' +
          '<div class="mt-3 flex items-center justify-between text-xs font-semibold text-[#814297]">' +
            '<span>' + esc(first ? ('เปิดดู: ' + first.menuTitle) : 'เปิดดูหมวดหมู่') + '</span>' +
            svgIcon('arrow', 'h-4 w-4') +
          '</div>' +
        '</button>';
      }).join('');

      // Home schedule table (horizontal DAYS x periods 0-8 with subjectCode, classroom, and room)
      var periodNumsHome = [0, 1, 2, 3, 4, 5, 6, 7, 8];
      var homeScheduleRows = DAYS.map(function (day) {
        var cells = periodNumsHome.map(function (p) {
          var found = (state.schedule || []).find(function (s) { return s.day === day && Number(s.period) === p; });
          if (!found) {
            return '<td class="border border-[#E7D8EF] bg-white px-1.5 py-2 text-center text-zinc-300">—</td>';
          }
          var code = found.subjectCode || found.subjectName || '-';
          var clsName = found.classroom ? '<div class="mt-0.5 text-[11px] font-medium leading-tight text-zinc-800">' + esc(found.classroom) + '</div>' : '';
          var roomName = found.room ? '<div class="mt-0.5 font-mono text-[10px] leading-tight text-zinc-500 tabular-nums">' + esc(found.room) + '</div>' : '';
          return '<td title="' + esc((found.subjectCode || '') + ' ' + (found.subjectName || '')) + '" class="border border-[#E7D8EF] px-1.5 py-2 align-middle ' + (found.isActivity ? 'bg-[#F4ECF7]/65' : 'bg-white') + '"><div class="font-bold leading-tight ' + (found.isActivity ? 'text-[#431853]' : 'text-[#742B90]') + '">' + esc(code) + '</div>' + clsName + roomName + '</td>';
        }).join('');
        return '<tr class="hover:bg-[#FAF6FB]/50"><td class="border border-[#D5B9E1] bg-[#FAF6FB] px-2.5 py-2.5 text-left font-bold text-[#2A0F35] whitespace-nowrap">' + esc(day) + '</td>' + cells + '</tr>';
      }).join('');

      var wlHtml = (state.workload || []).map(function (item) {
        return '<button type="button" data-nav="home-workload" class="flex w-full items-start justify-between gap-3 rounded-xl border border-[#E7D8EF] bg-[#FAF6FB]/60 p-2.5 text-left transition hover:border-[#B98CCA]">' +
          '<div class="min-w-0 flex-1">' +
            '<div class="flex items-center gap-1.5 text-[11px] font-semibold text-[#742B90]"><span class="inline-block h-2 w-2 shrink-0 rounded-full bg-[#9A5DAE]"></span><span class="truncate">' + esc(item.category) + '</span></div>' +
            '<div class="mt-0.5 text-xs font-bold text-[#2A0F35]">' + esc(item.taskTitle) + '</div>' +
            '<p class="mt-0.5 text-[11px] text-zinc-600">' + esc(item.detail) + '</p>' +
          '</div>' +
          '<span class="shrink-0 rounded-lg bg-[#F4ECF7] px-2 py-1 font-mono text-[11px] font-bold text-[#742B90] tabular-nums">' + esc(item.hoursPerWeek) + ' ชม.</span>' +
        '</button>';
      }).join('');

      var photos = [];
      (state.topics || []).forEach(function (t) {
        (t.attachments || []).forEach(function (att) {
          if (att.kind === 'image' && safeUrl(att.url) && photos.length < 4) {
            photos.push({ topicId: t.id, topicTitle: t.menuTitle, url: safeUrl(att.url), caption: att.caption || att.name });
          }
        });
      });

      var bannerHtml = bannerUrl
        ? '<img src="' + esc(bannerUrl) + '" alt="แบนเนอร์ระบบ KM" onerror="this.style.display=\\'none\\';if(this.nextElementSibling)this.nextElementSibling.classList.remove(\\'opacity-0\\');" class="relative z-10 h-full w-full object-contain object-center" />'
        : '';

      return '<div class="space-y-6">' +
        '<section class="overflow-hidden rounded-2xl border-[1.5px] border-[#B98CCA] bg-white shadow-sm">' +
          '<div class="relative flex h-[190px] w-full flex-col items-center justify-center overflow-hidden bg-gradient-to-br from-[#5B2072] via-[#742B90] to-[#9A5DAE] text-center text-white sm:h-[240px]">' +
            bannerHtml +
            '<div class="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-4 text-center ' + (bannerUrl ? 'opacity-0' : 'opacity-100') + '">' +
              '<div class="text-xs font-semibold text-[#FDE68A]">TEACHER KMS · ' + esc(state.profile.schoolName) + '</div>' +
              '<h1 class="mt-1 text-xl font-bold sm:text-3xl">ระบบจัดการความรู้ (KM) ครู คศ.3</h1>' +
              '<p class="mt-1 text-sm text-white/90">' + esc(state.profile.fullName) + ' · ' + esc(state.profile.academicStanding) + '</p>' +
            '</div>' +
          '</div>' +
          '<div class="grid grid-cols-1 divide-y divide-[#E7D8EF] border-t border-[#D5B9E1] bg-[#FAF6FB] sm:grid-cols-3 sm:divide-x sm:divide-y-0">' +
            '<button type="button" data-nav="profile-personal" class="flex items-center justify-between gap-2 p-4 text-left hover:bg-[#F4ECF7]"><div><div class="text-[11px] font-semibold text-[#742B90]">PROFILE ครู คศ.3</div><div class="mt-0.5 truncate text-sm font-bold text-[#2A0F35]">' + esc(state.profile.fullName) + '</div><div class="text-[11px] text-zinc-600">ประวัติและรายวิชาที่สอน</div></div>' + svgIcon('user', 'h-5 w-5 text-[#814297]') + '</button>' +
            '<button type="button" data-nav="home-schedule" class="flex items-center justify-between gap-2 p-4 text-left hover:bg-[#F4ECF7]"><div><div class="text-[11px] font-semibold text-[#742B90]">ตารางสอน</div><div class="mt-0.5 text-lg font-bold text-[#2A0F35] tabular-nums">17 คาบสอนหลัก</div><div class="text-[11px] text-zinc-600">ภาคเรียนที่ 2 / 2569 (' + (state.schedule || []).length + ' รายการ)</div></div>' + svgIcon('calendar', 'h-5 w-5 text-[#814297]') + '</button>' +
            '<button type="button" data-nav="home-workload" class="flex items-center justify-between gap-2 p-4 text-left hover:bg-[#F4ECF7]"><div><div class="text-[11px] font-semibold text-[#742B90]">ภาระงานรวม</div><div class="mt-0.5 text-lg font-bold text-[#2A0F35] tabular-nums">' + m.totalTeachingHours + ' ชม./สัปดาห์</div><div class="text-[11px] text-zinc-600">หลักฐาน ' + m.totalEvidenceRows + ' รายการ</div></div>' + svgIcon('clipboard', 'h-5 w-5 text-[#814297]') + '</button>' +
          '</div>' +
        '</section>' +
        '<section class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">' + domainCards + '</section>' +
        '<section class="grid gap-6 lg:grid-cols-12">' +
          '<div class="overflow-hidden rounded-2xl border border-[#D5B9E1] bg-white shadow-sm lg:col-span-12">' +
            '<div class="flex flex-wrap items-center justify-between gap-2 bg-gradient-to-r from-[#742B90] to-[#9A5DAE] px-4 py-3 text-white">' +
              '<div class="flex items-center gap-2 text-sm font-bold">' + svgIcon('calendar', 'h-4 w-4 text-[#FDE68A]') + '<span>ตารางสอน ภาคเรียนที่ 2 ปีการศึกษา 2569</span></div>' +
              '<div class="flex items-center gap-2"><span class="rounded-lg bg-white/15 px-2.5 py-1 text-[11px] font-semibold text-[#FDE68A]">จำนวนคาบสอน 17 คาบ</span><button type="button" data-nav="home-schedule" class="rounded-lg bg-white/15 px-2.5 py-1 text-xs font-semibold text-white hover:bg-white/25">ดูทั้งหมด</button></div>' +
            '</div>' +
            '<div class="flex flex-wrap items-center justify-between gap-2 border-b border-[#E7D8EF] bg-[#FAF6FB] px-4 py-2 text-xs text-zinc-700"><span><strong class="text-[#2A0F35]">' + esc(state.profile.schoolName) + '</strong> · ครูผู้สอน: ' + esc(state.profile.fullName) + '</span><span>' + esc(state.profile.subjectGroup) + '</span></div>' +
            '<div class="overflow-x-auto p-3"><table class="w-full min-w-[820px] border-collapse text-center text-xs"><thead><tr class="bg-[#742B90] text-white"><th class="w-20 border border-[#5B2072] px-2.5 py-2.5 text-left font-bold whitespace-nowrap">วัน / คาบ</th>' + periodNumsHome.map(function (p) { return '<th class="border border-[#5B2072] px-1.5 py-2 text-center font-semibold"><div class="tabular-nums whitespace-nowrap">' + p + '</div><div class="mt-0.5 font-mono text-[10px] font-normal text-white/85 tabular-nums whitespace-nowrap">' + PERIOD_TIMES[p] + '</div></th>'; }).join('') + '</tr></thead><tbody>' + homeScheduleRows + '</tbody></table></div>' +
            '<div class="border-t border-[#E7D8EF] bg-[#FAF6FB]/60 px-4 py-2 text-[11px] text-zinc-600">หมายเหตุ: ตารางเรียน ทดลองใช้งาน ระหว่างวันที่ 26 - 30 ตุลาคม 2569 (ปรับปรุงแก้ไข ณ วันที่ 24 ต.ค. 69)</div>' +
          '</div>' +
          '<div class="overflow-hidden rounded-2xl border border-[#D5B9E1] bg-white shadow-sm lg:col-span-12">' +
            '<div class="flex items-center justify-between bg-gradient-to-r from-[#742B90] to-[#9A5DAE] px-4 py-3 text-white"><div class="flex items-center gap-2 text-sm font-bold">' + svgIcon('clipboard', 'h-4 w-4 text-[#FDE68A]') + '<span>ภาระงานครู คศ.3 (' + m.totalTeachingHours + ' ชม./สัปดาห์)</span></div><button type="button" data-nav="home-workload" class="rounded-lg bg-white/15 px-2.5 py-1 text-xs font-semibold text-white hover:bg-white/25">ดูทั้งหมด</button></div>' +
            '<div class="grid gap-3 p-3 sm:grid-cols-2">' + (wlHtml || '<div class="py-6 text-center text-xs text-zinc-500">ยังไม่มีข้อมูลภาระงาน</div>') + '</div>' +
          '</div>' +
        '</section>' +
        (photos.length > 0 ? '<section class="overflow-hidden rounded-2xl border border-[#D5B9E1] bg-white shadow-sm"><div class="flex items-center justify-between bg-gradient-to-r from-[#742B90] to-[#9A5DAE] px-4 py-3 text-white"><div class="text-sm font-bold">ภาพกิจกรรมและหลักฐานประกอบการเรียนรู้</div><button type="button" data-open-topic="' + esc(photos[0].topicId) + '" class="rounded-lg bg-white/15 px-2.5 py-1 text-xs font-semibold">เปิดดูหัวข้อ</button></div><div class="grid grid-cols-2 gap-3 p-3 sm:grid-cols-4">' + photos.map(function (p) {
          return '<button type="button" data-open-topic="' + esc(p.topicId) + '" class="group overflow-hidden rounded-xl border border-[#E7D8EF] bg-[#FAF6FB] text-left hover:border-[#814297]"><div class="aspect-[16/10] w-full overflow-hidden bg-zinc-100"><img src="' + esc(p.url) + '" alt="' + esc(p.caption) + '" onerror="this.style.display=\\'none\\'" class="h-full w-full object-cover" /></div><div class="p-2"><div class="truncate text-xs font-bold text-[#2A0F35]">' + esc(p.caption) + '</div><div class="truncate text-[11px] text-[#742B90]">' + esc(p.topicTitle) + '</div></div></button>';
        }).join('') + '</div></section>' : '') +
      '</div>';
    }

    function renderProfileSubNav() {
      var items = [
        { s: 'profile-personal', l: 'ประวัติส่วนตัว' },
        { s: 'profile-career', l: 'ประวัติการทำงาน' },
        { s: 'profile-subjects', l: 'รายวิชาที่สอน' },
        { s: 'home-schedule', l: 'ตารางสอน' },
        { s: 'home-workload', l: 'ภาระงาน' }
      ];
      if (!items.some(function (i) { return i.s === activeSection; })) return '';
      return '<div class="mb-6 rounded-xl border border-zinc-200 bg-zinc-50/80 p-3 flex flex-wrap items-center justify-between gap-3">' +
        '<span class="px-2 text-xs font-bold text-[#742B90]">PROFILE</span>' +
        '<div class="flex flex-wrap gap-1.5">' + items.map(function (i) {
          return '<button type="button" data-nav="' + i.s + '" class="rounded-lg px-3 py-1.5 text-xs font-semibold ' + (activeSection === i.s ? 'bg-[#742B90] text-white' : 'bg-white border border-zinc-200 text-black hover:border-[#742B90]') + '">' + i.l + '</button>';
        }).join('') + '</div>' +
      '</div>';
    }

    function renderProfileView() {
      var p = state.profile || {};
      if (activeSection === 'profile-personal') {
        var av = safeUrl(p.avatarUrl);
        return '<div class="space-y-6">' +
          '<div class="border-b border-zinc-200 pb-4"><div class="text-xs font-semibold text-[#742B90]">PROFILE · ประวัติส่วนตัว</div><h2 class="mt-1 text-2xl font-bold">' + esc(p.fullName) + '</h2><p class="text-sm text-zinc-600">' + esc(p.academicStanding) + ' · ' + esc(p.schoolName) + '</p></div>' +
          '<div class="grid gap-6 lg:grid-cols-3">' +
            '<div class="rounded-xl border border-zinc-200 bg-white p-6 text-center">' +
              (av ? '<img src="' + esc(av) + '" alt="' + esc(p.fullName) + '" onerror="this.style.display=\\'none\\';if(this.nextElementSibling)this.nextElementSibling.style.display=\\'flex\\';" class="mx-auto h-44 w-44 rounded-xl border border-zinc-200 object-cover object-top" /><div style="display:none" class="mx-auto h-32 w-32 items-center justify-center rounded-xl bg-[#F7F1FA] text-[#742B90]">' + svgIcon('user', 'h-12 w-12') + '</div>' : '<div class="mx-auto flex h-32 w-32 items-center justify-center rounded-xl bg-[#F7F1FA] text-[#742B90]">' + svgIcon('user', 'h-12 w-12') + '</div>') +
              '<h3 class="mt-4 text-lg font-bold">' + esc(p.fullName) + '</h3>' +
              '<p class="text-sm font-medium text-[#742B90]">' + esc(p.academicStanding) + '</p>' +
              '<p class="mt-1 text-xs text-zinc-600">' + esc(p.subjectGroup) + '</p>' +
              '<div class="mt-4 space-y-1 border-t border-zinc-100 pt-3 text-left text-xs text-zinc-700"><div>อีเมล: ' + esc(p.email) + '</div><div>โทร: ' + esc(p.phone) + '</div></div>' +
            '</div>' +
            '<div class="rounded-xl border border-zinc-200 bg-white p-6 lg:col-span-2 space-y-5">' +
              '<dl class="grid gap-3 text-sm sm:grid-cols-2">' +
                '<div class="rounded-lg bg-zinc-50 p-3"><dt class="text-xs text-zinc-500">สถานศึกษา</dt><dd class="mt-0.5 font-semibold">' + esc(p.schoolName) + '</dd></div>' +
                '<div class="rounded-lg bg-zinc-50 p-3"><dt class="text-xs text-zinc-500">สังกัด</dt><dd class="mt-0.5 font-semibold">' + esc(p.affiliation) + '</dd></div>' +
                '<div class="rounded-lg bg-zinc-50 p-3"><dt class="text-xs text-zinc-500">ตำแหน่ง</dt><dd class="mt-0.5 font-semibold">' + esc(p.position) + ' · ' + esc(p.academicStanding) + '</dd></div>' +
                '<div class="rounded-lg bg-zinc-50 p-3"><dt class="text-xs text-zinc-500">กลุ่มสาระฯ</dt><dd class="mt-0.5 font-semibold">' + esc(p.subjectGroup) + '</dd></div>' +
              '</dl>' +
              '<div><h4 class="text-sm font-bold text-[#742B90]">ประวัติการศึกษา</h4><ul class="mt-2 list-disc space-y-1 pl-5 text-sm">' + (p.education || []).map(function (e) { return '<li>' + esc(e) + '</li>'; }).join('') + '</ul></div>' +
              '<div class="rounded-lg border border-zinc-200 bg-[#F7F1FA] p-4"><div class="text-xs font-semibold text-[#742B90]">อุดมการณ์ในการสอน</div><p class="mt-1 text-sm font-medium">“' + esc(p.motto) + '”</p></div>' +
            '</div>' +
          '</div>' +
        '</div>';
      }
      if (activeSection === 'profile-career') {
        return '<div class="space-y-4"><h2 class="text-xl font-bold border-b border-zinc-200 pb-3">ประวัติการทำงาน</h2><div class="space-y-3">' +
          (p.careerHistory || []).map(function (c) {
            return '<div class="rounded-xl border border-zinc-200 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"><div><div class="text-xs font-bold text-[#742B90]">' + esc(c.period) + '</div><div class="font-bold text-black">' + esc(c.position) + '</div><div class="text-xs text-zinc-600">' + esc(c.department) + ' · ' + esc(c.school) + '</div></div></div>';
          }).join('') + '</div></div>';
      }
      if (activeSection === 'profile-subjects') {
        return '<div class="space-y-4"><h2 class="text-xl font-bold border-b border-zinc-200 pb-3">รายวิชาที่สอน</h2><div class="overflow-x-auto rounded-xl border border-zinc-200"><table class="w-full text-left text-sm"><thead><tr class="bg-[#742B90] text-xs text-white"><th class="px-4 py-3">รหัสวิชา</th><th class="px-4 py-3">ชื่อรายวิชา</th><th class="px-4 py-3">ระดับชั้น</th><th class="px-4 py-3 text-right">ชม./สัปดาห์</th><th class="px-4 py-3">ภาคเรียน</th></tr></thead><tbody class="divide-y divide-zinc-100">' +
          (p.taughtSubjects || []).map(function (s) {
            return '<tr><td class="px-4 py-3 font-mono font-bold text-[#742B90]">' + esc(s.code) + '</td><td class="px-4 py-3 font-medium">' + esc(s.name) + '</td><td class="px-4 py-3">' + esc(s.gradeLevel) + '</td><td class="px-4 py-3 text-right tabular-nums">' + esc(s.hoursPerWeek) + '</td><td class="px-4 py-3 text-xs text-zinc-600">' + esc(s.semester) + '</td></tr>';
          }).join('') + '</tbody></table></div></div>';
      }
      if (activeSection === 'home-schedule') {
        var periodNums = [0, 1, 2, 3, 4, 5, 6, 7, 8];
        var refUrl = safeUrl(state.scheduleReferenceUrl);
        var refCard = refUrl
          ? '<div class="rounded-xl border border-zinc-200 bg-white p-4"><div class="mb-2 text-xs font-semibold text-black">ภาพตารางสอนต้นฉบับ (ภาคเรียนที่ 2 ปีการศึกษา 2569)</div><img src="' + esc(refUrl) + '" alt="ตารางสอน ภาคเรียนที่ 2 ปีการศึกษา 2569" onerror="this.parentElement.style.display=\\'none\\'" class="max-h-[420px] w-full rounded-lg border border-zinc-200 object-contain bg-zinc-50" /></div>'
          : '';
        var rows = DAYS.map(function (day) {
          var cells = periodNums.map(function (per) {
            var sl = (state.schedule || []).find(function (s) { return s.day === day && Number(s.period) === per; });
            if (!sl) return '<td class="border border-zinc-200 p-2 text-center text-xs text-zinc-400">—</td>';
            return '<td class="border border-zinc-200 p-2 align-top ' + (sl.isActivity ? 'bg-[#F7F1FA]' : 'bg-white') + '"><div class="text-xs font-bold text-[#742B90]">' + esc(sl.subjectCode) + '</div><div class="text-[11px] font-medium text-black">' + esc(sl.subjectName) + '</div><div class="text-[10px] text-zinc-500">' + esc(sl.classroom) + (sl.room ? ' · ' + esc(sl.room) : '') + '</div></td>';
          }).join('');
          return '<tr><th class="border border-zinc-200 bg-zinc-50 px-3 py-2 text-left text-xs font-bold text-[#742B90] whitespace-nowrap">' + esc(day) + '</th>' + cells + '</tr>';
        }).join('');
        return '<div class="space-y-4"><div class="border-b border-zinc-200 pb-3"><div class="text-xs font-semibold text-[#742B90]">' + esc(p.subjectGroup) + ' · จำนวนคาบสอน 17 คาบ</div><h2 class="mt-1 text-xl font-bold">ตารางสอนภาคเรียนที่ 2 ปีการศึกษา 2569</h2></div>' + refCard + '<div class="overflow-x-auto rounded-xl border border-zinc-200"><table class="w-full min-w-[980px] border-collapse text-xs"><thead><tr class="bg-[#742B90] text-white"><th class="border border-purple-800 px-3 py-2.5 text-left whitespace-nowrap">วัน / คาบ</th>' + periodNums.map(function (per) { return '<th class="border border-purple-800 px-2 py-2.5 text-center whitespace-nowrap">' + per + '<div class="font-normal text-[10px] text-white/80">' + PERIOD_TIMES[per] + '</div></th>'; }).join('') + '</tr></thead><tbody>' + rows + '</tbody></table></div><p class="text-xs text-zinc-600">หมายเหตุ: ตารางเรียน ทดลองใช้งาน ระหว่างวันที่ 26 - 30 ตุลาคม 2569 (ปรับปรุงแก้ไข ณ วันที่ 24 ต.ค. 69)</p></div>';
      }
      // home-workload
      var totalH = (state.workload || []).reduce(function (s, w) { return s + (Number(w.hoursPerWeek) || 0); }, 0);
      return '<div class="space-y-4"><div class="flex items-center justify-between border-b border-zinc-200 pb-3"><h2 class="text-xl font-bold">ภาระงานครู คศ.3</h2><span class="rounded-lg bg-[#F7F1FA] px-3 py-1.5 text-xs font-bold text-[#742B90] tabular-nums">รวม ' + totalH + ' ชม./สัปดาห์</span></div><div class="overflow-x-auto rounded-xl border border-zinc-200"><table class="w-full text-left text-sm"><thead><tr class="bg-[#742B90] text-xs text-white"><th class="px-4 py-3">หมวดภาระงาน</th><th class="px-4 py-3">รายละเอียดงาน</th><th class="px-4 py-3 text-right">ชม./สัปดาห์</th></tr></thead><tbody class="divide-y divide-zinc-100">' +
        (state.workload || []).map(function (w) {
          return '<tr><td class="px-4 py-3 font-semibold text-[#742B90]">' + esc(w.category) + '</td><td class="px-4 py-3"><div class="font-bold text-black">' + esc(w.taskTitle) + '</div><div class="text-xs text-zinc-600">' + esc(w.detail) + '</div></td><td class="px-4 py-3 text-right font-mono font-bold tabular-nums">' + esc(w.hoursPerWeek) + '</td></tr>';
        }).join('') + '</tbody></table></div></div>';
    }

    function renderTopicView() {
      var topic = (state.topics || []).find(function (t) { return t.id === activeTopicId; }) || (state.topics || [])[0];
      if (!topic) return '<div class="p-8 text-center text-sm text-zinc-500">ไม่พบข้อมูลหัวข้อ KM</div>';

      if (isAdminUnlocked && editingTopic) {
        return '<form id="pure-topic-edit-form" class="space-y-5 rounded-xl border border-[#742B90]/30 bg-[#FAF6FB] p-6">' +
          '<div class="flex items-center justify-between border-b border-[#D5B9E1] pb-3"><h2 class="text-lg font-bold text-[#742B90]">แก้ไขหัวข้อ: ' + esc(topic.menuTitle) + '</h2><button type="button" id="cancel-topic-edit" class="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs font-semibold">ยกเลิก</button></div>' +
          '<div class="grid gap-4 sm:grid-cols-2">' +
            '<div><label class="block text-xs font-semibold">ชื่อหัวข้อ / เมนู</label><input id="ed-title" type="text" value="' + esc(topic.menuTitle) + '" class="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm" required /></div>' +
            '<div><label class="block text-xs font-semibold">สถานะ</label><select id="ed-status" class="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm"><option value="ครบถ้วน" ' + (topic.status === 'ครบถ้วน' ? 'selected' : '') + '>ครบถ้วน</option><option value="กำลังดำเนินการ" ' + (topic.status === 'กำลังดำเนินการ' ? 'selected' : '') + '>กำลังดำเนินการ</option><option value="รอตรวจสอบ" ' + (topic.status === 'รอตรวจสอบ' ? 'selected' : '') + '>รอตรวจสอบ</option></select></div>' +
          '</div>' +
          '<div><label class="block text-xs font-semibold">คำอธิบายหัวข้อ</label><textarea id="ed-desc" rows="3" class="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm">' + esc(topic.description) + '</textarea></div>' +
          '<div><label class="block text-xs font-semibold">วัตถุประสงค์ (บรรทัดละ 1 ข้อ)</label><textarea id="ed-obj" rows="3" class="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm">' + esc((topic.objectives || []).join('\\n')) + '</textarea></div>' +
          '<div><label class="block text-xs font-semibold">ผลลัพธ์ที่เกิดกับผู้เรียน</label><textarea id="ed-out" rows="2" class="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm">' + esc(topic.studentOutcomes) + '</textarea></div>' +
          '<div class="grid gap-4 sm:grid-cols-2"><div><label class="block text-xs font-semibold">การสะท้อนผล</label><textarea id="ed-ref" rows="2" class="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm">' + esc(topic.reflection) + '</textarea></div><div><label class="block text-xs font-semibold">แนวทางพัฒนาต่อยอด</label><textarea id="ed-next" rows="2" class="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm">' + esc(topic.nextSteps) + '</textarea></div></div>' +
          '<div class="flex justify-end gap-2"><button type="submit" class="inline-flex items-center gap-1.5 rounded-lg bg-[#742B90] px-5 py-2 text-xs font-semibold text-white hover:bg-[#581E6E]">' + svgIcon('save', 'h-4 w-4') + '<span>บันทึกและส่งขึ้น Google Sheets</span></button></div>' +
        '</form>';
      }

      var evTable = (topic.evidenceRows || []).length === 0
        ? '<div class="p-6 text-center text-xs text-zinc-500">ยังไม่มีรายการหลักฐานในหมวดนี้</div>'
        : '<div class="overflow-x-auto"><table class="w-full text-left text-sm"><thead><tr class="border-b border-zinc-200 bg-zinc-50 text-xs font-semibold text-zinc-700"><th class="px-4 py-3 text-center">ที่</th><th class="px-4 py-3">รายการหลักฐาน / เอกสาร</th><th class="px-4 py-3">ประเภท</th><th class="px-4 py-3">วันที่</th><th class="px-4 py-3">สถานะ</th><th class="px-4 py-3 text-right">เชื่อมโยง</th></tr></thead><tbody class="divide-y divide-zinc-100">' +
          topic.evidenceRows.map(function (ev, idx) {
            var href = safeUrl(ev.linkUrl);
            return '<tr class="hover:bg-zinc-50"><td class="px-4 py-3 text-center font-mono text-xs text-zinc-500">' + (idx + 1) + '</td><td class="px-4 py-3"><div class="font-semibold">' + esc(ev.title) + '</div>' + (ev.note ? '<div class="text-xs text-zinc-500">' + esc(ev.note) + '</div>' : '') + '</td><td class="px-4 py-3 text-xs">' + esc(ev.fileType) + '</td><td class="px-4 py-3 font-mono text-xs">' + esc(ev.recordedDate) + '</td><td class="px-4 py-3 text-xs">' + esc(ev.status) + '</td><td class="px-4 py-3 text-right">' + (href ? '<a href="' + esc(href) + '" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1 text-xs font-semibold text-[#742B90] hover:underline">เปิดไฟล์ ' + svgIcon('ext', 'h-3 w-3') + '</a>' : '—') + '</td></tr>';
          }).join('') + '</tbody></table></div>';

      var ws = topic.workspaceLinks || {};
      var wsLinks = [
        { label: 'Google Drive', url: safeUrl(ws.driveFolderUrl) },
        { label: 'Google Sheets', url: safeUrl(ws.sheetsUrl) },
        { label: 'Google Docs', url: safeUrl(ws.docsUrl) },
        { label: 'Google Slides', url: safeUrl(ws.slidesUrl) },
        { label: 'Canva', url: safeUrl(ws.canvaUrl) }
      ].filter(function (l) { return !!l.url; });

      var attsHtml = (topic.attachments || []).length === 0 ? '' : '<section class="rounded-xl border border-zinc-200 bg-white p-6 space-y-4"><h3 class="text-base font-bold text-[#742B90]">03. ภาพกิจกรรมที่เกี่ยวข้องกับ' + esc(topic.menuTitle) + '</h3><div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">' +
        topic.attachments.map(function (att) {
          var u = safeUrl(att.url);
          var emb = safeUrl(att.embedUrl || att.url);
          if (att.kind === 'canva' && emb) {
            return '<div class="overflow-hidden rounded-lg border border-zinc-200"><iframe src="' + esc(emb) + '" class="aspect-[4/3] w-full border-0" loading="lazy" allowfullscreen></iframe><div class="p-3 text-xs font-bold">' + esc(att.name) + '</div></div>';
          }
          if (att.kind === 'image' && u) {
            return '<button type="button" data-lightbox-url="' + esc(u) + '" data-lightbox-name="' + esc(att.name) + '" class="overflow-hidden rounded-lg border border-zinc-200 text-left hover:border-[#742B90]"><img src="' + esc(u) + '" alt="' + esc(att.name) + '" onerror="this.style.display=\\'none\\'" class="aspect-[4/3] w-full object-cover bg-zinc-100" /><div class="p-3"><div class="truncate text-xs font-bold">' + esc(att.name) + '</div><div class="truncate text-[11px] text-zinc-500">' + esc(att.caption || '') + '</div></div></button>';
          }
          return '<div class="rounded-lg border border-zinc-200 bg-[#F7F1FA] p-4 flex flex-col items-center justify-center text-center"><div class="text-xs font-bold">' + esc(att.name) + '</div>' + (u ? '<a href="' + esc(u) + '" target="_blank" rel="noopener noreferrer" class="mt-2 text-xs font-semibold text-[#742B90] hover:underline">เปิดไฟล์</a>' : '') + '</div>';
        }).join('') + '</div></section>';

      return '<article class="space-y-6">' +
        '<header class="overflow-hidden rounded-xl border border-zinc-200 bg-[#742B90] px-6 py-6 text-white">' +
          '<div class="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">' +
            '<div>' +
              '<div class="text-xs text-white/85">' + esc(topic.domainTitle) + ' · ' + esc(topic.indicatorCode) + '</div>' +
              '<h2 class="mt-1 text-2xl font-bold sm:text-3xl">' + esc(topic.menuTitle) + '</h2>' +
              '<div class="mt-2 text-xs text-white/90">ผู้รับผิดชอบ: ' + esc(state.profile.fullName) + ' · ปีการศึกษา ' + esc(topic.academicYear) + ' · สถานะ: ' + esc(topic.status) + '</div>' +
            '</div>' +
            (isAdminUnlocked ? '<button type="button" id="start-topic-edit" class="inline-flex items-center gap-1.5 rounded-lg bg-white px-4 py-2 text-xs font-bold text-[#742B90] hover:bg-zinc-100 shrink-0">' + svgIcon('edit', 'h-3.5 w-3.5') + '<span>แก้ไขข้อมูล</span></button>' : '') +
          '</div>' +
        '</header>' +
        '<section class="rounded-xl border border-zinc-200 bg-white p-6">' +
          '<h3 class="text-base font-bold text-[#742B90]">01. คำอธิบายและวัตถุประสงค์</h3>' +
          '<p class="mt-2 text-sm leading-relaxed text-zinc-800">' + esc(topic.description) + '</p>' +
          '<ol class="mt-3 list-decimal space-y-1.5 pl-5 text-sm text-zinc-800">' + (topic.objectives || []).map(function (o) { return '<li>' + esc(o) + '</li>'; }).join('') + '</ol>' +
        '</section>' +
        '<section class="overflow-hidden rounded-xl border border-zinc-200 bg-white">' +
          '<div class="border-b border-zinc-200 px-6 py-4 flex items-center justify-between"><h3 class="text-base font-bold text-[#742B90]">02. รายการเอกสาร' + esc(topic.menuTitle) + '</h3><span class="text-xs font-semibold text-zinc-500">' + (topic.evidenceRows || []).length + ' รายการ</span></div>' +
          evTable +
        '</section>' +
        attsHtml +
        (wsLinks.length > 0 ? '<section class="rounded-xl border border-zinc-200 bg-white p-6"><h3 class="text-base font-bold text-[#742B90]">04. ลิงก์คลังเอกสาร Google Workspace</h3><div class="mt-3 flex flex-wrap gap-2">' + wsLinks.map(function (l) {
          return '<a href="' + esc(l.url) + '" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1.5 rounded-lg border border-[#D5B9E1] bg-[#FAF6FB] px-3.5 py-2 text-xs font-semibold text-[#742B90] hover:bg-[#F4ECF7]">' + esc(l.label) + ' ' + svgIcon('ext', 'h-3.5 w-3.5') + '</a>';
        }).join('') + '</div></section>' : '') +
        '<section class="rounded-xl border border-zinc-200 bg-white p-6 space-y-4">' +
          '<h3 class="text-base font-bold text-[#742B90]">05. ผลลัพธ์ที่เกิดกับผู้เรียนและการสะท้อนผล</h3>' +
          '<p class="text-sm text-zinc-800">' + esc(topic.studentOutcomes) + '</p>' +
          ((topic.studentMetrics || []).length > 0 ? '<div class="grid gap-3 sm:grid-cols-3">' + topic.studentMetrics.map(function (m) {
            return '<div class="rounded-lg border border-zinc-200 bg-[#F7F1FA] px-4 py-3"><div class="text-xs text-zinc-600">' + esc(m.label) + '</div><div class="mt-1 text-xl font-bold text-[#742B90]">' + esc(m.value) + '</div></div>';
          }).join('') + '</div>' : '') +
          '<div class="grid gap-4 pt-2 sm:grid-cols-2"><div class="rounded-lg bg-emerald-50 p-4 text-xs"><div class="font-bold text-emerald-800">จุดเด่นและความสำเร็จ</div><p class="mt-1 text-zinc-800">' + esc(topic.reflection) + '</p></div><div class="rounded-lg bg-[#F7F1FA] p-4 text-xs"><div class="font-bold text-[#742B90]">แนวทางพัฒนาต่อยอด</div><p class="mt-1 text-zinc-800">' + esc(topic.nextSteps) + '</p></div></div>' +
        '</section>' +
      '</article>';
    }

    function renderModals() {
      var host = document.getElementById('modal-root');
      if (!host) return;
      if (lightboxAttachment) {
        host.innerHTML = '<div id="lb-overlay" class="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4"><div class="max-w-3xl w-full overflow-hidden rounded-xl bg-white"><div class="flex items-center justify-between border-b px-4 py-3"><span class="text-sm font-bold">' + esc(lightboxAttachment.name) + '</span><button type="button" id="lb-close" class="rounded p-1 hover:bg-zinc-100">' + svgIcon('x', 'h-5 w-5') + '</button></div><img src="' + esc(lightboxAttachment.url) + '" class="max-h-[75vh] w-full object-contain bg-zinc-950" /></div></div>';
        document.getElementById('lb-close').onclick = function () { lightboxAttachment = null; renderModals(); };
        document.getElementById('lb-overlay').onclick = function (e) { if (e.target.id === 'lb-overlay') { lightboxAttachment = null; renderModals(); } };
        return;
      }
      if (showUnlockModal) {
        host.innerHTML = '<div id="unlock-overlay" class="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"><div class="w-full max-w-md rounded-2xl border bg-white p-6 shadow-2xl space-y-4">' +
          '<div class="flex items-center justify-between"><h3 class="text-base font-bold text-[#742B90]">เข้าสู่โหมดผู้ดูแลระบบ (Google Sheets)</h3><button type="button" id="unlock-close">' + svgIcon('x', 'h-4 w-4') + '</button></div>' +
          '<p class="text-xs text-zinc-600">กรอกรหัสผ่าน KM_WRITE_PASSWORD ที่ตั้งไว้ใน Google Apps Script เพื่อแก้ไขข้อมูลและซิงค์ขึ้น Google Sheets</p>' +
          (unlockError ? '<div class="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">' + esc(unlockError) + '</div>' : '') +
          '<form id="unlock-form" class="space-y-3"><input id="unlock-pw-input" type="password" required placeholder="รหัสผ่าน Apps Script" class="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm" />' +
          '<div class="flex justify-end gap-2"><button type="button" id="unlock-cancel" class="rounded-lg border px-3 py-2 text-xs font-semibold">ยกเลิก</button><button type="submit" class="rounded-lg bg-[#742B90] px-4 py-2 text-xs font-semibold text-white">ยืนยันปลดล็อก</button></div></form>' +
        '</div></div>';
        document.getElementById('unlock-close').onclick = document.getElementById('unlock-cancel').onclick = function () { showUnlockModal = false; renderModals(); };
        document.getElementById('unlock-form').onsubmit = function (e) {
          e.preventDefault();
          var pw = document.getElementById('unlock-pw-input').value.trim();
          if (!pw) return;
          if (!APPS_SCRIPT_URL && !(window.google && window.google.script)) {
            unlockError = 'หน้านี้ไม่ได้เชื่อมต่อ Apps Script URL สำหรับแก้ไขข้อมูล';
            renderModals();
            return;
          }
          if (APPS_SCRIPT_URL) {
            fetch(APPS_SCRIPT_URL, {
              method: 'POST',
              headers: { 'Content-Type': 'text/plain;charset=utf-8' },
              body: JSON.stringify({ action: 'verifyPassword', payload: { password: pw } })
            }).then(function (r) { return r.json(); }).then(function (res) {
              if (!res || res.ok === false) {
                unlockError = (res && res.error) || 'รหัสผ่านไม่ถูกต้อง';
                renderModals();
                return;
              }
              writePassword = pw;
              isAdminUnlocked = true;
              showUnlockModal = false;
              unlockError = '';
              showToast('ปลดล็อกโหมดแก้ไขข้อมูลแล้ว');
              renderAll();
            }).catch(function () {
              unlockError = 'ไม่สามารถตรวจสอบรหัสผ่านกับ Google Apps Script ได้';
              renderModals();
            });
          } else {
            writePassword = pw;
            isAdminUnlocked = true;
            showUnlockModal = false;
            renderAll();
          }
        };
        return;
      }
      host.innerHTML = '';
    }

    function renderAll() {
      renderHeader();
      var sbHtml = buildSidebarHtml();
      var deskSb = document.getElementById('desktop-sidebar-scroll');
      if (deskSb) deskSb.innerHTML = sbHtml;
      var mobDrawer = document.getElementById('mobile-drawer');
      var mobHost = document.getElementById('mobile-sidebar-host');
      if (mobDrawer && mobHost) {
        if (mobileMenuOpen) {
          mobDrawer.classList.remove('hidden'); mobDrawer.classList.add('flex');
          mobHost.innerHTML = sbHtml;
        } else {
          mobDrawer.classList.add('hidden'); mobDrawer.classList.remove('flex');
          mobHost.innerHTML = '';
        }
      }

      var main = document.getElementById('main-viewport');
      if (main) {
        var content = '';
        if (activeSection === 'home') content = renderHomeView();
        else if (activeSection === 'topic-view') content = renderTopicView();
        else content = renderProfileView();
        main.innerHTML = renderProfileSubNav() + content;
      }

      var foot = document.getElementById('app-footer');
      if (foot) {
        foot.innerHTML = '<div class="mx-auto flex max-w-[1440px] flex-col justify-between gap-2 sm:flex-row sm:items-center">' +
          '<span>ระบบจัดการความรู้ (KM) ครู คศ.3 · ' + esc(state.profile.fullName) + ' · ' + esc(state.profile.schoolName) + '</span>' +
          '<span>ฐานข้อมูล: ' + esc(syncStatus.source) + (syncStatus.lastSynced ? ' (' + esc(syncStatus.lastSynced) + ')' : '') + '</span>' +
        '</div>';
      }

      bindDynamicEvents();
      renderModals();
    }

    function bindDynamicEvents() {
      document.querySelectorAll('[data-nav]').forEach(function (el) {
        el.onclick = function () {
          activeSection = el.getAttribute('data-nav') || 'home';
          editingTopic = false;
          mobileMenuOpen = false;
          renderAll();
          window.scrollTo(0, 0);
        };
      });
      document.querySelectorAll('[data-open-topic]').forEach(function (el) {
        el.onclick = function () {
          var tid = el.getAttribute('data-open-topic');
          if (tid) {
            activeTopicId = tid;
            activeSection = 'topic-view';
            editingTopic = false;
            mobileMenuOpen = false;
            renderAll();
            window.scrollTo(0, 0);
          }
        };
      });
      document.querySelectorAll('[data-group-toggle]').forEach(function (el) {
        el.onclick = function () {
          var gid = el.getAttribute('data-group-toggle');
          if (gid) { collapsedGroups[gid] = !collapsedGroups[gid]; renderAll(); }
        };
      });
      document.querySelectorAll('[data-lightbox-url]').forEach(function (el) {
        el.onclick = function () {
          lightboxAttachment = { url: el.getAttribute('data-lightbox-url'), name: el.getAttribute('data-lightbox-name') || 'ภาพหลักฐาน' };
          renderModals();
        };
      });
      var mobToggle = document.getElementById('mobile-menu-toggle');
      if (mobToggle) mobToggle.onclick = function () { mobileMenuOpen = !mobileMenuOpen; renderAll(); };
      var mobBack = document.getElementById('mobile-drawer-backdrop');
      if (mobBack) mobBack.onclick = function () { mobileMenuOpen = false; renderAll(); };
      var syncBtn = document.getElementById('hdr-sync-btn');
      if (syncBtn) syncBtn.onclick = function () { pullFromGoogleSheetsLive(false); };
      var unlockBtn = document.getElementById('hdr-unlock-btn');
      if (unlockBtn) unlockBtn.onclick = function () { showUnlockModal = true; unlockError = ''; renderModals(); };
      var lockBtn = document.getElementById('hdr-lock-btn');
      if (lockBtn) lockBtn.onclick = function () { isAdminUnlocked = false; writePassword = ''; editingTopic = false; renderAll(); showToast('ล็อกเป็นโหมดอ่านอย่างเดียวแล้ว'); };

      var startEdit = document.getElementById('start-topic-edit');
      if (startEdit) startEdit.onclick = function () { editingTopic = true; renderAll(); };
      var cancelEdit = document.getElementById('cancel-topic-edit');
      if (cancelEdit) cancelEdit.onclick = function () { editingTopic = false; renderAll(); };

      var editForm = document.getElementById('pure-topic-edit-form');
      if (editForm) {
        editForm.onsubmit = function (e) {
          e.preventDefault();
          var topic = (state.topics || []).find(function (t) { return t.id === activeTopicId; });
          if (!topic) return;
          topic.menuTitle = document.getElementById('ed-title').value.trim() || topic.menuTitle;
          topic.status = document.getElementById('ed-status').value;
          topic.description = document.getElementById('ed-desc').value;
          topic.objectives = document.getElementById('ed-obj').value.split('\\n').map(function (s) { return s.trim(); }).filter(Boolean);
          topic.studentOutcomes = document.getElementById('ed-out').value;
          topic.reflection = document.getElementById('ed-ref').value;
          topic.nextSteps = document.getElementById('ed-next').value;
          topic.updatedAt = new Date().toISOString().slice(0, 10);
          persistLocal();
          editingTopic = false;
          renderAll();
          pushToGoogleSheetsLive()
            .then(function () { showToast('บันทึกและซิงค์ขึ้น Google Sheets เรียบร้อยแล้ว'); renderAll(); })
            .catch(function (err) { showToast('บันทึกในเครื่องแล้ว (' + err.message + ')'); });
        };
      }
    }

    renderAll();
    pullFromGoogleSheetsLive(true);
  })();
  </script>
</body>
</html>`;
}
