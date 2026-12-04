import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { INITIAL_KM_STATE } from '../data/seedData';
import {
  buildXlsxSheetData,
  computeDashboardMetrics,
  filterTopics,
  fromGoogleSheetsRows,
  fromRelationalDatabaseTables,
  generateAppsScriptCode,
  generateCategoryIdFromTitle,
  generateMenuIdFromTitle,
  normalizeCanvaUrls,
  toGoogleSheetsRows,
  toRelationalDatabaseTables,
  validateAppsScriptUrl,
  validateKmTopic,
} from './kmLogic';
import { generatePureHtmlGoogleSitesPage } from './pureHtmlExport';

test('computeDashboardMetrics calculates 12 menus across 4 domains accurately and scales with dynamic categories', () => {
  const metrics = computeDashboardMetrics(INITIAL_KM_STATE);
  assert.equal(metrics.totalMenus, 12);
  assert.equal(metrics.domainStats.length, 4);
  assert.equal(metrics.domainStats[0].title, 'การจัดการเรียนรู้');
  assert.equal(metrics.domainStats[0].menuCount, 4);
  assert.equal(metrics.domainStats[1].title, 'การพัฒนาผู้เรียน');
  assert.equal(metrics.domainStats[1].menuCount, 3);
  assert.equal(metrics.domainStats[2].title, 'การพัฒนาวิชาชีพครู');
  assert.equal(metrics.domainStats[2].menuCount, 3);
  assert.equal(metrics.domainStats[3].title, 'ระบบสนับสนุนและดูแลผู้เรียน');
  assert.equal(metrics.domainStats[3].menuCount, 2);
  assert.equal(metrics.totalTeachingHours, 30);
  assert.ok(metrics.totalEvidenceRows >= 15);

  const withExtraCategory = {
    ...INITIAL_KM_STATE,
    categories: [
      ...INITIAL_KM_STATE.categories,
      { id: 'cat5', title: 'ด้านที่ 5 นวัตกรรม', indicatorsLabel: '2 ตัวชี้วัด', sortOrder: 5 },
    ],
  };
  const updatedMetrics = computeDashboardMetrics(withExtraCategory);
  assert.equal(updatedMetrics.domainStats.length, 5);
  assert.equal(updatedMetrics.domainStats[4].title, 'ด้านที่ 5 นวัตกรรม');
  assert.equal(updatedMetrics.domainStats[4].menuCount, 0);
});

test('filterTopics filters by domain and search query (including menu_id)', () => {
  const plcOnly = filterTopics(INITIAL_KM_STATE.topics, 'domain3', 'PLC');
  assert.equal(plcOnly.length, 1);
  assert.equal(plcOnly[0].menuTitle, 'PLC');

  const byId = filterTopics(INITIAL_KM_STATE.topics, 'all', 'd1-lesson-plan');
  assert.equal(byId.length, 1);
  assert.equal(byId[0].menuTitle, 'แผนการสอน');

  const d1All = filterTopics(INITIAL_KM_STATE.topics, 'domain1', '');
  assert.deepEqual(
    d1All.map((t) => t.menuTitle),
    ['แผนการสอน', 'นิเทศการสอน', 'วิจัยในชั้นเรียน', 'สื่อการสอน']
  );

  const d2All = filterTopics(INITIAL_KM_STATE.topics, 'domain2', '');
  assert.deepEqual(
    d2All.map((t) => t.menuTitle),
    ['ผลงานนักเรียน', 'คุณลักษณะอันพึงประสงค์', 'กิจกรรมเสริมสร้างสมรรถนะผู้เรียน']
  );

  const d3All = filterTopics(INITIAL_KM_STATE.topics, 'domain3', '');
  assert.deepEqual(
    d3All.map((t) => t.menuTitle),
    ['PA', 'PLC', 'T-SAR']
  );

  const d4All = filterTopics(INITIAL_KM_STATE.topics, 'domain4', '');
  assert.deepEqual(
    d4All.map((t) => t.menuTitle),
    ['รายงานการใช้หลักสูตร', 'ดูแลช่วยเหลือนักเรียน']
  );
});

test('validateKmTopic rejects missing required fields without silent fallback', () => {
  const validResult = validateKmTopic(INITIAL_KM_STATE.topics[0]);
  assert.equal(validResult.valid, true);

  const invalid = {
    ...INITIAL_KM_STATE.topics[0],
    id: '   ',
    menuTitle: '   ',
    academicYear: '',
    objectives: [''],
  };
  const invalidResult = validateKmTopic(invalid);
  assert.equal(invalidResult.valid, false);
  assert.ok(invalidResult.errors.id);
  assert.ok(invalidResult.errors.menuTitle);
  assert.ok(invalidResult.errors.academicYear);
  assert.ok(invalidResult.errors.objectives);
});

