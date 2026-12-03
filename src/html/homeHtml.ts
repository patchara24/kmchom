import { AnnouncementItem, ScheduleSlot, WorkloadItem } from '../types/km';
import { buildBriefScheduleRows, collectHomeActivityPhotos } from '../utils/homeHelpers';
import { computeDashboardMetrics } from '../utils/kmLogic';
import { AppActions, escapeHtml, readFileAsDataUrl, safeUrl } from './dom';
import { iconSvg } from './icons';

let showAnnAddForm = false;

export function mountHomeMainView(container: HTMLElement, actions: AppActions): void {
  const render = () => {
    const state = actions.getState();
    const readOnly = actions.isReadOnlyMode();
    const metrics = computeDashboardMetrics(state);
    const scheduleRows = buildBriefScheduleRows(state.schedule, 4);
    const activityPhotos = collectHomeActivityPhotos(state.topics, 4);
    const announcements = state.announcements ?? [];
    const sortedCategories = [...state.categories].sort((a, b) => a.sortOrder - b.sortOrder);

    const domainCardsHtml = sortedCategories
      .slice(0, 4)
      .map((cat, idx) => {
        const domTopics = state.topics.filter((t) => t.domainId === cat.id);
        const firstTopic = domTopics[0];
        const iconName =
          idx === 0
            ? 'learning-mgmt'
            : idx === 1
              ? 'student-dev'
              : idx === 2
                ? 'teacher-prof-dev'
                : 'student-support-sys';
        return `<button
          type="button"
          ${
            firstTopic
              ? `data-open-topic="${escapeHtml(firstTopic.id)}"`
              : `data-nav="home-dashboard"`
          }
          class="group flex flex-col justify-between rounded-2xl border border-[#D5B9E1] bg-white p-4 text-left shadow-sm transition hover:border-[#814297] hover:bg-[#FAF6FB]"
        >
          <div>
            <div class="flex items-center justify-between gap-2">
              <span class="inline-flex items-center gap-1.5 rounded-lg bg-[#F4ECF7] px-2.5 py-1 text-[11px] font-bold text-[#742B90]">
                ${iconSvg(iconName, 'h-3.5 w-3.5')}
                ${escapeHtml(cat.indicatorsLabel)}
              </span>
              <span class="text-xs font-semibold text-zinc-500 tabular-nums">${domTopics.length} เมนู</span>
            </div>
            <h2 class="mt-2.5 text-sm font-bold leading-snug text-[#2A0F35] group-hover:text-[#742B90]">
              ${escapeHtml(cat.title)}
            </h2>
          </div>
          <div class="mt-3 flex items-center justify-between text-xs font-semibold text-[#814297]">
            <span>${firstTopic ? escapeHtml(`เปิดดู: ${firstTopic.menuTitle}`) : 'เปิดดูหมวดหมู่'}</span>
            ${iconSvg('arrow-right', 'h-4 w-4 transition-transform group-hover:translate-x-0.5')}
          </div>
        </button>`;
      })
      .join('');

    const briefScheduleHtml =
      scheduleRows.length === 0
        ? `<div class="py-8 text-center text-xs text-zinc-500">ยังไม่มีข้อมูลตารางสอน</div>`
        : `<table class="w-full border-collapse text-center text-xs">
            <thead>
              <tr class="bg-[#F4ECF7] text-[#431853]">
                <th class="border border-[#D5B9E1] px-2.5 py-2 font-bold">เวลา / วัน</th>
                <th class="border border-[#D5B9E1] px-2 py-2 font-bold">จันทร์</th>
                <th class="border border-[#D5B9E1] px-2 py-2 font-bold">อังคาร</th>
                <th class="border border-[#D5B9E1] px-2 py-2 font-bold">พุธ</th>
                <th class="border border-[#D5B9E1] px-2 py-2 font-bold">พฤหัสบดี</th>
                <th class="border border-[#D5B9E1] px-2 py-2 font-bold">ศุกร์</th>
              </tr>
            </thead>
            <tbody>
              ${scheduleRows
                .map(
                  (row) => `<tr class="hover:bg-[#FAF6FB]">
                    <td class="border border-[#E7D8EF] px-2.5 py-2 font-semibold text-[#2A0F35] whitespace-nowrap">${escapeHtml(row.timeSlot)}</td>
                    ${(['จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์'] as const)
                      .map((day) => {
                        const val = row.days[day];
                        return `<td class="border border-[#E7D8EF] px-2 py-2 font-medium ${
                          val === '-' ? 'text-zinc-400' : 'font-semibold text-[#742B90]'
                        }">${escapeHtml(val)}</td>`;
                      })
                      .join('')}
                  </tr>`
                )
                .join('')}
            </tbody>
          </table>`;

    const addFormHtml =
      showAnnAddForm && !readOnly
        ? `<form id="home-ann-form" class="space-y-2 rounded-xl border border-[#B98CCA] bg-[#FAF6FB] p-3">
            <div>
              <label for="home-ann-title" class="block text-[11px] font-semibold text-[#431853]">หัวข้อข่าวสาร / กิจกรรม</label>
              <input id="home-ann-title" type="text" placeholder="เช่น ประชุม PLC ประจำเดือน" class="mt-1 w-full rounded-lg border border-[#D5B9E1] bg-white px-2.5 py-1.5 text-xs text-black focus:border-[#742B90] focus:outline-none" />
            </div>
            <div class="grid grid-cols-2 gap-2">
              <div>
                <label for="home-ann-date" class="block text-[11px] font-semibold text-[#431853]">วันที่ / ช่วงเวลา</label>
                <input id="home-ann-date" type="text" value="ภาคเรียนที่ 1/2569" class="mt-1 w-full rounded-lg border border-[#D5B9E1] bg-white px-2.5 py-1.5 text-xs text-black focus:border-[#742B90] focus:outline-none" />
              </div>
              <div>
                <label for="home-ann-summary" class="block text-[11px] font-semibold text-[#431853]">รายละเอียดสั้น</label>
                <input id="home-ann-summary" type="text" placeholder="รายละเอียดเพิ่มเติม" class="mt-1 w-full rounded-lg border border-[#D5B9E1] bg-white px-2.5 py-1.5 text-xs text-black focus:border-[#742B90] focus:outline-none" />
              </div>
            </div>
            <p id="home-ann-error" class="hidden text-[11px] font-semibold text-red-600"></p>
            <div class="flex justify-end gap-2">
              <button type="button" id="home-ann-cancel" class="rounded-lg border border-zinc-300 bg-white px-2.5 py-1 text-xs font-semibold text-zinc-700 hover:bg-zinc-50">ยกเลิก</button>
              <button type="submit" class="rounded-lg bg-[#742B90] px-3 py-1 text-xs font-semibold text-white hover:bg-[#5B2072]">บันทึกข่าว</button>
            </div>
          </form>`
        : '';

    const announcementsListHtml =
      announcements.length === 0
        ? `<div class="py-6 text-center text-xs text-zinc-500">ยังไม่มีประกาศข่าวสารในขณะนี้</div>`
        : announcements
            .map(
              (ann) => `<div class="flex items-start justify-between gap-2 rounded-xl border border-[#E7D8EF] bg-[#FAF6FB]/60 p-2.5 transition hover:border-[#B98CCA]">
                <button
                  type="button"
                  ${
                    ann.targetTopicId
                      ? `data-open-topic="${escapeHtml(ann.targetTopicId)}"`
                      : `data-nav="${escapeHtml(ann.targetSection ?? 'home-dashboard')}"`
                  }
                  class="min-w-0 flex-1 text-left"
                >
                  <div class="flex items-center gap-1.5 text-[11px] font-semibold text-[#742B90]">
                    <span class="inline-block h-2 w-2 shrink-0 rounded-full bg-[#9A5DAE]"></span>
                    <span>${escapeHtml(ann.dateLabel)}</span>
                  </div>
                  <div class="mt-0.5 text-xs font-bold text-[#2A0F35] hover:text-[#742B90]">${escapeHtml(ann.title)}</div>
                  <p class="mt-0.5 line-clamp-2 text-[11px] text-zinc-600">${escapeHtml(ann.summary)}</p>
                </button>
                ${
                  !readOnly
                    ? `<button type="button" data-delete-ann="${escapeHtml(ann.id)}" aria-label="ลบข่าว ${escapeHtml(ann.title)}" class="shrink-0 rounded-lg p-1 text-zinc-400 transition hover:bg-red-50 hover:text-red-600">
                        ${iconSvg('trash-2', 'h-3.5 w-3.5')}
                      </button>`
                    : ''
                }
              </div>`
            )
            .join('');

    const photosHtml =
      activityPhotos.length === 0
        ? ''
        : `<section class="overflow-hidden rounded-2xl border border-[#D5B9E1] bg-white shadow-sm">
            <div class="flex items-center justify-between gap-2 bg-gradient-to-r from-[#742B90] to-[#9A5DAE] px-4 py-3 text-white">
              <div class="flex items-center gap-2 text-sm font-bold">
                ${iconSvg('camera', 'h-4 w-4 text-[#FDE68A]')}
                <span>ภาพกิจกรรมและหลักฐานประกอบการเรียนรู้</span>
              </div>
              <button type="button" data-nav="home-dashboard" class="rounded-lg bg-white/15 px-2.5 py-1 text-xs font-semibold text-white transition hover:bg-white/25">ดูคลังทั้งหมด</button>
            </div>
            <div class="grid grid-cols-2 gap-3 p-3 ${activityPhotos.length === 4 ? 'sm:grid-cols-4' : 'sm:grid-cols-3'}">
              ${activityPhotos
                .map(
                  (photo) => `<button
                    type="button"
                    data-open-topic="${escapeHtml(photo.topicId)}"
                    class="group overflow-hidden rounded-xl border border-[#E7D8EF] bg-[#FAF6FB] text-left transition hover:border-[#814297]"
                  >
                    <div class="aspect-[16/10] w-full overflow-hidden bg-zinc-100">
                      <img src="${escapeHtml(safeUrl(photo.url))}" alt="${escapeHtml(photo.caption)}" referrerpolicy="no-referrer" class="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105" />
                    </div>
                    <div class="p-2">
                      <div class="truncate text-xs font-bold text-[#2A0F35]">${escapeHtml(photo.caption)}</div>
                      <div class="truncate text-[11px] text-[#742B90]">${escapeHtml(photo.topicTitle)}</div>
                    </div>
                  </button>`
                )
                .join('')}
            </div>
          </section>`;

    container.innerHTML = `<div class="space-y-6">
      <!-- แบนเนอร์หน้าแรก (head300_6401f763.png ความสูง 275px) -->
      <section class="overflow-hidden rounded-2xl border-[1.5px] border-[#B98CCA] bg-white shadow-[0_4px_20px_-2px_rgba(116,43,144,0.08)]">
        <div class="relative h-[180px] w-full overflow-hidden bg-[#5B2072] sm:h-[250px] lg:h-[275px]">
          <img
            src="/assets/aistudio/head300_6401f763.png"
            alt=""
            aria-hidden="true"
            class="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-50 blur-md"
          />
          <img
            src="/assets/aistudio/head300_6401f763.png"
            alt="แบนเนอร์ระบบจัดการความรู้ Teacher KMS ${escapeHtml(state.profile.fullName)} โรงเรียนนครสวรรค์"
            class="relative z-10 h-full w-full object-contain object-center"
          />
        </div>

        <div class="grid grid-cols-2 divide-y divide-[#E7D8EF] border-t border-[#D5B9E1] bg-[#FAF6FB] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
          <button type="button" data-nav="home-dashboard" class="flex items-center justify-between gap-2 p-4 text-left transition hover:bg-[#F4ECF7]">
            <div>
              <div class="text-[11px] font-semibold text-[#742B90]">Dashboard KM</div>
              <div class="mt-0.5 text-lg font-bold text-[#2A0F35] tabular-nums">${metrics.completionPercent}% สมบูรณ์</div>
              <div class="text-[11px] text-zinc-600 tabular-nums">${metrics.completedMenus} / ${metrics.totalMenus} เมนู</div>
            </div>
            ${iconSvg('layout-dashboard', 'h-5 w-5 shrink-0 text-[#814297]')}
          </button>

          <button type="button" data-nav="profile-personal" class="flex items-center justify-between gap-2 p-4 text-left transition hover:bg-[#F4ECF7]">
            <div>
              <div class="text-[11px] font-semibold text-[#742B90]">PROFILE ครู คศ.3</div>
              <div class="mt-0.5 truncate text-sm font-bold text-[#2A0F35]">${escapeHtml(state.profile.fullName)}</div>
              <div class="text-[11px] text-zinc-600">ประวัติและรายวิชาที่สอน</div>
            </div>
            ${iconSvg('user', 'h-5 w-5 shrink-0 text-[#814297]')}
          </button>

          <button type="button" data-nav="home-schedule" class="flex items-center justify-between gap-2 p-4 text-left transition hover:bg-[#F4ECF7]">
            <div>
              <div class="text-[11px] font-semibold text-[#742B90]">ตารางสอน</div>
              <div class="mt-0.5 text-lg font-bold text-[#2A0F35] tabular-nums">${state.schedule.length} คาบสอน</div>
              <div class="text-[11px] text-zinc-600">ภาคเรียนที่ 1 / 2569</div>
            </div>
            ${iconSvg('calendar', 'h-5 w-5 shrink-0 text-[#814297]')}
          </button>

          <button type="button" data-nav="home-workload" class="flex items-center justify-between gap-2 p-4 text-left transition hover:bg-[#F4ECF7]">
            <div>
              <div class="text-[11px] font-semibold text-[#742B90]">ภาระงานรวม</div>
              <div class="mt-0.5 text-lg font-bold text-[#2A0F35] tabular-nums">${metrics.totalTeachingHours} ชม./สัปดาห์</div>
              <div class="text-[11px] text-zinc-600">หลักฐาน ${metrics.totalEvidenceRows} รายการ</div>
            </div>
            ${iconSvg('clipboard-list', 'h-5 w-5 shrink-0 text-[#814297]')}
          </button>
        </div>
      </section>

      <section class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">${domainCardsHtml}</section>

      <section class="grid gap-6 lg:grid-cols-12">
        <div class="overflow-hidden rounded-2xl border border-[#D5B9E1] bg-white shadow-sm lg:col-span-7">
          <div class="flex items-center justify-between gap-2 bg-gradient-to-r from-[#742B90] to-[#9A5DAE] px-4 py-3 text-white">
            <div class="flex items-center gap-2 text-sm font-bold">
              ${iconSvg('calendar', 'h-4 w-4 text-[#FDE68A]')}
              <span>ตารางสอน ภาคเรียนที่ 1 ปีการศึกษา 2569</span>
            </div>
            <button type="button" data-nav="home-schedule" class="rounded-lg bg-white/15 px-2.5 py-1 text-xs font-semibold text-white transition hover:bg-white/25">ดูทั้งหมด</button>
          </div>
          <div class="overflow-x-auto p-3">${briefScheduleHtml}</div>
        </div>

        <div class="overflow-hidden rounded-2xl border border-[#D5B9E1] bg-white shadow-sm lg:col-span-5">
          <div class="flex items-center justify-between gap-2 bg-gradient-to-r from-[#742B90] to-[#9A5DAE] px-4 py-3 text-white">
            <div class="flex items-center gap-2 text-sm font-bold">
              ${iconSvg('megaphone', 'h-4 w-4 text-[#FDE68A]')}
              <span>ข่าวสารและกิจกรรม</span>
            </div>
            ${
              !readOnly
                ? `<button type="button" id="home-toggle-ann-form" class="inline-flex items-center gap-1 rounded-lg bg-white/15 px-2.5 py-1 text-xs font-semibold text-white transition hover:bg-white/25">
                    ${iconSvg('plus', 'h-3.5 w-3.5')}
                    <span>เพิ่มข่าว</span>
                  </button>`
                : ''
            }
          </div>
          <div class="space-y-2.5 p-3">
            ${addFormHtml}
            ${announcementsListHtml}
          </div>
        </div>
      </section>

      ${photosHtml}
    </div>`;

    // Bind interactive DOM events inside HomeMainView
    const toggleBtn = container.querySelector<HTMLButtonElement>('#home-toggle-ann-form');
    if (toggleBtn) {
      toggleBtn.onclick = () => {
        showAnnAddForm = !showAnnAddForm;
        render();
      };
    }

    const cancelBtn = container.querySelector<HTMLButtonElement>('#home-ann-cancel');
    if (cancelBtn) {
      cancelBtn.onclick = () => {
        showAnnAddForm = false;
        render();
      };
    }

    const annForm = container.querySelector<HTMLFormElement>('#home-ann-form');
    if (annForm) {
      annForm.onsubmit = (e) => {
        e.preventDefault();
        const titleInput = container.querySelector<HTMLInputElement>('#home-ann-title');
        const dateInput = container.querySelector<HTMLInputElement>('#home-ann-date');
        const summaryInput = container.querySelector<HTMLInputElement>('#home-ann-summary');
        const errEl = container.querySelector<HTMLElement>('#home-ann-error');

        const title = titleInput?.value.trim() ?? '';
        if (!title) {
          if (errEl) {
            errEl.textContent = 'กรุณากรอกหัวข้อข่าวสารหรือกิจกรรม';
            errEl.classList.remove('hidden');
          }
          return;
        }
        const created: AnnouncementItem = {
          id: `ann-${Date.now()}`,
          title,
          summary: summaryInput?.value.trim() || 'ประกาศแจ้งข่าวสารและกิจกรรม Teacher KMS',
          dateLabel: dateInput?.value.trim() || 'ล่าสุด',
          targetSection: 'home-dashboard',
        };
        showAnnAddForm = false;
        actions.updateAnnouncements([created, ...announcements]);
      };
    }

    container.querySelectorAll<HTMLButtonElement>('[data-delete-ann]').forEach((btn) => {
      btn.onclick = () => {
        const id = btn.dataset.deleteAnn;
        if (!id) return;
        actions.updateAnnouncements(announcements.filter((item) => item.id !== id));
      };
    });
  };

  render();
}

