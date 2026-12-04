import { EvidenceRow, EvidenceStatus, KmTopic, MediaAttachment } from '../types/km';
import { uploadFileToDrive } from '../utils/googleWorkspace';
import {
  formatCategoryIndicatorsLabel,
  generateMenuIdFromTitle,
  normalizeCanvaUrls,
  validateKmTopic,
} from '../utils/kmLogic';
import { AppActions, escapeHtml, readFileAsDataUrl, safeUrl } from './dom';
import { getCategoryIcon, getTopicIcon, iconSvg } from './icons';

export function mountTopicDetailView(
  container: HTMLElement,
  topic: KmTopic,
  actions: AppActions
): void {
  const state = actions.getState();
  const readOnly = actions.isReadOnlyMode();
  const isAppsScriptConnected = Boolean(state.sync.appsScriptUrl.trim());
  let creatingDoc = false;
  const topicIcon = getTopicIcon(topic.id, topic.menuTitle);
  const categoryIcon = getCategoryIcon(topic.domainId);

  const evidenceBodyHtml =
    topic.evidenceRows.length === 0
      ? `<div class="p-8 text-center text-sm text-[#6B4A7A]">
          ${
            readOnly
              ? 'ยังไม่มีรายการหลักฐานในหมวดนี้'
              : 'ยังไม่มีรายการหลักฐานในหมวดนี้ คลิก “แก้ไขข้อมูล” เพื่อเพิ่มรายการหลักฐาน'
          }
        </div>`
      : `<div class="overflow-x-auto">
          <table class="w-full text-left text-sm">
            <thead>
              <tr class="border-b border-[#D5B9E1] bg-[#F4ECF7]/75 text-xs font-bold text-[#431853]">
                <th class="w-14 px-5 py-3 text-center">ลำดับ</th>
                <th class="px-4 py-3">รายการหลักฐาน / เอกสาร</th>
                <th class="px-4 py-3">ประเภท</th>
                <th class="px-4 py-3">วันที่บันทึก</th>
                <th class="px-4 py-3">สถานะ</th>
                <th class="px-5 py-3 text-right">เชื่อมโยงเอกสาร</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-[#E7D8EF]">
              ${topic.evidenceRows
                .map((ev, index) => {
                  const href = safeUrl(ev.linkUrl);
                  return `<tr class="transition-colors hover:bg-[#FAF6FB]">
                    <td class="px-5 py-3.5 text-center font-mono text-xs text-[#6B4A7A] tabular-nums">${index + 1}</td>
                    <td class="px-4 py-3.5">
                      <div class="font-semibold text-black">${escapeHtml(ev.title)}</div>
                      ${ev.note ? `<div class="mt-0.5 text-xs text-zinc-500">${escapeHtml(ev.note)}</div>` : ''}
                    </td>
                    <td class="px-4 py-3.5 text-xs font-medium text-[#431853]">${escapeHtml(ev.fileType)}</td>
                    <td class="px-4 py-3.5 font-mono text-xs text-zinc-600 tabular-nums">${escapeHtml(ev.recordedDate)}</td>
                    <td class="px-4 py-3.5 text-xs font-semibold text-[#431853]">${escapeHtml(ev.status)}</td>
                    <td class="px-5 py-3.5 text-right">
                      ${
                        href
                          ? `<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1 text-xs font-semibold text-[#742B90] hover:underline">
                              <span>เปิดไฟล์</span>
                              ${iconSvg('external-link', 'h-3.5 w-3.5')}
                            </a>`
                          : '<span class="text-xs text-zinc-400">—</span>'
                      }
                    </td>
                  </tr>`;
                })
                .join('')}
            </tbody>
          </table>
        </div>`;

  const attachmentsHtml =
    topic.attachments.length === 0
      ? `<div class="rounded-lg border border-dashed border-[#B98CCA]/70 bg-[#FAF6FB] p-6 text-center text-xs text-[#6B4A7A]">
          ยังไม่มีภาพหลักฐาน ไฟล์ PDF หรือลิงก์ Canva ในหมวดนี้
        </div>`
      : `<div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          ${topic.attachments
            .map((att) => {
              const imgUrl = safeUrl(att.url);
              const embedUrl = safeUrl(att.embedUrl || att.url);
              const previewHtml =
                att.kind === 'image'
                  ? `<div class="relative aspect-[4/3] bg-zinc-100">
                      <img src="${escapeHtml(imgUrl)}" alt="${escapeHtml(att.name)}" referrerpolicy="no-referrer" class="h-full w-full object-cover" />
                      <button type="button" data-lightbox-id="${escapeHtml(att.id)}" aria-label="ขยายภาพ ${escapeHtml(att.name)}" class="absolute bottom-2 right-2 rounded-lg bg-black/70 p-1.5 text-white hover:bg-black">
                        ${iconSvg('maximize-2', 'h-3.5 w-3.5')}
                      </button>
                    </div>`
                  : att.kind === 'canva'
                    ? `<div class="relative aspect-[4/3] bg-gradient-to-br from-[#00C4CC]/10 to-[#742B90]/10">
                        <iframe src="${escapeHtml(embedUrl)}" title="${escapeHtml(att.name)}" loading="lazy" allowfullscreen class="h-full w-full border-0"></iframe>
                        <div class="absolute bottom-2 right-2 flex items-center gap-1.5">
                          <a href="${escapeHtml(imgUrl)}" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1 rounded-lg bg-white/95 px-2.5 py-1 text-[11px] font-semibold text-[#742B90] shadow-sm hover:bg-white">
                            <span>เปิดใน Canva</span>
                            ${iconSvg('external-link', 'h-3 w-3')}
                          </a>
                          <button type="button" data-lightbox-id="${escapeHtml(att.id)}" aria-label="ขยายดู ${escapeHtml(att.name)}" class="rounded-lg bg-black/75 p-1.5 text-white hover:bg-black">
                            ${iconSvg('maximize-2', 'h-3.5 w-3.5')}
                          </button>
                        </div>
                      </div>`
                    : `<div class="flex aspect-[4/3] flex-col items-center justify-center bg-[#F4ECF7]/75 p-4 text-center">
                        ${iconSvg('file-text', 'h-10 w-10 text-[#742B90]')}
                        <span class="mt-2 text-xs font-semibold text-[#431853]">${escapeHtml(att.name)}</span>
                        <a href="${escapeHtml(imgUrl)}" target="_blank" rel="noopener noreferrer" class="mt-2 text-xs font-semibold text-[#742B90] hover:underline">เปิดไฟล์ PDF</a>
                      </div>`;

              return `<div class="overflow-hidden rounded-lg border border-[#D5B9E1] bg-white">
                ${previewHtml}
                <div class="flex items-start justify-between gap-2 p-3">
                  <div class="min-w-0">
                    <div class="truncate text-xs font-bold text-[#2A0F35]">${escapeHtml(att.name)}</div>
                    <div class="mt-0.5 line-clamp-2 text-[11px] text-zinc-600">${escapeHtml(att.caption || att.uploadedAt)}</div>
                  </div>
                  ${
                    !readOnly
                      ? `<button type="button" data-del-att="${escapeHtml(att.id)}" aria-label="ลบภาพ ${escapeHtml(att.name)}" class="rounded p-1 text-zinc-400 hover:bg-red-50 hover:text-red-600 shrink-0">
                          ${iconSvg('trash-2', 'h-3.5 w-3.5')}
                        </button>`
                      : ''
                  }
                </div>
              </div>`;
            })
            .join('')}
        </div>`;

  const metricsHtml =
    topic.studentMetrics.length > 0
      ? `<div class="grid gap-4 sm:grid-cols-3">
          ${topic.studentMetrics
            .map(
              (m) => `<div class="rounded-xl border border-[#D5B9E1] bg-[#F4ECF7]/75 px-4 py-3">
                <div class="text-xs font-medium text-[#431853]">${escapeHtml(m.label)}</div>
                <div class="mt-1 text-xl font-bold text-[#742B90] tabular-nums">${escapeHtml(m.value)}</div>
              </div>`
            )
            .join('')}
        </div>`
      : '';

  container.innerHTML = `<article class="space-y-6">
    <header class="overflow-hidden rounded-xl border border-[#B98CCA] bg-[#F4ECF7] shadow-[0_1px_2px_0_rgba(0,0,0,0.05)]">
      <div class="bg-[#814297] bg-gradient-to-r from-[#742B90] via-[#814297] to-[#9A5DAE] px-5 py-5 text-white sm:px-6">
        <div class="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div class="flex items-start gap-3.5">
            <span class="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white/15 text-[#FDE68A] ring-1 ring-white/25 shadow-sm">
              ${iconSvg(topicIcon, 'h-6 w-6')}
            </span>
            <div class="min-w-0">
              <div class="flex flex-wrap items-center gap-1.5 text-xs font-medium text-white/90">
                <span class="inline-flex items-center gap-1">${iconSvg(categoryIcon, 'h-3.5 w-3.5 text-[#FDE68A]')} ${escapeHtml(topic.domainTitle)} (${escapeHtml(formatCategoryIndicatorsLabel(topic.domainId, topic.indicatorCountLabel))})</span>
                <span aria-hidden="true">·</span>
                <span>${escapeHtml(topic.indicatorCode)}</span>
              </div>
              <div class="mt-1 flex flex-wrap items-center gap-2.5">
                <h2 class="text-2xl font-bold tracking-tight text-white sm:text-3xl">${escapeHtml(topic.menuTitle)}</h2>
                <span class="rounded-full border border-[#D5B9E1] bg-white/95 px-2.5 py-0.5 text-[11px] font-bold text-[#431853]">${escapeHtml(topic.status)}</span>
              </div>
              <div class="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-white/90">
                <span>ผู้รับผิดชอบ: ${escapeHtml(state.profile.fullName)}</span>
                <span aria-hidden="true">·</span>
                <span class="tabular-nums">ปีการศึกษา ${escapeHtml(topic.academicYear)}</span>
                <span aria-hidden="true">·</span>
                <span class="tabular-nums">ปีงบประมาณ ${escapeHtml(topic.fiscalYear)}</span>
              </div>
            </div>
          </div>
          ${
            !readOnly
              ? `<div class="flex flex-wrap items-center gap-2 shrink-0">
                  <button type="button" id="topic-search-btn" class="inline-flex items-center gap-1.5 rounded-lg border border-white/30 bg-white/15 px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/25 whitespace-nowrap">
                    ${iconSvg('search', 'h-3.5 w-3.5 text-[#FDE68A]')}
                    <span>สืบค้นเกณฑ์ PA/KM</span>
                  </button>
                  <button type="button" id="topic-create-doc-btn" ${
                    !isAppsScriptConnected ? 'disabled' : ''
                  } title="${
                    isAppsScriptConnected
                      ? 'สร้างเอกสารรายงานใน Google Docs ผ่าน Apps Script'
                      : 'กรุณาตั้งค่า Web App URL ของ Apps Script ก่อนสร้าง Google Docs'
                  }" class="inline-flex items-center gap-1.5 rounded-lg border border-white/30 bg-white/15 px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/25 disabled:opacity-50 whitespace-nowrap">
                    ${iconSvg('file-text', 'h-3.5 w-3.5 text-[#FDE68A]')}
                    <span id="topic-create-doc-label">ส่งออก Google Docs</span>
                  </button>
                  <button type="button" data-topic-edit="true" class="inline-flex items-center gap-1.5 rounded-lg border border-[#D5B9E1] bg-white/95 px-4 py-2 text-xs font-bold text-[#431853] hover:bg-white whitespace-nowrap">
                    ${iconSvg('edit-3', 'h-3.5 w-3.5 text-[#742B90]')}
                    <span>แก้ไขข้อมูล (edit)</span>
                  </button>
                </div>`
              : ''
          }
        </div>
      </div>
    </header>

    <section class="overflow-hidden rounded-xl border border-[#B98CCA] bg-[#F4ECF7]/75 shadow-[0_1px_2px_0_rgba(0,0,0,0.05)]">
      <div class="flex flex-wrap items-center justify-between gap-2 bg-[#814297] px-5 py-3 text-white">
        <div class="flex min-w-0 items-center gap-2.5">
          <span class="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/15 text-[#FDE68A] ring-1 ring-white/25">
            ${iconSvg(topicIcon, 'h-4 w-4')}
          </span>
          <div class="min-w-0">
            <h3 class="text-sm font-bold leading-tight text-white sm:text-base">01. คำอธิบายและวัตถุประสงค์ · ${escapeHtml(topic.menuTitle)}</h3>
            <div class="text-[11px] font-medium text-white/85">เกณฑ์ระบบ KM โรงเรียนนครสวรรค์ (${escapeHtml(topic.indicatorCode)})</div>
          </div>
        </div>
        <span class="rounded-full border border-[#D5B9E1] bg-white/95 px-2.5 py-0.5 text-[11px] font-bold text-[#431853] tabular-nums">
          ${topic.objectives.length} วัตถุประสงค์
        </span>
      </div>
      <div class="border-t border-[#D5B9E1] bg-white p-6">
        <p class="text-sm leading-relaxed text-zinc-800">${escapeHtml(topic.description)}</p>
        <div class="mt-5 rounded-xl border border-[#D5B9E1] bg-[#F4ECF7]/50 p-4">
          <h4 class="flex items-center gap-2 text-xs font-bold text-[#431853]">
            ${iconSvg('check', 'h-3.5 w-3.5 text-[#742B90]')}
            <span>วัตถุประสงค์การดำเนินงาน (${escapeHtml(topic.menuTitle)})</span>
          </h4>
          <ol class="mt-2.5 list-decimal space-y-2 pl-5 text-sm text-zinc-800">
            ${topic.objectives.map((obj) => `<li>${escapeHtml(obj)}</li>`).join('')}
          </ol>
        </div>
      </div>
    </section>

    <section class="overflow-hidden rounded-xl border border-[#D5B9E1] bg-[#F4ECF7]/75 shadow-[0_1px_2px_0_rgba(0,0,0,0.05)]">
      <div class="flex flex-wrap items-center justify-between gap-2 bg-[#9A5DAE] px-5 py-3 text-white">
        <div class="flex min-w-0 items-center gap-2.5">
          <span class="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/15 text-[#FDE68A] ring-1 ring-white/25">
            ${iconSvg('file-check-2', 'h-4 w-4')}
          </span>
          <div class="min-w-0">
            <h3 class="text-sm font-bold leading-tight text-white sm:text-base">02. รายการเอกสาร${escapeHtml(topic.menuTitle)}</h3>
            <p class="text-[11px] font-medium text-white/85 tabular-nums">ทั้งหมด ${topic.evidenceRows.length} รายการ · อัปเดตล่าสุด ${escapeHtml(topic.updatedAt)}</p>
          </div>
        </div>
        <div class="flex items-center gap-2">
          <span class="rounded-full border border-[#D5B9E1] bg-white/95 px-2.5 py-0.5 text-[11px] font-bold text-[#431853] tabular-nums">
            ${topic.evidenceRows.length}
          </span>
          ${
            !readOnly
              ? `<button type="button" data-topic-edit="true" class="rounded-lg bg-white/15 px-2.5 py-1 text-xs font-semibold text-[#FDE68A] ring-1 ring-white/25 hover:bg-white/25">+ เพิ่ม/แก้ไขหลักฐาน</button>`
              : ''
          }
        </div>
      </div>
      <div class="border-t border-[#D5B9E1] bg-white">${evidenceBodyHtml}</div>
    </section>

    <section class="overflow-hidden rounded-xl border border-[#D5B9E1] bg-[#F4ECF7]/75 shadow-[0_1px_2px_0_rgba(0,0,0,0.05)]">
      <div class="flex flex-wrap items-center justify-between gap-2 bg-[#9A5DAE] px-5 py-3 text-white">
        <div class="flex min-w-0 items-center gap-2.5">
          <span class="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/15 text-[#FDE68A] ring-1 ring-white/25">
            ${iconSvg('camera', 'h-4 w-4')}
          </span>
          <div class="min-w-0">
            <h3 class="text-sm font-bold leading-tight text-white sm:text-base">03. ภาพกิจกรรมที่เกี่ยวข้องกับ${escapeHtml(topic.menuTitle)}</h3>
            <p class="text-[11px] font-medium text-white/85">คลังภาพหลักฐานและลิงก์เชื่อมต่อตรงไปยัง Google Drive, Sheets, Docs, Slides และ Canva</p>
          </div>
        </div>
        <div class="flex items-center gap-2">
          <span class="rounded-full border border-[#D5B9E1] bg-white/95 px-2.5 py-0.5 text-[11px] font-bold text-[#431853] tabular-nums">
            ${topic.attachments.length}
          </span>
          ${
            !readOnly
              ? `<button type="button" data-topic-edit="true" class="rounded-lg bg-white/15 px-2.5 py-1 text-xs font-semibold text-[#FDE68A] ring-1 ring-white/25 hover:bg-white/25">อัปโหลด / เชื่อมต่อ Canva</button>`
              : ''
          }
        </div>
      </div>

      <div class="space-y-5 border-t border-[#D5B9E1] bg-white p-6">
        <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <a href="${escapeHtml(safeUrl(topic.workspaceLinks.driveFolderUrl, 'https://drive.google.com'))}" target="_blank" rel="noopener noreferrer" class="flex items-center justify-between rounded-lg border border-[#D5B9E1] bg-[#E7D8EF]/55 px-4 py-3 text-sm font-semibold text-[#2A0F35] transition-colors hover:border-[#814297] hover:bg-[#F4ECF7]">
            <span class="flex items-center gap-2.5">${iconSvg('folder-open', 'h-4 w-4 text-[#742B90]')} Google Drive</span>
            ${iconSvg('external-link', 'h-3.5 w-3.5 text-[#742B90]/70')}
          </a>
          <a href="${escapeHtml(safeUrl(topic.workspaceLinks.sheetsUrl, 'https://sheets.google.com'))}" target="_blank" rel="noopener noreferrer" class="flex items-center justify-between rounded-lg border border-[#D5B9E1] bg-[#E7D8EF]/55 px-4 py-3 text-sm font-semibold text-[#2A0F35] transition-colors hover:border-[#814297] hover:bg-[#F4ECF7]">
            <span class="flex items-center gap-2.5">${iconSvg('file-spreadsheet', 'h-4 w-4 text-[#742B90]')} Google Sheets</span>
            ${iconSvg('external-link', 'h-3.5 w-3.5 text-[#742B90]/70')}
          </a>
          <a href="${escapeHtml(safeUrl(topic.workspaceLinks.docsUrl, 'https://docs.google.com'))}" target="_blank" rel="noopener noreferrer" class="flex items-center justify-between rounded-lg border border-[#D5B9E1] bg-[#E7D8EF]/55 px-4 py-3 text-sm font-semibold text-[#2A0F35] transition-colors hover:border-[#814297] hover:bg-[#F4ECF7]">
            <span class="flex items-center gap-2.5">${iconSvg('file-text', 'h-4 w-4 text-[#742B90]')} Google Docs</span>
            ${iconSvg('external-link', 'h-3.5 w-3.5 text-[#742B90]/70')}
          </a>
          <a href="${escapeHtml(safeUrl(topic.workspaceLinks.slidesUrl, 'https://slides.google.com'))}" target="_blank" rel="noopener noreferrer" class="flex items-center justify-between rounded-lg border border-[#D5B9E1] bg-[#E7D8EF]/55 px-4 py-3 text-sm font-semibold text-[#2A0F35] transition-colors hover:border-[#814297] hover:bg-[#F4ECF7]">
            <span class="flex items-center gap-2.5">${iconSvg('presentation', 'h-4 w-4 text-[#742B90]')} Google Slides</span>
            ${iconSvg('external-link', 'h-3.5 w-3.5 text-[#742B90]/70')}
          </a>
          <a href="${escapeHtml(safeUrl(topic.workspaceLinks.canvaUrl, 'https://www.canva.com'))}" target="_blank" rel="noopener noreferrer" class="flex items-center justify-between rounded-lg border border-[#D5B9E1] bg-[#E7D8EF]/55 px-4 py-3 text-sm font-semibold text-[#2A0F35] transition-colors hover:border-[#814297] hover:bg-[#F4ECF7]">
            <span class="flex items-center gap-2.5">${iconSvg('palette', 'h-4 w-4 text-[#00C4CC]')} Canva</span>
            ${iconSvg('external-link', 'h-3.5 w-3.5 text-[#742B90]/70')}
          </a>
        </div>

        ${attachmentsHtml}
      </div>
    </section>

    <section class="overflow-hidden rounded-xl border border-[#D5B9E1] bg-[#F4ECF7]/75 shadow-[0_1px_2px_0_rgba(0,0,0,0.05)]">
      <div class="flex flex-wrap items-center justify-between gap-2 bg-[#9A5DAE] px-5 py-3 text-white">
        <div class="flex min-w-0 items-center gap-2.5">
          <span class="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/15 text-[#FDE68A] ring-1 ring-white/25">
            ${iconSvg('award', 'h-4 w-4')}
          </span>
          <div class="min-w-0">
            <h3 class="text-sm font-bold leading-tight text-white sm:text-base">04. ผลลัพธ์ที่เกิดกับนักเรียน</h3>
            <div class="text-[11px] font-medium text-white/85">ตัวชี้วัดและผลสัมฤทธิ์ทางการเรียน</div>
          </div>
        </div>
        <span class="rounded-full border border-[#D5B9E1] bg-white/95 px-2.5 py-0.5 text-[11px] font-bold text-[#431853] tabular-nums">
          ${topic.studentMetrics.length} ตัวชี้วัด
        </span>
      </div>
      <div class="border-t border-[#D5B9E1] bg-white p-6">
        ${metricsHtml}
        <p class="${topic.studentMetrics.length > 0 ? 'mt-4 ' : ''}text-sm leading-relaxed text-zinc-800">${escapeHtml(topic.studentOutcomes)}</p>
      </div>
    </section>

    <section class="overflow-hidden rounded-xl border border-[#D5B9E1] bg-[#F4ECF7]/75 shadow-[0_1px_2px_0_rgba(0,0,0,0.05)]">
      <div class="flex flex-wrap items-center justify-between gap-2 bg-[#9A5DAE] px-5 py-3 text-white">
        <div class="flex min-w-0 items-center gap-2.5">
          <span class="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/15 text-[#FDE68A] ring-1 ring-white/25">
            ${iconSvg('sparkles', 'h-4 w-4')}
          </span>
          <div class="min-w-0">
            <h3 class="text-sm font-bold leading-tight text-white sm:text-base">05. บทเรียนและการพัฒนาต่อเนื่อง</h3>
            <div class="text-[11px] font-medium text-white/85">การสะท้อนผลและแนวทางพัฒนาต่อยอด</div>
          </div>
        </div>
        ${
          !readOnly
            ? `<button type="button" data-topic-edit="true" class="rounded-lg bg-white/15 px-2.5 py-1 text-xs font-semibold text-[#FDE68A] ring-1 ring-white/25 hover:bg-white/25">แก้ไขข้อมูลส่วนนี้</button>`
            : ''
        }
      </div>

      <div class="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-4 border-t border-[#D5B9E1] bg-white p-6">
        <div class="rounded-lg border border-[#D5B9E1] bg-[#F4ECF7]/50 p-4">
          <h4 class="m-0 text-xs font-bold text-[#065f46]">จุดเด่นและความสำเร็จ</h4>
          <p class="mt-2 text-sm leading-relaxed whitespace-pre-line ${
            topic.reflection?.trim() ? 'text-slate-700' : 'text-slate-400'
          }">${escapeHtml(
            topic.reflection?.trim()
              ? topic.reflection
              : 'ระบุจุดเด่นและปัจจัยความสำเร็จของการดำเนินงานในหมวดนี้...'
          )}</p>
        </div>

        <div class="rounded-lg border border-[#D5B9E1] bg-[#F4ECF7]/50 p-4">
          <h4 class="m-0 text-xs font-bold text-[#92400e]">สิ่งที่ควรปรับปรุงพัฒนา</h4>
          <p class="mt-2 text-sm leading-relaxed whitespace-pre-line ${
            topic.improvementNotes?.trim() ? 'text-slate-700' : 'text-slate-400'
          }">${escapeHtml(
            topic.improvementNotes?.trim()
              ? topic.improvementNotes
              : 'ระบุประเด็นปัญหา อุปสรรค หรือสิ่งที่ควรปรับปรุงพัฒนา...'
          )}</p>
        </div>

        <div class="rounded-lg border border-[#D5B9E1] bg-[#F4ECF7]/50 p-4">
          <h4 class="m-0 text-xs font-bold text-[#431853]">แนวทางพัฒนาต่อยอด</h4>
          <p class="mt-2 text-sm leading-relaxed whitespace-pre-line ${
            topic.nextSteps?.trim() ? 'text-slate-700' : 'text-slate-400'
          }">${escapeHtml(
            topic.nextSteps?.trim()
              ? topic.nextSteps
              : 'ระบุแนวทางพัฒนาต่อยอดหรือการขยายผลในภาคเรียนถัดไป...'
          )}</p>
        </div>
      </div>
    </section>
  </article>`;

  container.querySelectorAll<HTMLButtonElement>('[data-topic-edit]').forEach((btn) => {
    btn.onclick = () => actions.setEditingTopic(true);
  });

  const searchBtn = container.querySelector<HTMLButtonElement>('#topic-search-btn');
  if (searchBtn) {
    searchBtn.onclick = () => actions.openSearchDrawer(topic.menuTitle);
  }

  const createDocBtn = container.querySelector<HTMLButtonElement>('#topic-create-doc-btn');
  if (createDocBtn) {
    createDocBtn.onclick = async () => {
      if (creatingDoc || !isAppsScriptConnected) return;
      creatingDoc = true;
      createDocBtn.disabled = true;
      const lbl = createDocBtn.querySelector('#topic-create-doc-label');
      if (lbl) lbl.textContent = 'กำลังสร้าง Docs...';
      try {
        await actions.createGoogleDoc(topic);
      } finally {
        creatingDoc = false;
      }
    };
  }

  container.querySelectorAll<HTMLButtonElement>('[data-lightbox-id]').forEach((btn) => {
    btn.onclick = () => {
      const att = topic.attachments.find((a) => a.id === btn.dataset.lightboxId);
      if (att) actions.openLightbox(att);
    };
  });

  container.querySelectorAll<HTMLButtonElement>('[data-del-att]').forEach((btn) => {
    btn.onclick = () => {
      const att = topic.attachments.find((a) => a.id === btn.dataset.delAtt);
      if (!att) return;
      actions.openConfirm({
        title: 'ยืนยันการลบไฟล์หลักฐาน',
        description: `ต้องการลบไฟล์ "${att.name}"${att.driveFileId ? ' (รวมถึงไฟล์บน Google Drive)' : ''} หรือไม่?`,
        confirmLabel: 'ลบไฟล์',
        onConfirm: () => actions.deleteAttachment(topic.id, att),
      });
    };
  });
}