test('generateMenuIdFromTitle & generateCategoryIdFromTitle derive clean unique IDs from Thai/English names', () => {
  assert.equal(
    generateMenuIdFromTitle('คลังสื่อ AI เพื่อการเรียนรู้'),
    'คลังสื่อ-ai-เพื่อการเรียนรู้'
  );
  assert.equal(
    generateMenuIdFromTitle('  จัดการเรียนรู้ (Active Learning)!  '),
    'จัดการเรียนรู้-active-learning'
  );
  assert.equal(
    generateMenuIdFromTitle('จัดการเรียนรู้', ['จัดการเรียนรู้']),
    'จัดการเรียนรู้-2'
  );
  assert.equal(
    generateMenuIdFromTitle('จัดการเรียนรู้', ['จัดการเรียนรู้', 'จัดการเรียนรู้-2']),
    'จัดการเรียนรู้-3'
  );
  assert.equal(generateMenuIdFromTitle('***'), 'menu');
  assert.equal(generateCategoryIdFromTitle('***'), 'cat');
});

test('toRelationalDatabaseTables and fromRelationalDatabaseTables round-trip all 6 sheets by menu_id', () => {
  const newMenuId = generateMenuIdFromTitle('คลังนวัตกรรม AI');
  const customState = {
    ...INITIAL_KM_STATE,
    categories: [
      ...INITIAL_KM_STATE.categories,
      { id: 'ด้านที่-4-นวัตกรรม', title: 'ด้านที่ 4 นวัตกรรม', indicatorsLabel: '2 ตัวชี้วัด', sortOrder: 4 },
    ],
    topics: [
      ...INITIAL_KM_STATE.topics,
      {
        ...INITIAL_KM_STATE.topics[0],
        id: newMenuId,
        domainId: 'ด้านที่-4-นวัตกรรม',
        domainTitle: 'ด้านที่ 4 นวัตกรรม',
        indicatorCountLabel: '2 ตัวชี้วัด',
        menuTitle: 'คลังนวัตกรรม AI',
        description: 'เนื้อหาที่เชื่อมด้วย menu_id จากชื่อเมนู',
        evidenceRows: [
          {
            id: 'ev-custom-1',
            title: 'เอกสารออกแบบระบบ AI',
            fileType: 'Canva' as const,
            recordedDate: '2026-08-01',
            linkUrl: 'https://www.canva.com/design/DAGAbc12345/view',
            status: 'ครบถ้วน' as const,
            note: 'หลักฐานใหม่',
          },
        ],
      },
    ],
  };

  const tables = toRelationalDatabaseTables(customState);
  assert.equal(tables.Categories.length, 6);
  assert.equal(tables.Menus.length, 14);
  assert.equal(tables.Menu_Content.length, 14);
  assert.ok(tables.Evidence_Items.some((r) => r[1] === newMenuId && r[3] === 'เอกสารออกแบบระบบ AI'));

  const restored = fromRelationalDatabaseTables(tables, INITIAL_KM_STATE);
  assert.equal(restored.categories.length, 5);
  assert.equal(restored.topics.length, 13);
  const foundNew = restored.topics.find((t) => t.id === newMenuId);
  assert.ok(foundNew);
  assert.equal(foundNew.domainId, 'ด้านที่-4-นวัตกรรม');
  assert.equal(foundNew.description, 'เนื้อหาที่เชื่อมด้วย menu_id จากชื่อเมนู');
  assert.equal(foundNew.evidenceRows.length, 1);
  assert.equal(foundNew.evidenceRows[0].fileType, 'Canva');
});

test('toGoogleSheetsRows and fromGoogleSheetsRows round-trip KM topics losslessly', () => {
  const rows = toGoogleSheetsRows(INITIAL_KM_STATE);
  assert.equal(rows.length, INITIAL_KM_STATE.topics.length + 1);
  rows[1][4] = 'จัดการเรียนรู้เชิงรุก (อัปเดตจาก Sheets)';
  const restored = fromGoogleSheetsRows(
    rows,
    INITIAL_KM_STATE.topics,
    INITIAL_KM_STATE.categories
  );
  assert.equal(restored.length, INITIAL_KM_STATE.topics.length);
  assert.equal(restored[0].menuTitle, 'จัดการเรียนรู้เชิงรุก (อัปเดตจาก Sheets)');
  assert.equal(restored[0].evidenceRows.length, INITIAL_KM_STATE.topics[0].evidenceRows.length);
});