export function mountDashboardView(container: HTMLElement, actions: AppActions): void {
  const state = actions.getState();
  const readOnly = actions.isReadOnlyMode();
  const metrics = computeDashboardMetrics(state);
  const recentTopics = [...state.topics]
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, 5);

  const domainGridHtml = metrics.domainStats
    .map((dom) => {
      const items = state.topics.filter((t) => t.domainId === dom.domainId);
      const listHtml =
        items.length === 0
          ? `<div class="p-5 text-center text-xs text-zinc-500">ยังไม่มีเมนูในหมวดหมู่นี้</div>`
          : `<ul class="divide-y divide-zinc-100 p-2">
              ${items
                .map(
                  (item) => `<li>
                    <button
                      type="button"
                      data-open-topic="${escapeHtml(item.id)}"
                      class="flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left text-sm transition-colors hover:bg-zinc-50"
                    >
                      <div class="min-w-0">
                        <div class="truncate font-medium text-black">${escapeHtml(item.menuTitle)}</div>
                        <div class="text-xs text-zinc-500">
                          <span class="font-mono text-[11px]">${escapeHtml(item.id)}</span> · ${item.evidenceRows.length} หลักฐาน · ${escapeHtml(item.status)}
                        </div>
                      </div>
                      ${iconSvg('arrow-right', 'h-4 w-4 shrink-0 text-zinc-400')}
                    </button>
                  </li>`
                )
                .join('')}
            </ul>`;
      return `<div class="flex flex-col rounded-xl border border-zinc-200 bg-white">
        <div class="border-b border-zinc-200 bg-[#F7F1FA] px-5 py-4">
          <div class="text-xs font-semibold text-[#742B90]">
            ${escapeHtml(dom.indicatorsLabel)} · ${dom.menuCount} เมนู · ${dom.evidenceCount} หลักฐาน
          </div>
          <h4 class="mt-1 text-base font-bold text-black">${escapeHtml(dom.title)}</h4>
        </div>
        ${listHtml}
      </div>`;
    })
    .join('');

  const recentRowsHtml = recentTopics
    .map(
      (topic) => `<tr class="hover:bg-zinc-50">
        <td class="px-5 py-3">
          <button type="button" data-open-topic="${escapeHtml(topic.id)}" class="font-semibold text-[#742B90] hover:underline text-left">${escapeHtml(topic.menuTitle)}</button>
        </td>
        <td class="px-4 py-3 text-xs text-zinc-600">${escapeHtml(topic.indicatorCode)}</td>
        <td class="px-4 py-3 text-right tabular-nums font-mono text-xs text-black">${topic.evidenceRows.length}</td>
        <td class="px-4 py-3 text-xs text-black">${escapeHtml(topic.status)}</td>
        <td class="px-5 py-3 text-right tabular-nums font-mono text-xs text-zinc-500">${escapeHtml(topic.updatedAt)}</td>
      </tr>`
    )
    .join('');

  container.innerHTML = `<div class="space-y-8">
    <section class="overflow-hidden rounded-xl border border-zinc-200 bg-white">
      <div class="relative min-h-[270px] w-full bg-zinc-900 sm:h-64">
        <img
          src="${escapeHtml(safeUrl(state.headerBannerUrl))}"
          alt="ภาพส่วนหัวระบบ KM โรงเรียนนครสวรรค์ (head1024.jpg)"
          referrerpolicy="no-referrer"
          class="absolute inset-0 h-full w-full object-cover"
        />
        <div class="absolute inset-0 bg-gradient-to-t from-black/85 via-black/55 to-black/25"></div>
        <div class="absolute bottom-0 left-0 right-0 flex flex-col justify-between gap-4 p-6 text-white sm:flex-row sm:items-end">
          <div>
            <div class="text-xs font-medium text-white/85">
              โรงเรียนนครสวรรค์ · กลุ่มสาระการเรียนรู้วิทยาศาสตร์และเทคโนโลยี
            </div>
            <h2 class="mt-1 text-2xl font-bold tracking-tight text-white sm:text-3xl">
              ระบบจัดการความรู้ (KM) ครู คศ.3
            </h2>
            <p class="mt-1 text-sm text-white/90">
              ${escapeHtml(state.profile.fullName)} · ${escapeHtml(state.profile.academicStanding)}
            </p>
          </div>
          ${
            !readOnly
              ? `<label class="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-white/95 px-3.5 py-2 text-xs font-semibold text-black hover:bg-white shrink-0">
                  ${iconSvg('image-plus', 'h-4 w-4 text-[#742B90]')}
                  <span>เปลี่ยนภาพหัวเว็บ (head1024.jpg)</span>
                  <input id="dash-banner-input" type="file" accept="image/*" class="sr-only" />
                </label>`
              : ''
          }
        </div>
      </div>

      <div class="grid grid-cols-2 divide-y divide-zinc-200 border-t border-zinc-200 sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        <div class="p-5">
          <div class="text-xs font-medium text-zinc-500">โครงสร้างหมวดหมู่และเมนู</div>
          <div class="mt-1 text-2xl font-bold text-black tabular-nums">${metrics.domainStats.length} หมวดหมู่</div>
          <div class="mt-0.5 text-xs text-zinc-600 tabular-nums">ทั้งหมด ${metrics.totalMenus} เมนูในฐานข้อมูล</div>
        </div>
        <div class="p-5">
          <div class="text-xs font-medium text-zinc-500">ความสมบูรณ์คลัง KM</div>
          <div class="mt-1 text-2xl font-bold text-[#742B90] tabular-nums">${metrics.completionPercent}%</div>
          <div class="mt-0.5 text-xs text-zinc-600 tabular-nums">เสร็จสมบูรณ์ ${metrics.completedMenus} / ${metrics.totalMenus} เมนู</div>
        </div>
        <div class="p-5">
          <div class="text-xs font-medium text-zinc-500">รายการหลักฐานทั้งหมด</div>
          <div class="mt-1 text-2xl font-bold text-black tabular-nums">${metrics.totalEvidenceRows} รายการ</div>
          <div class="mt-0.5 text-xs text-zinc-600 tabular-nums">ภาพและไฟล์แนบ ${metrics.totalAttachments} ไฟล์</div>
        </div>
        <div class="p-5">
          <div class="text-xs font-medium text-zinc-500">ภาระงานรวมต่อสัปดาห์</div>
          <div class="mt-1 text-2xl font-bold text-black tabular-nums">${metrics.totalTeachingHours} ชม.</div>
          <div class="mt-0.5 text-xs text-zinc-600">ตามตารางสอนและงานพิเศษ</div>
        </div>
      </div>
    </section>

    <section>
      <div class="mb-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 class="text-lg font-bold text-black">
            โครงสร้างหมวดหมู่และเมนู (${metrics.domainStats.length} หมวดหมู่ · ${metrics.totalMenus} เมนู)
          </h3>
          <p class="text-sm text-zinc-600">
            ${
              readOnly
                ? 'คลิกที่แต่ละเมนูเพื่อเปิดดูรายงานและเอกสารหลักฐาน'
                : 'คลิกที่แต่ละเมนูเพื่อเปิดดูรายงาน หรือไปที่จัดการฐานข้อมูลเพื่อเพิ่ม ลบ แก้ไขหมวดหมู่และเมนู'
            }
          </p>
        </div>
        ${
          !readOnly
            ? `<button type="button" data-nav="database-xlsx" class="inline-flex items-center gap-2 rounded-lg border border-zinc-300 bg-white px-3.5 py-2 text-xs font-semibold text-black hover:border-[#742B90] hover:text-[#742B90] whitespace-nowrap shrink-0">
                ${iconSvg('file-spreadsheet', 'h-4 w-4')}
                <span>จัดการฐานข้อมูล Google Sheets (6 ชีต)</span>
              </button>`
            : ''
        }
      </div>
      <div class="grid gap-5 lg:grid-cols-3">${domainGridHtml}</div>
    </section>

    <section class="grid gap-6 lg:grid-cols-3">
      <div class="rounded-xl border border-zinc-200 bg-white lg:col-span-2">
        <div class="border-b border-zinc-200 px-5 py-4">
          <h3 class="text-base font-bold text-black">หมวดหัวข้อที่อัปเดตล่าสุด</h3>
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-left text-sm">
            <thead>
              <tr class="border-b border-zinc-200 bg-zinc-50 text-xs font-semibold text-zinc-600">
                <th class="px-5 py-3">หมวดหัวข้อ</th>
                <th class="px-4 py-3">ด้าน</th>
                <th class="px-4 py-3 text-right">หลักฐาน</th>
                <th class="px-4 py-3">สถานะ</th>
                <th class="px-5 py-3 text-right">วันที่แก้ไข</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-zinc-100">${recentRowsHtml}</tbody>
          </table>
        </div>
      </div>

      <div class="flex flex-col justify-between rounded-xl border border-zinc-200 bg-white p-5">
        <div>
          <h3 class="text-base font-bold text-black">ทางลัดเชื่อมต่อระบบ</h3>
          <p class="mt-1 text-xs leading-relaxed text-zinc-600">
            จัดการตารางสอน ภาระงาน และซิงค์ข้อมูล Google Sheets / Google Drive
          </p>
          <div class="mt-4 space-y-2.5">
            <button type="button" data-nav="home-schedule" class="flex w-full items-center justify-between rounded-lg border border-zinc-200 px-3.5 py-2.5 text-sm font-medium text-black hover:border-[#742B90] hover:bg-[#F7F1FA]">
              <span class="flex items-center gap-2.5">${iconSvg('calendar', 'h-4 w-4 text-[#742B90]')} ตารางสอน</span>
              ${iconSvg('arrow-right', 'h-4 w-4 text-zinc-400')}
            </button>
            ${
              !readOnly
                ? `<button type="button" data-nav="workspace-sync" class="flex w-full items-center justify-between rounded-lg border border-zinc-200 px-3.5 py-2.5 text-sm font-medium text-black hover:border-[#742B90] hover:bg-[#F7F1FA]">
                    <span class="flex items-center gap-2.5">${iconSvg('folder-open', 'h-4 w-4 text-[#742B90]')} ซิงค์ Google Sheets &amp; Drive</span>
                    ${iconSvg('arrow-right', 'h-4 w-4 text-zinc-400')}
                  </button>
                  <button type="button" data-nav="database-xlsx" class="flex w-full items-center justify-between rounded-lg bg-[#742B90] px-3.5 py-2.5 text-sm font-semibold text-white hover:bg-[#581E6E]">
                    <span>จัดการฐานข้อมูล 6 ชีต (.xlsx / Sheets)</span>
                    ${iconSvg('arrow-right', 'h-4 w-4')}
                  </button>`
                : ''
            }
          </div>
        </div>
        <div class="mt-5 border-t border-zinc-100 pt-3 text-xs text-zinc-500">
          ${
            readOnly
              ? 'โหมดเผยแพร่สำหรับผู้เยี่ยมชม (อ่านอย่างเดียว)'
              : `ซิงค์ล่าสุด: ${escapeHtml(state.sync.lastSyncedAt || 'ยังไม่เคยซิงค์กับ Google Sheets')}`
          }
        </div>
      </div>
    </section>
  </div>`;

  const bannerInput = container.querySelector<HTMLInputElement>('#dash-banner-input');
  if (bannerInput) {
    bannerInput.onchange = async () => {
      const file = bannerInput.files?.[0];
      if (!file) return;
      try {
        const dataUrl = await readFileAsDataUrl(file);
        actions.updateBanner(dataUrl);
      } catch (err) {
        actions.showToast(err instanceof Error ? err.message : 'ไม่สามารถอ่านไฟล์ภาพได้');
      }
    };
  }
}