export function mountTopicEditView(
  container: HTMLElement,
  topic: KmTopic,
  actions: AppActions
): void {
  const state = actions.getState();
  const categories = state.categories;
  const existingTopicIds = state.topics.map((t) => t.id);
  const appsScriptUrl = state.sync.appsScriptUrl;
  const driveFolderId = state.sync.driveFolderId;
  const isAppsScriptConnected = Boolean(appsScriptUrl.trim());

  let draft: KmTopic = {
    ...topic,
    objectives: [...topic.objectives],
    evidenceRows: topic.evidenceRows.map((r) => ({ ...r })),
    attachments: topic.attachments.map((a) => ({ ...a })),
    workspaceLinks: { ...topic.workspaceLinks },
    studentMetrics: topic.studentMetrics.map((m) => ({ ...m })),
  };

  let errors: Record<string, string> = {};
  let uploadingDrive = false;
  let uploadError = '';
  let canvaLinkInput = '';
  let canvaTitleInput = '';
  let canvaError = '';

  const syncDomToDraft = () => {
    const val = (id: string) => container.querySelector<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(`#${id}`)?.value;
    if (val('edit-menu-title') !== undefined) draft.menuTitle = val('edit-menu-title')!;
    if (val('edit-menu-id') !== undefined) draft.id = val('edit-menu-id')!;
    if (val('edit-category-id') !== undefined) {
      const domId = val('edit-category-id')!;
      const cat = categories.find((c) => c.id === domId);
      draft.domainId = domId;
      if (cat) {
        draft.domainTitle = cat.title;
        draft.indicatorCountLabel = cat.indicatorsLabel;
      }
    }
    if (val('edit-academic-year') !== undefined) draft.academicYear = val('edit-academic-year')!;
    if (val('edit-fiscal-year') !== undefined) draft.fiscalYear = val('edit-fiscal-year')!;
    if (val('edit-indicator-code') !== undefined) draft.indicatorCode = val('edit-indicator-code')!;
    if (val('edit-status') !== undefined) draft.status = val('edit-status')! as EvidenceStatus;
    if (val('edit-description') !== undefined) draft.description = val('edit-description')!;
    if (val('edit-drive-url') !== undefined) draft.workspaceLinks.driveFolderUrl = val('edit-drive-url')!;
    if (val('edit-sheets-url') !== undefined) draft.workspaceLinks.sheetsUrl = val('edit-sheets-url')!;
    if (val('edit-docs-url') !== undefined) draft.workspaceLinks.docsUrl = val('edit-docs-url')!;
    if (val('edit-slides-url') !== undefined) draft.workspaceLinks.slidesUrl = val('edit-slides-url')!;
    if (val('edit-canva-url') !== undefined) draft.workspaceLinks.canvaUrl = val('edit-canva-url')!;
    if (val('edit-outcomes') !== undefined) draft.studentOutcomes = val('edit-outcomes')!;
    if (val('edit-reflection') !== undefined) draft.reflection = val('edit-reflection')!;
    if (val('edit-improvement') !== undefined) draft.improvementNotes = val('edit-improvement')!;
    if (val('edit-next-steps') !== undefined) draft.nextSteps = val('edit-next-steps')!;
    if (val('canva-link-input') !== undefined) canvaLinkInput = val('canva-link-input')!;
    if (val('canva-title-input') !== undefined) canvaTitleInput = val('canva-title-input')!;
  };

  const render = () => {
    const objRowsHtml = draft.objectives
      .map(
        (obj, idx) => `<div class="flex items-center gap-2">
          <span class="w-6 text-center font-mono text-xs text-zinc-500 tabular-nums">${idx + 1}.</span>
          <input type="text" data-obj-idx="${idx}" value="${escapeHtml(obj)}" class="flex-1 rounded-lg border border-zinc-300 px-3 py-2 text-sm text-black" placeholder="ระบุวัตถุประสงค์..." />
          <button type="button" data-del-obj="${idx}" aria-label="ลบวัตถุประสงค์ข้อ ${idx + 1}" class="rounded-lg p-2 text-zinc-400 hover:bg-red-50 hover:text-red-600">
            ${iconSvg('trash-2', 'h-4 w-4')}
          </button>
        </div>`
      )
      .join('');

    const evidenceRowsHtml = draft.evidenceRows
      .map(
        (ev, idx) => `<div class="grid gap-3 rounded-lg border border-zinc-200 bg-zinc-50 p-4 sm:grid-cols-12">
          <div class="sm:col-span-4">
            <label class="block text-[11px] font-medium text-zinc-600">ชื่อรายการที่ ${idx + 1}</label>
            <input type="text" data-ev-id="${escapeHtml(ev.id)}" data-ev-field="title" value="${escapeHtml(ev.title)}" placeholder="ชื่อเอกสารหรือหลักฐาน..." class="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm text-black" />
          </div>
          <div class="sm:col-span-2">
            <label class="block text-[11px] font-medium text-zinc-600">ประเภท</label>
            <select data-ev-id="${escapeHtml(ev.id)}" data-ev-field="fileType" class="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-2 py-1.5 text-sm text-black">
              ${(['PDF', 'รูปภาพ', 'Google Sheets', 'Google Docs', 'Google Slides', 'Google Drive', 'Canva', 'เอกสาร'] as const)
                .map(
                  (ft) =>
                    `<option value="${ft}" ${ev.fileType === ft ? 'selected' : ''}>${ft}</option>`
                )
                .join('')}
            </select>
          </div>
          <div class="sm:col-span-2">
            <label class="block text-[11px] font-medium text-zinc-600">วันที่บันทึก</label>
            <input type="date" data-ev-id="${escapeHtml(ev.id)}" data-ev-field="recordedDate" value="${escapeHtml(ev.recordedDate)}" class="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-2 py-1.5 text-xs text-black tabular-nums" />
          </div>
          <div class="sm:col-span-3">
            <label class="block text-[11px] font-medium text-zinc-600">URL ลิงก์ Drive / Sheets / Docs</label>
            <input type="url" data-ev-id="${escapeHtml(ev.id)}" data-ev-field="linkUrl" value="${escapeHtml(ev.linkUrl)}" placeholder="https://..." class="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs text-black" />
          </div>
          <div class="flex items-end justify-end sm:col-span-1">
            <button type="button" data-del-ev="${escapeHtml(ev.id)}" aria-label="ลบหลักฐาน ${escapeHtml(ev.title || String(idx + 1))}" class="rounded-lg p-2 text-zinc-500 hover:bg-red-50 hover:text-red-600">
              ${iconSvg('trash-2', 'h-4 w-4')}
            </button>
          </div>
        </div>`
      )
      .join('');

    const attGridHtml =
      draft.attachments.length === 0
        ? ''
        : `<div class="grid gap-4 sm:grid-cols-3">
            ${draft.attachments
              .map((att, idx) => {
                const url = safeUrl(att.url);
                const body =
                  att.kind === 'image'
                    ? `<img src="${escapeHtml(url)}" alt="${escapeHtml(att.name)}" class="aspect-[4/3] w-full rounded object-cover bg-zinc-100" />`
                    : att.kind === 'canva'
                      ? `<div class="flex aspect-[4/3] flex-col items-center justify-center gap-1.5 rounded bg-gradient-to-br from-[#00C4CC]/15 to-[#742B90]/15 p-3 text-center">
                          ${iconSvg('palette', 'h-7 w-7 text-[#742B90]')}
                          <span class="line-clamp-2 text-xs font-bold text-black">${escapeHtml(att.name)}</span>
                          <a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer" class="text-[11px] font-semibold text-[#742B90] hover:underline">เปิดตรวจสอบใน Canva</a>
                        </div>`
                      : `<div class="flex aspect-[4/3] items-center justify-center rounded bg-[#F7F1FA] text-xs font-bold text-[#742B90]">PDF: ${escapeHtml(att.name)}</div>`;
                return `<div class="rounded-lg border border-zinc-200 p-3 space-y-2">
                  ${body}
                  <input type="text" data-att-caption-idx="${idx}" value="${escapeHtml(att.caption)}" placeholder="คำบรรยายภาพ..." class="w-full rounded border border-zinc-300 px-2.5 py-1.5 text-xs text-black" />
                  <div class="flex items-center justify-between text-[11px] text-zinc-500">
                    <span class="truncate">${escapeHtml(att.name)}</span>
                    <button type="button" data-del-att-edit="${escapeHtml(att.id)}" class="font-semibold text-red-600 hover:underline shrink-0">ลบภาพ</button>
                  </div>
                </div>`;
              })
              .join('')}
          </div>`;

    const metricsHtml = draft.studentMetrics
      .map(
        (m, idx) => `<div class="flex gap-2 rounded-lg border border-zinc-200 p-2.5">
          <div class="flex-1 space-y-1.5">
            <input type="text" data-metric-idx="${idx}" data-metric-field="label" placeholder="ชื่อตัวชี้วัด" value="${escapeHtml(m.label)}" class="w-full rounded border border-zinc-300 px-2 py-1 text-xs text-black" />
            <input type="text" data-metric-idx="${idx}" data-metric-field="value" placeholder="ค่าผลลัพธ์ (เช่น 92.5%)" value="${escapeHtml(m.value)}" class="w-full rounded border border-zinc-300 px-2 py-1 text-xs font-bold text-[#742B90]" />
          </div>
          <button type="button" data-del-metric="${idx}" aria-label="ลบสถิติ" class="self-start p-1 text-zinc-400 hover:text-red-600">
            ${iconSvg('trash-2', 'h-3.5 w-3.5')}
          </button>
        </div>`
      )
      .join('');

    container.innerHTML = `<form id="topic-edit-form" class="space-y-6">
      <div class="flex flex-col justify-between gap-4 rounded-xl border border-[#742B90]/30 bg-[#F7F1FA] p-5 sm:flex-row sm:items-center">
        <div>
          <div class="text-xs font-bold text-[#742B90]">โหมดแก้ไขข้อมูล (รูปแบบ edit.jpg) · ${escapeHtml(draft.domainTitle)}</div>
          <h2 class="mt-1 text-xl font-bold text-black">แก้ไขหมวด: ${escapeHtml(draft.menuTitle || 'ระบุชื่อหัวข้อ')}</h2>
        </div>
        <div class="flex items-center gap-2.5 shrink-0">
          <button type="button" data-edit-cancel="true" class="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-4 py-2 text-xs font-semibold text-black hover:bg-zinc-50">
            ${iconSvg('arrow-left', 'h-3.5 w-3.5')}
            <span>ยกเลิก</span>
          </button>
          <button type="submit" class="inline-flex items-center gap-1.5 rounded-lg bg-[#742B90] px-5 py-2 text-xs font-semibold text-white hover:bg-[#581E6E]">
            ${iconSvg('save', 'h-3.5 w-3.5')}
            <span>บันทึกข้อมูล</span>
          </button>
        </div>
      </div>

      <section class="rounded-xl border border-zinc-200 bg-white p-6 space-y-4">
        <h3 class="text-base font-bold text-[#742B90]">1. ข้อมูลหน้าปกหัวข้อ และรหัสฐานข้อมูล (menu_id)</h3>
        <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div class="sm:col-span-2">
            <label for="edit-menu-title" class="block text-xs font-semibold text-black">ชื่อหัวข้อ / เมนู *</label>
            <input id="edit-menu-title" type="text" value="${escapeHtml(draft.menuTitle)}" class="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm text-black focus:border-[#742B90] focus:outline-none" />
            ${errors.menuTitle ? `<p class="mt-1 text-xs text-red-600">${escapeHtml(errors.menuTitle)}</p>` : ''}
          </div>
          <div class="sm:col-span-2">
            <label for="edit-menu-id" class="block text-xs font-semibold text-black">รหัสเมนูสำหรับฐานข้อมูล (menu_id จากชื่อเมนู) *</label>
            <div class="mt-1 flex gap-2">
              <input id="edit-menu-id" type="text" value="${escapeHtml(draft.id)}" class="flex-1 rounded-lg border border-zinc-300 px-3 py-2 font-mono text-xs text-black focus:border-[#742B90] focus:outline-none" />
              <button type="button" id="edit-gen-id-btn" class="rounded-lg border border-[#742B90] bg-[#F7F1FA] px-3 py-2 text-xs font-semibold text-[#742B90] hover:bg-[#efe3f5] whitespace-nowrap">สร้าง ID จากชื่อเมนู</button>
            </div>
            ${errors.id ? `<p class="mt-1 text-xs text-red-600">${escapeHtml(errors.id)}</p>` : ''}
          </div>
          <div class="sm:col-span-2">
            <label for="edit-category-id" class="block text-xs font-semibold text-black">หมวดหมู่เมนู (Category)</label>
            <select id="edit-category-id" class="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm text-black">
              ${categories
                .map(
                  (cat) =>
                    `<option value="${escapeHtml(cat.id)}" ${draft.domainId === cat.id ? 'selected' : ''}>${escapeHtml(cat.title)} (${escapeHtml(formatCategoryIndicatorsLabel(cat.id, cat.indicatorsLabel))})</option>`
                )
                .join('')}
            </select>
          </div>
          <div>
            <label for="edit-academic-year" class="block text-xs font-semibold text-black">ปีการศึกษา *</label>
            <input id="edit-academic-year" type="text" value="${escapeHtml(draft.academicYear)}" class="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm text-black tabular-nums" />
            ${errors.academicYear ? `<p class="mt-1 text-xs text-red-600">${escapeHtml(errors.academicYear)}</p>` : ''}
          </div>
          <div>
            <label for="edit-fiscal-year" class="block text-xs font-semibold text-black">ปีงบประมาณ *</label>
            <input id="edit-fiscal-year" type="text" value="${escapeHtml(draft.fiscalYear)}" class="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm text-black tabular-nums" />
            ${errors.fiscalYear ? `<p class="mt-1 text-xs text-red-600">${escapeHtml(errors.fiscalYear)}</p>` : ''}
          </div>
          <div class="sm:col-span-2">
            <label for="edit-indicator-code" class="block text-xs font-semibold text-black">รหัสตัวชี้วัด</label>
            <input id="edit-indicator-code" type="text" value="${escapeHtml(draft.indicatorCode)}" class="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm text-black" />
          </div>
          <div class="sm:col-span-2">
            <label for="edit-status" class="block text-xs font-semibold text-black">สถานะความสมบูรณ์</label>
            <select id="edit-status" class="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm text-black">
              <option value="ครบถ้วน" ${draft.status === 'ครบถ้วน' ? 'selected' : ''}>ครบถ้วน</option>
              <option value="กำลังดำเนินการ" ${draft.status === 'กำลังดำเนินการ' ? 'selected' : ''}>กำลังดำเนินการ</option>
              <option value="รอตรวจสอบ" ${draft.status === 'รอตรวจสอบ' ? 'selected' : ''}>รอตรวจสอบ</option>
            </select>
          </div>
        </div>
      </section>

      <section class="rounded-xl border border-zinc-200 bg-white p-6 space-y-4">
        <h3 class="text-base font-bold text-[#742B90]">2. คำอธิบายและวัตถุประสงค์</h3>
        <div>
          <label for="edit-description" class="block text-xs font-semibold text-black">คำอธิบายหัวข้อ *</label>
          <textarea id="edit-description" rows="3" class="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm text-black focus:border-[#742B90] focus:outline-none">${escapeHtml(draft.description)}</textarea>
          ${errors.description ? `<p class="mt-1 text-xs text-red-600">${escapeHtml(errors.description)}</p>` : ''}
        </div>
        <div class="space-y-2">
          <div class="flex items-center justify-between">
            <label class="text-xs font-semibold text-black">รายการวัตถุประสงค์ *</label>
            <button type="button" id="edit-add-obj" class="inline-flex items-center gap-1 text-xs font-semibold text-[#742B90] hover:underline">
              ${iconSvg('plus', 'h-3.5 w-3.5')}
              <span>เพิ่มวัตถุประสงค์</span>
            </button>
          </div>
          ${objRowsHtml}
          ${errors.objectives ? `<p class="text-xs text-red-600">${escapeHtml(errors.objectives)}</p>` : ''}
        </div>
      </section>

      <section class="rounded-xl border border-zinc-200 bg-white p-6 space-y-4">
        <div class="flex items-center justify-between">
          <h3 class="text-base font-bold text-[#742B90]">3. ตารางสรุปรายการหลักฐาน</h3>
          <button type="button" id="edit-add-ev" class="inline-flex items-center gap-1.5 rounded-lg bg-[#742B90] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#581E6E]">
            ${iconSvg('file-plus', 'h-3.5 w-3.5')}
            <span>เพิ่มรายการหลักฐาน</span>
          </button>
        </div>
        <div class="space-y-3">${evidenceRowsHtml}</div>
      </section>

      <section class="rounded-xl border border-zinc-200 bg-white p-6 space-y-5">
        <div class="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <h3 class="text-base font-bold text-[#742B90]">4. ภาพหลักฐาน / PDF และลิงก์ Google Workspace &amp; Canva</h3>
          <div class="flex flex-wrap gap-2">
            <label class="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#742B90] bg-white px-3.5 py-2 text-xs font-semibold text-[#742B90] hover:bg-[#F7F1FA]">
              ${iconSvg('image-plus', 'h-4 w-4')}
              <span>อัปโหลดรูปภาพ / PDF (ในเครื่อง)</span>
              <input id="edit-local-upload" type="file" accept="image/*,.pdf" class="sr-only" />
            </label>
            <label class="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold text-white ${
              isAppsScriptConnected ? 'cursor-pointer bg-[#742B90] hover:bg-[#581E6E]' : 'cursor-not-allowed bg-zinc-400'
            }" title="${
              isAppsScriptConnected
                ? 'อัปโหลดไปยัง Google Drive ผ่าน Apps Script ทันที'
                : 'กรุณาตั้งค่า Web App URL ของ Apps Script ก่อนอัปโหลดขึ้น Drive'
            }">
              ${iconSvg('cloud-upload', 'h-4 w-4')}
              <span>${uploadingDrive ? 'กำลังอัปโหลด...' : 'อัปโหลดขึ้น Google Drive'}</span>
              <input id="edit-drive-upload" type="file" accept="image/*,.pdf" ${
                !isAppsScriptConnected || uploadingDrive ? 'disabled' : ''
              } class="sr-only" />
            </label>
          </div>
        </div>

        <div class="rounded-lg border border-zinc-200 bg-zinc-50/80 p-4 space-y-2.5">
          <div class="flex items-center gap-2 text-xs font-bold text-black">
            ${iconSvg('palette', 'h-4 w-4 text-[#00C4CC]')}
            <span>เชื่อมต่องานออกแบบและภาพหลักฐานจาก Canva</span>
          </div>
          <div class="grid gap-2.5 sm:grid-cols-12">
            <input id="canva-link-input" type="url" aria-label="ลิงก์งานออกแบบ Canva" placeholder="วางลิงก์ Canva (เช่น https://www.canva.com/design/.../view)" value="${escapeHtml(canvaLinkInput)}" class="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs text-black sm:col-span-6 focus:border-[#742B90] focus:outline-none" />
            <input id="canva-title-input" type="text" aria-label="ชื่องานออกแบบ Canva" placeholder="ชื่อภาพหลักฐาน / สื่อ Canva (ไม่บังคับ)" value="${escapeHtml(canvaTitleInput)}" class="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs text-black sm:col-span-4 focus:border-[#742B90] focus:outline-none" />
            <button type="button" id="edit-add-canva" class="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#742B90] px-3 py-2 text-xs font-semibold text-white hover:bg-[#581E6E] sm:col-span-2">
              ${iconSvg('plus', 'h-3.5 w-3.5')}
              <span>เพิ่มจาก Canva</span>
            </button>
          </div>
          ${canvaError ? `<p class="text-xs text-red-600">${escapeHtml(canvaError)}</p>` : ''}
        </div>

        ${uploadError ? `<div class="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">${escapeHtml(uploadError)}</div>` : ''}
        ${attGridHtml}

        <div class="grid gap-3 border-t border-zinc-100 pt-4 sm:grid-cols-2">
          <div>
            <label class="block text-xs font-semibold text-black">ลิงก์โฟลเดอร์ Google Drive</label>
            <input id="edit-drive-url" type="url" value="${escapeHtml(draft.workspaceLinks.driveFolderUrl)}" class="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-xs text-black" />
          </div>
          <div>
            <label class="block text-xs font-semibold text-black">ลิงก์ Google Sheets</label>
            <input id="edit-sheets-url" type="url" value="${escapeHtml(draft.workspaceLinks.sheetsUrl)}" class="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-xs text-black" />
          </div>
          <div>
            <label class="block text-xs font-semibold text-black">ลิงก์ Google Docs</label>
            <input id="edit-docs-url" type="url" value="${escapeHtml(draft.workspaceLinks.docsUrl)}" class="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-xs text-black" />
          </div>
          <div>
            <label class="block text-xs font-semibold text-black">ลิงก์ Google Slides</label>
            <input id="edit-slides-url" type="url" value="${escapeHtml(draft.workspaceLinks.slidesUrl)}" class="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-xs text-black" />
          </div>
          <div class="sm:col-span-2">
            <label class="block text-xs font-semibold text-black">ลิงก์ Canva (งานออกแบบ / สื่อการสอน / อินโฟกราฟิก)</label>
            <input id="edit-canva-url" type="url" placeholder="https://www.canva.com/design/..." value="${escapeHtml(draft.workspaceLinks.canvaUrl ?? '')}" class="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-xs text-black" />
          </div>
        </div>
      </section>

      <section class="rounded-xl border border-zinc-200 bg-white p-6 space-y-4">
        <div class="flex items-center justify-between">
          <h3 class="text-base font-bold text-[#742B90]">5. ผลลัพธ์ที่เกิดกับนักเรียน</h3>
          <button type="button" id="edit-add-metric" class="text-xs font-semibold text-[#742B90] hover:underline">+ เพิ่มตัวเลขสถิติ</button>
        </div>
        <div class="grid gap-3 sm:grid-cols-3">${metricsHtml}</div>
        <textarea id="edit-outcomes" rows="3" placeholder="สรุปผลลัพธ์เชิงคุณภาพและเชิงปริมาณที่เกิดกับผู้เรียน..." class="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm text-black">${escapeHtml(draft.studentOutcomes)}</textarea>
      </section>

      <section class="box-border rounded-xl border border-slate-200 bg-white p-6 text-slate-900 font-['Sarabun','Noto_Sans_Thai',sans-serif]">
        <div class="flex items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <span class="block text-xs font-medium text-slate-500">06. บทเรียนและการพัฒนาต่อเนื่อง</span>
            <h2 class="mt-1 text-lg font-semibold text-slate-900">การสะท้อนผลและแนวทางพัฒนาต่อยอด</h2>
          </div>
        </div>
        <div class="mt-4 grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-4">
          <div class="rounded-lg border border-slate-200 bg-slate-50/70 p-4">
            <h3 class="m-0 text-xs font-semibold text-[#065f46]">จุดเด่นและความสำเร็จ</h3>
            <textarea id="edit-reflection" rows="4" aria-label="จุดเด่นและความสำเร็จ" placeholder="ระบุจุดเด่นและปัจจัยความสำเร็จของการดำเนินงานในหมวดนี้..." class="mt-2 w-full rounded-md border border-slate-200 bg-white px-2.5 py-2 text-sm leading-relaxed text-slate-700 placeholder:text-slate-400 focus:border-[#742B90] focus:outline-none">${escapeHtml(draft.reflection)}</textarea>
          </div>
          <div class="rounded-lg border border-slate-200 bg-slate-50/70 p-4">
            <h3 class="m-0 text-xs font-semibold text-[#92400e]">สิ่งที่ควรปรับปรุงพัฒนา</h3>
            <textarea id="edit-improvement" rows="4" aria-label="สิ่งที่ควรปรับปรุงพัฒนา" placeholder="ระบุประเด็นปัญหา อุปสรรค หรือสิ่งที่ควรปรับปรุงพัฒนา..." class="mt-2 w-full rounded-md border border-slate-200 bg-white px-2.5 py-2 text-sm leading-relaxed text-slate-700 placeholder:text-slate-400 focus:border-[#742B90] focus:outline-none">${escapeHtml(draft.improvementNotes ?? '')}</textarea>
          </div>
          <div class="rounded-lg border border-slate-200 bg-slate-50/70 p-4">
            <h3 class="m-0 text-xs font-semibold text-[#1e3a8a]">แนวทางพัฒนาต่อยอด</h3>
            <textarea id="edit-next-steps" rows="4" aria-label="แนวทางพัฒนาต่อยอด" placeholder="ระบุแนวทางพัฒนาต่อยอดหรือการขยายผลในภาคเรียนถัดไป..." class="mt-2 w-full rounded-md border border-slate-200 bg-white px-2.5 py-2 text-sm leading-relaxed text-slate-700 placeholder:text-slate-400 focus:border-[#742B90] focus:outline-none">${escapeHtml(draft.nextSteps)}</textarea>
          </div>
        </div>
      </section>

      <div class="flex items-center justify-end gap-3 border-t border-zinc-200 pt-4">
        <button type="button" data-edit-cancel="true" class="rounded-lg border border-zinc-300 bg-white px-5 py-2.5 text-sm font-medium text-black hover:bg-zinc-50">ยกเลิก</button>
        <button type="submit" class="inline-flex items-center gap-2 rounded-lg bg-[#742B90] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#581E6E]">
          ${iconSvg('save', 'h-4 w-4')}
          <span>บันทึกการเปลี่ยนแปลง</span>
        </button>
      </div>
    </form>`;

    // Live bind array inputs without full re-render so focus stays smooth
    container.querySelectorAll<HTMLInputElement>('[data-obj-idx]').forEach((inp) => {
      inp.oninput = () => {
        const idx = Number(inp.dataset.objIdx);
        draft.objectives[idx] = inp.value;
      };
    });

    container.querySelectorAll<HTMLInputElement | HTMLSelectElement>('[data-ev-id]').forEach((el) => {
      const evId = el.dataset.evId;
      const field = el.dataset.evField as keyof EvidenceRow;
      el.oninput = () => {
        const row = draft.evidenceRows.find((r) => r.id === evId);
        if (row && field) {
          (row as unknown as Record<string, string>)[field] = el.value;
        }
      };
    });

    container.querySelectorAll<HTMLInputElement>('[data-att-caption-idx]').forEach((inp) => {
      inp.oninput = () => {
        const idx = Number(inp.dataset.attCaptionIdx);
        if (draft.attachments[idx]) draft.attachments[idx].caption = inp.value;
      };
    });

    container.querySelectorAll<HTMLInputElement>('[data-metric-idx]').forEach((inp) => {
      inp.oninput = () => {
        const idx = Number(inp.dataset.metricIdx);
        const field = inp.dataset.metricField as 'label' | 'value';
        if (draft.studentMetrics[idx]) draft.studentMetrics[idx][field] = inp.value;
      };
    });

    // Buttons
    container.querySelectorAll<HTMLButtonElement>('[data-edit-cancel]').forEach((btn) => {
      btn.onclick = () => actions.setEditingTopic(false);
    });

    const genBtn = container.querySelector<HTMLButtonElement>('#edit-gen-id-btn');
    if (genBtn) {
      genBtn.onclick = () => {
        syncDomToDraft();
        const otherIds = existingTopicIds.filter((id) => id !== topic.id);
        draft.id = generateMenuIdFromTitle(draft.menuTitle, otherIds);
        render();
      };
    }

    const addObjBtn = container.querySelector<HTMLButtonElement>('#edit-add-obj');
    if (addObjBtn) {
      addObjBtn.onclick = () => {
        syncDomToDraft();
        draft.objectives.push('');
        render();
      };
    }

    container.querySelectorAll<HTMLButtonElement>('[data-del-obj]').forEach((btn) => {
      btn.onclick = () => {
        syncDomToDraft();
        const idx = Number(btn.dataset.delObj);
        draft.objectives = draft.objectives.filter((_, i) => i !== idx);
        render();
      };
    });

    const addEvBtn = container.querySelector<HTMLButtonElement>('#edit-add-ev');
    if (addEvBtn) {
      addEvBtn.onclick = () => {
        syncDomToDraft();
        draft.evidenceRows.push({
          id: `ev-${Date.now()}`,
          title: '',
          fileType: 'PDF',
          recordedDate: new Date().toISOString().slice(0, 10),
          linkUrl: '',
          status: 'ครบถ้วน',
          note: '',
        });
        render();
      };
    }

    container.querySelectorAll<HTMLButtonElement>('[data-del-ev]').forEach((btn) => {
      btn.onclick = () => {
        syncDomToDraft();
        const row = draft.evidenceRows.find((r) => r.id === btn.dataset.delEv);
        if (!row) return;
        actions.openConfirm({
          title: 'ยืนยันการลบรายการหลักฐาน',
          description: `ต้องการลบ "${row.title || 'รายการหลักฐานนี้'}" ออกจากตารางหรือไม่?`,
          confirmLabel: 'ลบรายการ',
          onConfirm: () => {
            draft.evidenceRows = draft.evidenceRows.filter((r) => r.id !== row.id);
            render();
          },
        });
      };
    });

    const localUpload = container.querySelector<HTMLInputElement>('#edit-local-upload');
    if (localUpload) {
      localUpload.onchange = async () => {
        const file = localUpload.files?.[0];
        if (!file) return;
        syncDomToDraft();
        uploadError = '';
        const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
        const dataUrl = await readFileAsDataUrl(file);
        draft.attachments.push({
          id: `att-${Date.now()}`,
          name: file.name,
          kind: isPdf ? 'pdf' : 'image',
          url: dataUrl,
          uploadedAt: new Date().toISOString().slice(0, 10),
          caption: isPdf ? 'เอกสาร PDF หลักฐาน' : 'ภาพถ่ายหลักฐานประกอบการประเมิน',
        });
        render();
      };
    }

    const driveUpload = container.querySelector<HTMLInputElement>('#edit-drive-upload');
    if (driveUpload) {
      driveUpload.onchange = () => {
        const file = driveUpload.files?.[0];
        if (!file) return;
        actions.requestAppsScriptPassword(async (scriptPassword) => {
          syncDomToDraft();
          uploadingDrive = true;
          uploadError = '';
          render();
          try {
            const uploaded = await uploadFileToDrive(
              appsScriptUrl,
              file,
              driveFolderId,
              scriptPassword
            );
            const isPdf = uploaded.mimeType === 'application/pdf';
            const previewUrl = isPdf
              ? uploaded.webViewLink || 'https://drive.google.com'
              : await readFileAsDataUrl(file);
            draft.attachments.push({
              id: `att-drive-${Date.now()}`,
              name: uploaded.name,
              kind: isPdf ? 'pdf' : 'image',
              url: previewUrl,
              driveFileId: uploaded.id,
              uploadedAt: new Date().toISOString().slice(0, 10),
              caption: 'ซิงค์และจัดเก็บบน Google Drive',
            });
          } catch (err) {
            uploadError = err instanceof Error ? err.message : 'อัปโหลดไปยัง Google Drive ไม่สำเร็จ';
          } finally {
            uploadingDrive = false;
            driveUpload.value = '';
            render();
          }
        });
      };
    }

    const addCanvaBtn = container.querySelector<HTMLButtonElement>('#edit-add-canva');
    if (addCanvaBtn) {
      addCanvaBtn.onclick = () => {
        syncDomToDraft();
        const normalized = normalizeCanvaUrls(canvaLinkInput);
        if (!normalized.valid) {
          canvaError = normalized.error || 'ลิงก์ Canva ไม่ถูกต้อง';
          render();
          return;
        }
        canvaError = '';
        const nextTitle = canvaTitleInput.trim() || 'งานออกแบบหลักฐานจาก Canva';
        draft.attachments.push({
          id: `att-canva-${Date.now()}`,
          name: nextTitle,
          kind: 'canva',
          url: normalized.viewUrl,
          embedUrl: normalized.embedUrl,
          uploadedAt: new Date().toISOString().slice(0, 10),
          caption: 'เชื่อมต่องานออกแบบและภาพหลักฐานจาก Canva',
        });
        if (!draft.workspaceLinks.canvaUrl?.trim()) {
          draft.workspaceLinks.canvaUrl = normalized.viewUrl;
        }
        canvaLinkInput = '';
        canvaTitleInput = '';
        render();
      };
    }

    container.querySelectorAll<HTMLButtonElement>('[data-del-att-edit]').forEach((btn) => {
      btn.onclick = () => {
        syncDomToDraft();
        const att = draft.attachments.find((a) => a.id === btn.dataset.delAttEdit);
        if (!att) return;
        actions.openConfirm({
          title: 'ยืนยันการลบไฟล์ภาพ / PDF',
          description: `ต้องการลบไฟล์ "${att.name}" ออกจากหมวดนี้หรือไม่?`,
          confirmLabel: 'ลบไฟล์',
          onConfirm: async () => {
            draft.attachments = draft.attachments.filter((a) => a.id !== att.id);
            await actions.deleteAttachment(topic.id, att);
            render();
          },
        });
      };
    });

    const addMetricBtn = container.querySelector<HTMLButtonElement>('#edit-add-metric');
    if (addMetricBtn) {
      addMetricBtn.onclick = () => {
        syncDomToDraft();
        draft.studentMetrics.push({ label: '', value: '' });
        render();
      };
    }

    container.querySelectorAll<HTMLButtonElement>('[data-del-metric]').forEach((btn) => {
      btn.onclick = () => {
        syncDomToDraft();
        const idx = Number(btn.dataset.delMetric);
        draft.studentMetrics = draft.studentMetrics.filter((_, i) => i !== idx);
        render();
      };
    });

    const form = container.querySelector<HTMLFormElement>('#topic-edit-form');
    if (form) {
      form.onsubmit = (e) => {
        e.preventDefault();
        syncDomToDraft();
        const trimmedId = draft.id.trim();
        const otherIds = existingTopicIds.filter((id) => id !== topic.id);
        const validation = validateKmTopic({ ...draft, id: trimmedId });
        if (trimmedId && otherIds.includes(trimmedId)) {
          validation.valid = false;
          validation.errors.id = 'รหัสเมนู (menu_id) นี้ถูกใช้งานในเมนูอื่นแล้ว';
        }
        if (!validation.valid) {
          errors = validation.errors;
          render();
          return;
        }
        errors = {};
        const selectedCategory = categories.find((c) => c.id === draft.domainId);
        actions.saveTopic(
          {
            ...draft,
            id: trimmedId,
            domainTitle: selectedCategory?.title ?? draft.domainTitle,
            indicatorCountLabel: selectedCategory?.indicatorsLabel ?? draft.indicatorCountLabel,
            objectives: draft.objectives.map((o) => o.trim()).filter(Boolean),
            updatedAt: new Date().toISOString().slice(0, 10),
          },
          topic.id
        );
      };
    }
  };

  render();
}
