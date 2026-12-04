import { INITIAL_KM_STATE } from '../data/seedData';
import { generateAppsScriptCode, validateAppsScriptUrl } from '../utils/kmLogic';
import { generatePureHtmlGoogleSitesPage } from '../utils/pureHtmlExport';
import { AppActions, escapeHtml } from './dom';
import { iconSvg } from './icons';

let gsBannerOverride = '';
let gsAvatarOverride = '';
let gsShowCodePreview = false;
let gsNotice = '';
let gsError = '';

function normalizeSheetId(raw: string): string {
  const trimmed = raw.trim();
  const match = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/);
  return match ? match[1] : trimmed;
}

function downloadTextFile(fileName: string, content: string, mimeType = 'text/html;charset=utf-8'): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function mountGoogleSitesExportView(
  container: HTMLElement,
  actions: AppActions
): void {
  const initial = actions.getState();
  let sheetIdInput = initial.sync.spreadsheetId || INITIAL_KM_STATE.sync.spreadsheetId;
  let scriptUrlInput = initial.sync.appsScriptUrl || '';

  const buildHtmlOutput = (embedMode: 'google-sites' | 'apps-script') => {
    const latest = actions.getState();
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    return generatePureHtmlGoogleSitesPage(latest, {
      spreadsheetId: sheetIdInput.trim(),
      appsScriptUrl: scriptUrlInput.trim(),
      assetBaseUrl: origin,
      bannerUrlOverride: gsBannerOverride.trim() || undefined,
      avatarUrlOverride: gsAvatarOverride.trim() || undefined,
      defaultReadOnly: true,
      embedMode,
    });
  };

  const render = () => {
    const state = actions.getState();
    const scriptCheck = validateAppsScriptUrl(scriptUrlInput);
    const htmlCode = buildHtmlOutput('google-sites');
    const byteSizeKb = Math.round(new Blob([htmlCode]).size / 1024);
    const appsScriptCode = generateAppsScriptCode(sheetIdInput || state.sync.spreadsheetId);

    container.innerHTML = `<div class="space-y-6">
      <div class="flex flex-col justify-between gap-4 border-b border-zinc-200 pb-4 lg:flex-row lg:items-end">
        <div>
          <div class="text-xs font-semibold text-[#742B90]">PURE HTML5 EXPORT · GOOGLE SHEETS DATABASE · GOOGLE SITES</div>
          <h2 class="mt-1 text-2xl font-bold text-black">ส่งออกระบบเป็น Pure HTML + ฐานข้อมูล Google Sheets เพื่อนำขึ้น Google Sites</h2>
          <p class="mt-1 text-sm text-zinc-600">สร้างไฟล์ HTML สมบูรณ์ในไฟล์เดียว (HTML5 + Tailwind CSS + Vanilla JS) ที่ดึงและบันทึกข้อมูลจาก Google Sheets 6 ชีตโดยตรง พร้อมนำไปฝังบน Google Sites ได้ทันที</p>
        </div>
        <div class="flex flex-wrap items-center gap-2 shrink-0">
          <a
            href="/km-google-sites.html"
            target="_blank"
            rel="noopener noreferrer"
            class="inline-flex items-center gap-1.5 rounded-lg border border-[#742B90] bg-white px-3.5 py-2 text-xs font-semibold text-[#742B90] hover:bg-[#F7F1FA]"
          >
            ${iconSvg('external-link', 'h-3.5 w-3.5')}
            <span>เปิดดูตัวอย่าง Pure HTML</span>
          </a>
          <button type="button" id="gs-download-html-btn" class="inline-flex items-center gap-1.5 rounded-lg bg-[#742B90] px-4 py-2 text-xs font-semibold text-white hover:bg-[#581E6E]">
            ${iconSvg('download', 'h-4 w-4')}
            <span>ดาวน์โหลดไฟล์ HTML (${byteSizeKb} KB)</span>
          </button>
        </div>
      </div>

      ${gsNotice ? `<div role="status" class="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">${escapeHtml(gsNotice)}</div>` : ''}
      ${gsError ? `<div role="alert" class="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">${escapeHtml(gsError)}</div>` : ''}

      <section class="rounded-xl border border-[#742B90]/25 bg-[#F7F1FA]/55 p-5 space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 class="text-base font-bold text-black">1. ตั้งค่าฐานข้อมูล Google Sheets และลิงก์รูปภาพก่อนส่งออก HTML</h3>
            <p class="text-xs text-zinc-600">ไฟล์ HTML ที่ส่งออกจะเชื่อมต่อกับ Google Spreadsheet ID นี้แบบเรียลไทม์ (Categories, Menus, Menu_Content, Evidence_Items, Schedule, Profile_Workload)</p>
          </div>
          <button type="button" id="gs-save-cfg-btn" class="inline-flex items-center gap-1.5 rounded-lg bg-[#742B90] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#581E6E]">
            ${iconSvg('save', 'h-3.5 w-3.5')}
            <span>บันทึกการตั้งค่า</span>
          </button>
        </div>

        <div class="grid gap-4 sm:grid-cols-2">
          <div>
            <label for="gs-sheet-id-input" class="block text-xs font-semibold text-black">Google Spreadsheet ID หรือ URL *</label>
            <input id="gs-sheet-id-input" type="text" value="${escapeHtml(sheetIdInput)}" placeholder="เช่น 1EwXiDGvnreoiY2iqnNJMNoKOO6fPT6OQFgHp3haDnWU" class="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 font-mono text-xs text-black" />
            <p class="mt-1 text-[11px] text-zinc-500">ต้องตั้งค่าแชร์สเปรดชีตเป็น “ทุกคนที่มีลิงก์สามารถดูได้” เพื่อให้อ่านข้อมูลบน Google Sites ได้ทันที</p>
          </div>
          <div>
            <label for="gs-script-url-input" class="block text-xs font-semibold text-black">Google Apps Script Web App URL (/exec) (ถ้าต้องการแก้ไขข้อมูลจากหน้าเว็บ)</label>
            <input id="gs-script-url-input" type="url" value="${escapeHtml(scriptUrlInput)}" placeholder="https://script.google.com/macros/s/.../exec" class="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 font-mono text-xs text-black" />
            <p class="mt-1 text-[11px] ${scriptUrlInput.trim() && !scriptCheck.valid ? 'text-red-600' : 'text-zinc-500'}">
              ${scriptUrlInput.trim() && !scriptCheck.valid ? escapeHtml(scriptCheck.error ?? '') : 'ใช้สำหรับปลดล็อกโหมดผู้ดูแลและซิงค์ข้อมูล 2 ทางขึ้น Google Sheets'}
            </p>
          </div>
          <div>
            <label for="gs-banner-url-input" class="block text-xs font-semibold text-black">ลิงก์ภาพแบนเนอร์หัวเว็บ (HTTPS / Google Drive, ไม่บังคับ)</label>
            <input id="gs-banner-url-input" type="url" value="${escapeHtml(gsBannerOverride)}" placeholder="เว้นว่างเพื่อใช้แบนเนอร์ปัจจุบันของระบบ" class="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 font-mono text-xs text-black" />
          </div>
          <div>
            <label for="gs-avatar-url-input" class="block text-xs font-semibold text-black">ลิงก์รูปโปรไฟล์ครู (HTTPS / Google Drive, ไม่บังคับ)</label>
            <input id="gs-avatar-url-input" type="url" value="${escapeHtml(gsAvatarOverride)}" placeholder="เว้นว่างเพื่อใช้รูปโปรไฟล์ปัจจุบันของระบบ" class="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 font-mono text-xs text-black" />
          </div>
        </div>
      </section>

      <div class="grid gap-5 lg:grid-cols-2">
        <!-- Method 1: Embed Code directly in Google Sites -->
        <section class="flex flex-col justify-between rounded-xl border border-zinc-200 bg-white p-5 space-y-4">
          <div class="space-y-3">
            <div class="flex items-center gap-2 text-sm font-bold text-[#742B90]">
              ${iconSvg('code', 'h-5 w-5')}
              <span>วิธีที่ 1: วางโค้ด HTML ลง Google Sites โดยตรง (Embed Code)</span>
            </div>
            <p class="text-xs leading-relaxed text-zinc-600">
              เหมาะสำหรับสร้างหน้าเว็บ HTML ทั้งหน้าแล้วนำไปวางใน Google Sites ทันที โดยอ่านข้อมูลทั้ง 6 ชีตจาก Google Sheets อัตโนมัติเมื่อเปิดหน้าเว็บ
            </p>
            <ol class="list-decimal space-y-1.5 pl-4 text-xs text-zinc-700 leading-relaxed">
              <li>เปิดสเปรดชีต Google Sheets แล้วแชร์สิทธิ์เป็น <span class="font-semibold text-black">ทุกคนที่มีลิงก์ → ผู้มีสิทธิ์อ่าน (Viewer)</span></li>
              <li>กดปุ่ม <span class="font-semibold text-[#742B90]">คัดลอกโค้ด Pure HTML</span> ด้านล่าง</li>
              <li>เปิด <span class="font-semibold text-black">Google Sites</span> → เมนู <span class="font-semibold">แทรก (Insert) → ฝัง (Embed) → ฝังโค้ด (Embed code)</span></li>
              <li>วางโค้ด HTML แล้วกด <span class="font-semibold">ถัดไป → แทรก</span> และปรับขนาดกรอบให้เต็มความกว้างหน้าเว็บ</li>
            </ol>
          </div>
          <div class="flex flex-wrap gap-2 border-t border-zinc-100 pt-3">
            <button type="button" id="gs-copy-html-btn" class="inline-flex items-center gap-1.5 rounded-lg bg-[#742B90] px-4 py-2 text-xs font-semibold text-white hover:bg-[#581E6E]">
              ${iconSvg('copy', 'h-3.5 w-3.5')}
              <span>คัดลอกโค้ด Pure HTML</span>
            </button>
            <button type="button" id="gs-toggle-preview-code-btn" class="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3.5 py-2 text-xs font-semibold text-black hover:bg-zinc-50">
              ${iconSvg('file-text', 'h-3.5 w-3.5')}
              <span>${gsShowCodePreview ? 'ซ่อนโค้ด HTML' : 'ดูตัวอย่างโค้ด HTML'}</span>
            </button>
          </div>
        </section>

        <!-- Method 2: Deploy via Google Apps Script (Code.gs + Index.html) -->
        <section class="flex flex-col justify-between rounded-xl border border-[#D5B9E1] bg-[#FAF6FB]/60 p-5 space-y-4">
          <div class="space-y-3">
            <div class="flex items-center gap-2 text-sm font-bold text-[#742B90]">
              ${iconSvg('folder-sync', 'h-5 w-5')}
              <span>วิธีที่ 2: อัปโหลดขึ้น Apps Script (Code.gs + Index.html) แล้วฝัง URL</span>
            </div>
            <p class="text-xs leading-relaxed text-zinc-600">
              แนะนำสูงสุดสำหรับ Google Sites! เพราะไม่ต้องแชร์ไฟล์แบบสาธารณะ และสามารถแก้ไข เพิ่ม ลบข้อมูลบน Google Sites แล้วส่งกลับขึ้น Google Sheets ได้ทันที
            </p>
            <ol class="list-decimal space-y-1.5 pl-4 text-xs text-zinc-700 leading-relaxed">
              <li>เปิด Google Sheets → <span class="font-semibold text-black">ส่วนขยาย (Extensions) → Apps Script</span></li>
              <li>วางโค้ด <span class="font-mono font-semibold text-[#742B90]">Code.gs</span> (รองรับ <span class="font-mono">XFrameOptionsMode.ALLOWALL</span> สำหรับ Google Sites)</li>
              <li>กดปุ่ม <span class="font-semibold">+</span> ข้างคำว่า Files → เลือก <span class="font-semibold">HTML</span> ตั้งชื่อว่า <span class="font-mono font-semibold text-[#742B90]">Index</span> แล้ววางโค้ด <span class="font-mono font-semibold">Index.html</span></li>
              <li>กด <span class="font-semibold">Deploy → New deployment → Web app</span> (Execute as: Me, Who has access: Anyone)</li>
              <li>นำ Web App URL (<span class="font-mono">/exec</span>) ไปวางใน <span class="font-semibold">Google Sites → แทรก → ฝัง → ตาม URL (By URL)</span></li>
            </ol>
          </div>
          <div class="flex flex-wrap gap-2 border-t border-[#D5B9E1]/60 pt-3">
            <button type="button" id="gs-copy-codegs-btn" class="inline-flex items-center gap-1.5 rounded-lg border border-[#742B90] bg-white px-3.5 py-2 text-xs font-semibold text-[#742B90] hover:bg-[#F7F1FA]">
              ${iconSvg('copy', 'h-3.5 w-3.5')}
              <span>คัดลอกโค้ด Code.gs</span>
            </button>
            <button type="button" id="gs-copy-indexhtml-btn" class="inline-flex items-center gap-1.5 rounded-lg bg-[#742B90] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#581E6E]">
              ${iconSvg('copy', 'h-3.5 w-3.5')}
              <span>คัดลอก Index.html</span>
            </button>
            <button type="button" id="gs-download-indexhtml-btn" class="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs font-semibold text-black hover:bg-zinc-50">
              ${iconSvg('download', 'h-3.5 w-3.5')}
              <span>โหลด Index.html</span>
            </button>
          </div>
        </section>
      </div>

      ${
        gsShowCodePreview
          ? `<section class="rounded-xl border border-zinc-200 bg-white p-5 space-y-2">
              <div class="flex items-center justify-between">
                <span class="text-xs font-bold text-[#742B90]">โค้ด Pure HTML5 (ไฟล์เดียวสมบูรณ์ เชื่อมต่อ Google Sheets ID: ${escapeHtml(sheetIdInput)})</span>
                <span class="font-mono text-[11px] text-zinc-500">${byteSizeKb} KB</span>
              </div>
              <pre class="max-h-96 overflow-auto rounded-lg border border-zinc-200 bg-zinc-50 p-3 font-mono text-[11px] leading-relaxed text-zinc-800">${escapeHtml(htmlCode)}</pre>
            </section>`
          : ''
      }
    </div>`;

    const sheetEl = container.querySelector<HTMLInputElement>('#gs-sheet-id-input');
    const urlEl = container.querySelector<HTMLInputElement>('#gs-script-url-input');
    const bannerEl = container.querySelector<HTMLInputElement>('#gs-banner-url-input');
    const avatarEl = container.querySelector<HTMLInputElement>('#gs-avatar-url-input');

    sheetEl?.addEventListener('input', () => {
      sheetIdInput = normalizeSheetId(sheetEl.value);
    });
    urlEl?.addEventListener('input', () => {
      scriptUrlInput = urlEl.value;
    });
    bannerEl?.addEventListener('input', () => {
      gsBannerOverride = bannerEl.value;
    });
    avatarEl?.addEventListener('input', () => {
      gsAvatarOverride = avatarEl.value;
    });

    container.querySelector<HTMLButtonElement>('#gs-save-cfg-btn')?.addEventListener('click', () => {
      const cleanSheetId = normalizeSheetId(sheetIdInput);
      const cleanScriptUrl = scriptUrlInput.trim();
      if (!cleanSheetId) {
        gsError = 'กรุณาระบุ Google Spreadsheet ID';
        gsNotice = '';
        render();
        return;
      }
      if (cleanScriptUrl && !validateAppsScriptUrl(cleanScriptUrl).valid) {
        gsError = validateAppsScriptUrl(cleanScriptUrl).error || 'URL ของ Apps Script ไม่ถูกต้อง';
        gsNotice = '';
        render();
        return;
      }
      sheetIdInput = cleanSheetId;
      gsError = '';
      gsNotice = 'บันทึกการตั้งค่าสำหรับส่งออก HTML และ Google Sites เรียบร้อยแล้ว';
      actions.updateSyncMeta(cleanSheetId, state.sync.driveFolderId, cleanScriptUrl);
    });

    container.querySelector<HTMLButtonElement>('#gs-download-html-btn')?.addEventListener('click', () => {
      const html = buildHtmlOutput('google-sites');
      downloadTextFile('km-google-sites.html', html);
      gsError = '';
      gsNotice = 'ดาวน์โหลดไฟล์ km-google-sites.html (Pure HTML5 + Google Sheets) เรียบร้อยแล้ว';
      actions.showToast('ดาวน์โหลดไฟล์ km-google-sites.html แล้ว');
      render();
    });

    container.querySelector<HTMLButtonElement>('#gs-copy-html-btn')?.addEventListener('click', async () => {
      const html = buildHtmlOutput('google-sites');
      await navigator.clipboard.writeText(html);
      gsError = '';
      gsNotice = 'คัดลอกโค้ด Pure HTML ทั้งหมดแล้ว นำไปวางใน Google Sites → แทรก → ฝัง → ฝังโค้ด ได้ทันที';
      actions.showToast('คัดลอกโค้ด Pure HTML แล้ว');
      render();
    });

    container.querySelector<HTMLButtonElement>('#gs-copy-codegs-btn')?.addEventListener('click', async () => {
      await navigator.clipboard.writeText(appsScriptCode);
      gsError = '';
      gsNotice = 'คัดลอกโค้ด Code.gs (พร้อมรองรับ Google Sites XFrameOptionsMode.ALLOWALL) เรียบร้อยแล้ว';
      actions.showToast('คัดลอกโค้ด Code.gs แล้ว');
      render();
    });

    container.querySelector<HTMLButtonElement>('#gs-copy-indexhtml-btn')?.addEventListener('click', async () => {
      const html = buildHtmlOutput('apps-script');
      await navigator.clipboard.writeText(html);
      gsError = '';
      gsNotice = 'คัดลอกโค้ด Index.html สำหรับวางใน Google Apps Script เรียบร้อยแล้ว';
      actions.showToast('คัดลอกโค้ด Index.html แล้ว');
      render();
    });

    container.querySelector<HTMLButtonElement>('#gs-download-indexhtml-btn')?.addEventListener('click', () => {
      const html = buildHtmlOutput('apps-script');
      downloadTextFile('Index.html', html);
      gsError = '';
      gsNotice = 'ดาวน์โหลดไฟล์ Index.html สำหรับ Google Apps Script เรียบร้อยแล้ว';
      actions.showToast('ดาวน์โหลดไฟล์ Index.html แล้ว');
      render();
    });

    container.querySelector<HTMLButtonElement>('#gs-toggle-preview-code-btn')?.addEventListener('click', () => {
      gsShowCodePreview = !gsShowCodePreview;
      render();
    });
  };

  render();
}