const DAYS: ScheduleSlot['day'][] = ['จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์'];
const PERIODS = [
  { num: 1, time: '08:30–09:20' },
  { num: 2, time: '09:20–10:10' },
  { num: 3, time: '10:20–11:10' },
  { num: 4, time: '11:10–12:00' },
  { num: 5, time: '12:50–13:40' },
  { num: 6, time: '13:40–14:30' },
  { num: 7, time: '14:40–15:30' },
  { num: 8, time: '15:30–16:20' },
];

export function mountScheduleView(container: HTMLElement, actions: AppActions): void {
  let editingSlot: ScheduleSlot | null = null;

  const render = () => {
    const state = actions.getState();
    const readOnly = actions.isReadOnlyMode();
    const getSlot = (day: ScheduleSlot['day'], period: number) =>
      state.schedule.find((s) => s.day === day && s.period === period);

    const refImageHtml = state.scheduleReferenceUrl
      ? `<div class="rounded-xl border border-zinc-200 bg-white p-4">
          <div class="mb-3 flex items-center justify-between">
            <span class="text-sm font-semibold text-black">ภาพอ้างอิงตารางสอน</span>
            ${
              !readOnly
                ? `<button type="button" id="sch-remove-ref-img" class="text-xs font-medium text-red-600 hover:underline">นำภาพอ้างอิงออก</button>`
                : ''
            }
          </div>
          <img src="${escapeHtml(safeUrl(state.scheduleReferenceUrl))}" alt="ตารางสอนต้นฉบับ 2.jpg" class="max-h-96 w-full rounded-lg border border-zinc-200 object-contain bg-zinc-50" />
        </div>`
      : '';

    const tableRowsHtml = DAYS.map((day) => {
      const cells = PERIODS.map((p) => {
        const slot = getSlot(day, p.num);
        const content = slot
          ? `<div class="font-mono text-[11px] font-bold text-[#742B90] truncate">${escapeHtml(slot.subjectCode)}</div>
             <div class="line-clamp-2 text-[11px] font-medium leading-snug text-black">${escapeHtml(slot.subjectName)}</div>
             <div class="flex items-center justify-between gap-1 text-[10px] text-zinc-600 tabular-nums">
               <span class="truncate">${escapeHtml(slot.classroom)}</span>
               <span class="shrink-0">${escapeHtml(slot.room)}</span>
             </div>`
          : `<span class="m-auto text-[11px]">${readOnly ? '—' : '+ เพิ่มคาบ'}</span>`;

        const boxClass = slot
          ? slot.isActivity
            ? 'border border-zinc-300 bg-zinc-100 text-black hover:border-[#742B90]'
            : 'border border-[#742B90]/25 bg-[#F7F1FA] text-black hover:border-[#742B90]'
          : readOnly
            ? 'border border-dashed border-zinc-200 bg-white text-zinc-300'
            : 'border border-dashed border-zinc-200 bg-white text-zinc-400 hover:border-[#742B90] hover:text-[#742B90]';

        if (readOnly) {
          return `<td class="p-1.5 align-top"><div class="flex min-h-[86px] w-full flex-col justify-between rounded-lg p-2 text-left ${boxClass}">${content}</div></td>`;
        }
        return `<td class="p-1.5 align-top">
          <button
            type="button"
            data-sch-day="${escapeHtml(day)}"
            data-sch-period="${p.num}"
            data-sch-time="${escapeHtml(p.time)}"
            title="${slot ? escapeHtml(`${slot.subjectCode} ${slot.subjectName}`) : 'เพิ่มคาบเรียน'}"
            class="flex min-h-[86px] w-full flex-col justify-between rounded-lg p-2 text-left transition-colors ${boxClass}"
          >${content}</button>
        </td>`;
      }).join('');

      return `<tr class="divide-x divide-zinc-200">
        <td class="bg-zinc-50 px-3 py-4 font-bold text-black whitespace-nowrap">${escapeHtml(day)}</td>
        ${cells}
      </tr>`;
    }).join('');

    const modalHtml = editingSlot
      ? `<div class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true">
          <form id="sch-cell-form" class="w-full max-w-md space-y-4 rounded-xl border border-zinc-200 bg-white p-6 shadow-xl">
            <h3 class="text-base font-bold text-black">
              แก้ไขตารางสอน · วัน${escapeHtml(editingSlot.day)} คาบที่ ${editingSlot.period} (${escapeHtml(editingSlot.timeRange)})
            </h3>
            <div id="sch-cell-err" class="hidden rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700"></div>
            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="block text-xs font-medium text-zinc-700">รหัสวิชา / กิจกรรม</label>
                <input id="sch-code" type="text" value="${escapeHtml(editingSlot.subjectCode)}" class="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm text-black" />
              </div>
              <div>
                <label class="block text-xs font-medium text-zinc-700">ห้องเรียน</label>
                <input id="sch-room" type="text" value="${escapeHtml(editingSlot.room)}" class="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm text-black" />
              </div>
            </div>
            <div>
              <label class="block text-xs font-medium text-zinc-700">ชื่อรายวิชา / กิจกรรม</label>
              <input id="sch-name" type="text" value="${escapeHtml(editingSlot.subjectName)}" class="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm text-black" />
            </div>
            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="block text-xs font-medium text-zinc-700">ชั้นเรียน</label>
                <input id="sch-class" type="text" value="${escapeHtml(editingSlot.classroom)}" class="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm text-black" />
              </div>
              <div class="flex items-end pb-2">
                <label class="flex items-center gap-2 text-xs font-medium text-black">
                  <input id="sch-activity" type="checkbox" ${editingSlot.isActivity ? 'checked' : ''} class="h-4 w-4 accent-[#742B90]" />
                  คาบกิจกรรม / PLC
                </label>
              </div>
            </div>
            <div class="flex items-center justify-between pt-2">
              <button type="button" id="sch-clear-cell" class="text-xs font-semibold text-red-600 hover:underline">ลบคาบนี้</button>
              <div class="flex gap-2">
                <button type="button" id="sch-cancel-cell" class="rounded-lg border border-zinc-300 px-4 py-2 text-xs font-medium text-black">ยกเลิก</button>
                <button type="submit" class="rounded-lg bg-[#742B90] px-4 py-2 text-xs font-semibold text-white hover:bg-[#581E6E]">บันทึก</button>
              </div>
            </div>
          </form>
        </div>`
      : '';

    container.innerHTML = `<div class="space-y-6">
      <div class="flex flex-col justify-between gap-4 border-b border-zinc-200 pb-4 sm:flex-row sm:items-end">
        <div>
          <div class="text-xs font-semibold text-[#742B90]">PROFILE · ตารางสอนภาคเรียนที่ 1–2 / 2568</div>
          <h2 class="mt-1 text-2xl font-bold text-black">ตารางสอน ${escapeHtml(state.profile.fullName)}</h2>
          <p class="mt-1 text-sm text-zinc-600">
            ${
              readOnly
                ? 'ตารางปฏิบัติการสอนและกิจกรรมพัฒนาผู้เรียน (แสดงผลแบบอ่านอย่างเดียว)'
                : 'คลิกที่ช่องคาบเรียนใดก็ได้เพื่อเพิ่มหรือแก้ไขรายวิชา หรือแนบภาพต้นฉบับตารางสอน'
            }
          </p>
        </div>
        ${
          !readOnly
            ? `<label class="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[#742B90] bg-white px-4 py-2 text-xs font-semibold text-[#742B90] hover:bg-[#F7F1FA] whitespace-nowrap shrink-0">
                ${iconSvg('upload', 'h-4 w-4')}
                <span>แนบไฟล์ภาพตารางสอน</span>
                <input id="sch-ref-upload" type="file" accept="image/*" class="sr-only" />
              </label>`
            : ''
        }
      </div>

      ${refImageHtml}

      <div class="overflow-x-auto rounded-xl border border-zinc-200 bg-white">
        <table class="w-full min-w-[980px] border-collapse text-xs">
          <thead>
            <tr class="bg-[#742B90] text-white">
              <th class="w-24 border-r border-white/20 px-3 py-3 text-left font-semibold whitespace-nowrap">วัน / คาบ</th>
              ${PERIODS.map(
                (p) => `<th class="border-r border-white/20 px-2 py-3 text-center font-semibold last:border-r-0">
                  <div class="tabular-nums whitespace-nowrap">คาบที่ ${p.num}</div>
                  <div class="mt-0.5 font-mono text-[11px] font-normal text-white/85 tabular-nums whitespace-nowrap">${p.time}</div>
                </th>`
              ).join('')}
            </tr>
          </thead>
          <tbody class="divide-y divide-zinc-200">${tableRowsHtml}</tbody>
        </table>
      </div>
      ${modalHtml}
    </div>`;

    const refUpload = container.querySelector<HTMLInputElement>('#sch-ref-upload');
    if (refUpload) {
      refUpload.onchange = async () => {
        const file = refUpload.files?.[0];
        if (!file) return;
        const dataUrl = await readFileAsDataUrl(file);
        actions.updateScheduleImage(dataUrl);
      };
    }

    const removeRefBtn = container.querySelector<HTMLButtonElement>('#sch-remove-ref-img');
    if (removeRefBtn) {
      removeRefBtn.onclick = () => actions.updateScheduleImage('');
    }

    container.querySelectorAll<HTMLButtonElement>('[data-sch-day]').forEach((btn) => {
      btn.onclick = () => {
        const day = btn.dataset.schDay as ScheduleSlot['day'];
        const period = Number(btn.dataset.schPeriod);
        const timeRange = btn.dataset.schTime || '';
        const existing = getSlot(day, period);
        editingSlot = existing
          ? { ...existing }
          : {
              id: `sc-${Date.now()}`,
              day,
              period,
              timeRange,
              subjectCode: '',
              subjectName: '',
              classroom: '',
              room: '',
              isActivity: false,
            };
        render();
      };
    });

    const cellForm = container.querySelector<HTMLFormElement>('#sch-cell-form');
    if (cellForm && editingSlot) {
      const currentEditing = editingSlot;
      cellForm.onsubmit = (e) => {
        e.preventDefault();
        const subjectCode = container.querySelector<HTMLInputElement>('#sch-code')?.value.trim() ?? '';
        const subjectName = container.querySelector<HTMLInputElement>('#sch-name')?.value.trim() ?? '';
        const classroom = container.querySelector<HTMLInputElement>('#sch-class')?.value.trim() ?? '';
        const room = container.querySelector<HTMLInputElement>('#sch-room')?.value.trim() ?? '';
        const isActivity = Boolean(container.querySelector<HTMLInputElement>('#sch-activity')?.checked);
        const errEl = container.querySelector<HTMLElement>('#sch-cell-err');

        if (!subjectCode || !subjectName) {
          if (errEl) {
            errEl.textContent = 'กรุณาระบุรหัสวิชาและชื่อวิชา';
            errEl.classList.remove('hidden');
          }
          return;
        }
        const filtered = state.schedule.filter(
          (s) => !(s.day === currentEditing.day && s.period === currentEditing.period)
        );
        const updated: ScheduleSlot = {
          ...currentEditing,
          subjectCode,
          subjectName,
          classroom,
          room,
          isActivity,
        };
        editingSlot = null;
        actions.updateSchedule([...filtered, updated]);
      };

      const clearBtn = container.querySelector<HTMLButtonElement>('#sch-clear-cell');
      if (clearBtn) {
        clearBtn.onclick = () => {
          const filtered = state.schedule.filter(
            (s) => !(s.day === currentEditing.day && s.period === currentEditing.period)
          );
          editingSlot = null;
          actions.updateSchedule(filtered);
        };
      }

      const cancelBtn = container.querySelector<HTMLButtonElement>('#sch-cancel-cell');
      if (cancelBtn) {
        cancelBtn.onclick = () => {
          editingSlot = null;
          render();
        };
      }
    }
  };

  render();
}