test('buildXlsxSheetData produces expected relational structures', () => {
  const sheets = buildXlsxSheetData(INITIAL_KM_STATE);
  assert.equal(sheets.categoryRows.length, 4);
  assert.equal(sheets.menuRows.length, 12);
  assert.equal(sheets.menuContentRows.length, 12);
  assert.ok(sheets.scheduleRows.length >= 15);
});

test('normalizeCanvaUrls validates and converts Canva design URLs to view and embed URLs', () => {
  const empty = normalizeCanvaUrls('   ');
  assert.equal(empty.valid, false);
  assert.ok(empty.error);

  const nonCanva = normalizeCanvaUrls('https://example.com/design/123');
  assert.equal(nonCanva.valid, false);
  assert.ok(nonCanva.error);

  const editLink = normalizeCanvaUrls('https://www.canva.com/design/DAGAbc12345/xyzToken/edit');
  assert.equal(editLink.valid, true);
  assert.equal(editLink.viewUrl, 'https://www.canva.com/design/DAGAbc12345/xyzToken/view');
  assert.equal(editLink.embedUrl, 'https://www.canva.com/design/DAGAbc12345/xyzToken/view?embed');

  const siteLink = normalizeCanvaUrls('https://patchara-km.my.canva.site/portfolio');
  assert.equal(siteLink.valid, true);
  assert.equal(siteLink.viewUrl, 'https://patchara-km.my.canva.site/portfolio');
});

test('validateAppsScriptUrl enforces https script.google.com macros endpoints and generateAppsScriptCode embeds Google Sites & password support', () => {
  assert.equal(validateAppsScriptUrl('').valid, false);
  assert.equal(validateAppsScriptUrl('http://script.google.com/macros/s/abc/exec').valid, false);
  assert.equal(validateAppsScriptUrl('https://evil.example.com/macros/s/abc/exec').valid, false);
  assert.equal(validateAppsScriptUrl('https://script.google.com/home').valid, false);

  const okExec = validateAppsScriptUrl('  https://script.google.com/macros/s/AKfycb123/exec  ');
  assert.equal(okExec.valid, true);
  assert.equal(okExec.url, 'https://script.google.com/macros/s/AKfycb123/exec');

  const code = generateAppsScriptCode('1EwXiDGvnreoiY2iqnNJMNoKOO6fPT6OQFgHp3haDnWU');
  assert.ok(code.includes('1EwXiDGvnreoiY2iqnNJMNoKOO6fPT6OQFgHp3haDnWU'));
  assert.ok(code.includes('pushDatabase'));
  assert.ok(code.includes('pullDatabase'));
  assert.ok(code.includes('uploadDriveFile'));
  assert.ok(code.includes('createKmDoc'));
  assert.ok(code.includes('verifyPassword'));
  assert.ok(code.includes('setupScriptPassword'));
  assert.ok(code.includes('changeScriptPassword'));
  assert.ok(code.includes('XFrameOptionsMode.ALLOWALL'));
  assert.ok(code.includes('getKmDatabaseFromSheets'));
  assert.ok(code.includes('saveKmDatabaseToSheets'));
});

test('generatePureHtmlGoogleSitesPage generates valid standalone HTML5 with Google Sheets live sync and syntactically valid JS', () => {
  const html = generatePureHtmlGoogleSitesPage(INITIAL_KM_STATE, {
    spreadsheetId: '1EwXiDGvnreoiY2iqnNJMNoKOO6fPT6OQFgHp3haDnWU',
    assetBaseUrl: '',
  });
  assert.ok(html.startsWith('<!DOCTYPE html>'));
  assert.ok(html.includes('id="km-seed-json"'));
  assert.ok(html.includes('/gviz/tq?tqx=out:json&headers=1&sheet='));
  assert.ok(html.includes('google.script.run'));
  assert.ok(html.includes('1EwXiDGvnreoiY2iqnNJMNoKOO6fPT6OQFgHp3haDnWU'));
  assert.equal(html.includes('/api/'), false);

  const scriptMatches = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  assert.ok(scriptMatches.length >= 2);
  for (const match of scriptMatches) {
    new vm.Script(match[1]);
  }
});