export function mountWorkloadView(container: HTMLElement, actions: AppActions): void {
  const state = actions.getState();
  const workload = state.workload;
  const readOnly = actions.isReadOnlyMode();
  const totalHours = workload.reduce((sum, item) => sum + item.hoursPerWeek, 0);

  const rowsHtml = workload
    .map(
      (item) => `<tr class="hover:bg-zinc-50">
        <td class="px-5 py-3.5 font-medium text-[#742B90]">${escapeHtml(item.category)}</td>
        <td class="px-4 py-3.5 font-semibold text-black">${escapeHtml(item.taskTitle)}</td>
        <td class="px-4 py-3.5 text-xs text-zinc-600">${escapeHtml(item.detail)}</td>
        <td class="px-4 py-3.5 text-right font-mono font-semibold text-black tabular-nums">${item.hoursPerWeek}</td>
        ${
          !readOnly
            ? `<td class="px-4 py-3.5 text-right">
                <button type="button" data-wl-del="${escapeHtml(item.id)}" aria-label="ลบภาระงาน ${escapeHtml(item.taskTitle)}" class="rounded-lg p-1.5 text-zinc-500 hover:bg-red-50 hover:text-red-600">
                  ${iconSvg('trash-2', 'h-4 w-4')}
                </button>
              </td>`
            : ''
        }
      </tr>`
    )
    .join('');

  const addFormHtml = readOnly
    ? ''
    : `<form id="wl-add-form" class="rounded-xl border border-zinc-200 bg-white p-5 space-y-4">
        <h3 class="text-sm font-bold text-black">เพิ่มรายการภาระงาน</h3>
        <div id="wl-err" class="hidden rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700"></div>
        <div class="grid gap-3 sm:grid-cols-4">
          <select id="wl-cat" class="rounded-lg border border-zinc-300 px-3 py-2 text-sm text-black">
            <option>1. งานสอนตามตารางสอน</option>
            <option>2. งานส่งเสริมและสนับสนุนการจัดการเรียนรู้</option>
            <option>3. งานพัฒนาตนเองและวิชาชีพ (PLC)</option>
            <option>4. งานตอบสนองนโยบายและจุดเน้นโรงเรียน</option>
          </select>
          <input id="wl-title" type="text" placeholder="ชื่องาน / รายวิชา" class="rounded-lg border border-zinc-300 px-3 py-2 text-sm text-black" />
          <input id="wl-detail" type="text" placeholder="รายละเอียดเพิ่มเติม" class="rounded-lg border border-zinc-300 px-3 py-2 text-sm text-black" />
          <div class="flex gap-2">
            <input id="wl-hours" type="number" min="1" step="0.5" value="2" class="w-24 rounded-lg border border-zinc-300 px-3 py-2 text-sm text-black tabular-nums" />
            <button type="submit" class="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#742B90] px-4 py-2 text-xs font-semibold text-white hover:bg-[#581E6E]">
              ${iconSvg('plus', 'h-4 w-4')}
              <span>เพิ่ม</span>
            </button>
          </div>
        </div>
      </form>`;

  container.innerHTML = `<div class="space-y-6">
    <div class="flex flex-col justify-between gap-3 border-b border-zinc-200 pb-4 sm:flex-row sm:items-end">
      <div>
        <div class="text-xs font-semibold text-[#742B90]">PROFILE · ภาระงานครู คศ.3</div>
        <h2 class="mt-1 text-2xl font-bold text-black">สรุปภาระงานตามมาตรฐานตำแหน่ง (ก.ค.ศ.)</h2>
      </div>
      <div class="flex items-center gap-2 rounded-lg border border-zinc-200 bg-[#F7F1FA] px-4 py-2 text-sm font-bold text-[#742B90] tabular-nums">
        ${iconSvg('clock', 'h-4 w-4')}
        <span>รวม ${totalHours} ชั่วโมง / สัปดาห์</span>
      </div>
    </div>

    <div class="overflow-x-auto rounded-xl border border-zinc-200 bg-white">
      <table class="w-full text-left text-sm">
        <thead>
          <tr class="border-b border-zinc-200 bg-zinc-50 text-xs font-semibold text-zinc-700">
            <th class="px-5 py-3">หมวดภาระงาน</th>
            <th class="px-4 py-3">รายการปฏิบัติงาน</th>
            <th class="px-4 py-3">รายละเอียด</th>
            <th class="px-4 py-3 text-right">ชม./สัปดาห์</th>
            ${!readOnly ? '<th class="px-4 py-3 text-right">จัดการ</th>' : ''}
          </tr>
        </thead>
        <tbody class="divide-y divide-zinc-100">${rowsHtml}</tbody>
      </table>
    </div>
    ${addFormHtml}
  </div>`;

  const form = container.querySelector<HTMLFormElement>('#wl-add-form');
  if (form) {
    form.onsubmit = (e) => {
      e.preventDefault();
      const cat = container.querySelector<HTMLSelectElement>('#wl-cat')?.value ?? '1. งานสอนตามตารางสอน';
      const title = container.querySelector<HTMLInputElement>('#wl-title')?.value.trim() ?? '';
      const detail = container.querySelector<HTMLInputElement>('#wl-detail')?.value.trim() ?? '';
      const hoursRaw = container.querySelector<HTMLInputElement>('#wl-hours')?.value ?? '0';
      const errEl = container.querySelector<HTMLElement>('#wl-err');

      if (!title) {
        if (errEl) {
          errEl.textContent = 'กรุณาระบุชื่องานในภาระงาน';
          errEl.classList.remove('hidden');
        }
        return;
      }
      const hrs = Number(hoursRaw);
      if (Number.isNaN(hrs) || hrs <= 0) {
        if (errEl) {
          errEl.textContent = 'กรุณาระบุจำนวนชั่วโมงต่อสัปดาห์ให้ถูกต้อง';
          errEl.classList.remove('hidden');
        }
        return;
      }
      const nextItem: WorkloadItem = {
        id: `wl-${Date.now()}`,
        category: cat,
        taskTitle: title,
        hoursPerWeek: hrs,
        detail: detail || '-',
      };
      actions.updateWorkload([...workload, nextItem]);
    };
  }

  container.querySelectorAll<HTMLButtonElement>('[data-wl-del]').forEach((btn) => {
    btn.onclick = () => {
      const id = btn.dataset.wlDel;
      const target = workload.find((w) => w.id === id);
      if (!target) return;
      actions.openConfirm({
        title: 'ยืนยันการลบรายการภาระงาน',
        description: `ต้องการลบรายการ "${target.taskTitle}" ออกจากตารางภาระงานหรือไม่?`,
        confirmLabel: 'ลบรายการ',
        onConfirm: () => {
          actions.updateWorkload(workload.filter((w) => w.id !== target.id));
        },
      });
    };
  });
}
