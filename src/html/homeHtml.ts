import { SCHOOL_LOGO_URL } from '../data/seedData';
import { ScheduleSlot, WorkloadItem } from '../types/km';
import { collectHomeActivityPhotos } from '../utils/homeHelpers';
import { computeDashboardMetrics } from '../utils/kmLogic';
import { AppActions, escapeHtml, readFileAsDataUrl, safeUrl } from './dom';
import { iconSvg } from './icons';

export function mountHomeMainView(container: HTMLElement, actions: AppActions): void {
  const render = () => {
    const state = actions.getState();
    const readOnly = actions.isReadOnlyMode();
    const metrics = computeDashboardMetrics(state);
    const activityPhotos = collectHomeActivityPhotos(state.topics, 4);
    const workloadItems = state.workload ?? [];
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
              : `data-nav="home"`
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

    const homePeriods = [
      { num: 0, time: '07:40-08:35' },
      { num: 1, time: '08:35-09:30' },
      { num: 2, time: '09:30-10:25' },
      { num: 3, time: '10:25-11:20' },
      { num: 4, time: '11:20-12:15' },
      { num: 5, time: '12:15-13:10' },
      { num: 6, time: '13:10-14:05' },
      { num: 7, time: '14:05-15:00' },
      { num: 8, time: '15:00-15:55' },
    ];
    const homeDays: ScheduleSlot['day'][] = ['จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์'];
    const subjectGroupShort = state.profile.subjectGroup.replace(/^กลุ่มสาระการเรียนรู้/, '').trim() || state.profile.subjectGroup;
    const teachingPeriodCount = state.schedule.filter((s) => !s.isActivity && s.room.trim() !== '').length || 17;

    const briefScheduleHtml =
      state.schedule.length === 0
        ? `<div class="py-8 text-center text-xs text-zinc-500">ยังไม่มีข้อมูลตารางสอน</div>`
        : `<div class="rounded-lg border border-zinc-200 bg-white p-2.5 text-zinc-900">
            <div class="mb-2 flex items-start justify-between gap-2">
              <div class="flex items-start gap-2">
                <img
                  src="${escapeHtml(SCHOOL_LOGO_URL)}"
                  alt="ตราโรงเรียนนครสวรรค์"
                  referrerpolicy="no-referrer"
                  class="mt-0.5 h-8 w-8 shrink-0 object-contain"
                />
                <div class="text-[9.5px] leading-[1.35] text-zinc-800">
                  <div class="text-[11px] font-bold text-black">${escapeHtml(state.profile.schoolName)}</div>
                  <div>ครูผู้สอน: ${escapeHtml(state.profile.fullName)}</div>
                  <div>กลุ่มสาระฯ: ${escapeHtml(subjectGroupShort)}</div>
                  <div>จำนวนคาบสอน: ${teachingPeriodCount} คาบ</div>
                </div>
              </div>
              <div class="shrink-0 pt-0.5 text-right text-[10.5px] font-bold text-black">
                ตารางสอน ภาคเรียนที่ 2 ปีการศึกษา 2569
              </div>
            </div>

            <table class="w-full min-w-[540px] table-fixed border-collapse border border-zinc-500 text-center text-[9.5px] leading-tight text-zinc-900">
              <thead>
                <tr>
                  <th class="w-[46px] border border-zinc-500 px-1 py-1.5 font-bold align-top">วัน</th>
                  ${homePeriods
                    .map(
                      (p) => `<th class="border border-zinc-500 px-0.5 py-1 font-bold tabular-nums">
                        <div>${p.num}</div>
                        <div class="mt-0.5 whitespace-nowrap text-[8px] font-semibold tracking-tight">${p.time}</div>
                      </th>`
                    )
                    .join('')}
                </tr>
              </thead>
              <tbody>
                ${homeDays
                  .map((day) => {
                    const cells = homePeriods
                      .map((p) => {
                        const slot = state.schedule.find((s) => s.day === day && s.period === p.num);
                        if (!slot) {
                          return `<td class="h-11 border border-zinc-500 px-0.5 py-1"></td>`;
                        }
                        if (!slot.room.trim()) {
                          return `<td class="h-11 border border-zinc-500 px-0.5 py-1 align-middle font-bold text-black">${escapeHtml(slot.subjectCode)}</td>`;
                        }
                        return `<td class="h-11 border border-zinc-500 px-0.5 py-1 align-middle">
                          <div class="font-medium">${escapeHtml(slot.subjectCode)}</div>
                          <div>${escapeHtml(slot.classroom)}</div>
                          <div>${escapeHtml(slot.room)}</div>
                        </td>`;
                      })
                      .join('');
                    return `<tr>
                      <td class="h-11 border border-zinc-500 px-1 py-1 font-semibold text-black whitespace-nowrap">${escapeHtml(day)}</td>
                      ${cells}
                    </tr>`;
                  })
                  .join('')}
              </tbody>
            </table>

            <div class="mt-1.5 text-[9px] leading-snug text-zinc-700">
              หมายเหตุ: ตารางเรียน ทดลองใช้งาน ระหว่างวันที่ 26 - 30 ตุลาคม 2569 (ปรับปรุงแก้ไข ณ วันที่ 24 ต.ค. 69)
            </div>
          </div>`;

    const workloadListHtml =
      workloadItems.length === 0
        ? `<div class="py-6 text-center text-xs text-zinc-500">ยังไม่มีข้อมูลภาระงานในขณะนี้</div>`
        : workloadItems
            .map(
              (item) => `<button
                type="button"
                data-nav="home-workload"
                class="flex w-full items-start justify-between gap-3 rounded-xl border border-[#E7D8EF] bg-[#FAF6FB]/60 p-2.5 text-left transition hover:border-[#B98CCA]"
              >
                <div class="min-w-0 flex-1">
                  <div class="flex items-center gap-1.5 text-[11px] font-semibold text-[#742B90]">
                    <span class="inline-block h-2 w-2 shrink-0 rounded-full bg-[#9A5DAE]"></span>
                    <span class="truncate">${escapeHtml(item.category)}</span>
                  </div>
                  <div class="mt-0.5 text-xs font-bold text-[#2A0F35] hover:text-[#742B90]">${escapeHtml(item.taskTitle)}</div>
                  <p class="mt-0.5 line-clamp-2 text-[11px] text-zinc-600">${escapeHtml(item.detail)}</p>
                </div>
                <span class="shrink-0 rounded-lg bg-[#F4ECF7] px-2 py-1 font-mono text-[11px] font-bold text-[#742B90] tabular-nums">
                  ${item.hoursPerWeek} ชม.
                </span>
              </button>`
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
              <button type="button" data-open-topic="${escapeHtml(activityPhotos[0].topicId)}" class="rounded-lg bg-white/15 px-2.5 py-1 text-xs font-semibold text-white transition hover:bg-white/25">เปิดดูหัวข้อ</button>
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

        <div class="grid grid-cols-1 divide-y divide-[#E7D8EF] border-t border-[#D5B9E1] bg-[#FAF6FB] sm:grid-cols-3 sm:divide-x sm:divide-y-0">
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
              <div class="mt-0.5 text-lg font-bold text-[#2A0F35] tabular-nums">17 คาบสอนหลัก</div>
              <div class="text-[11px] text-zinc-600">ภาคเรียนที่ 2 / 2569 (${state.schedule.length} รายการ)</div>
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
              <span>ตารางสอน ภาคเรียนที่ 2 ปีการศึกษา 2569</span>
            </div>
            <button type="button" data-nav="home-schedule" class="rounded-lg bg-white/15 px-2.5 py-1 text-xs font-semibold text-white transition hover:bg-white/25">ดูทั้งหมด</button>
          </div>
          <div class="overflow-x-auto p-3">${briefScheduleHtml}</div>
        </div>

        <div class="overflow-hidden rounded-2xl border border-[#D5B9E1] bg-white shadow-sm lg:col-span-5">
          <div class="flex items-center justify-between gap-2 bg-gradient-to-r from-[#742B90] to-[#9A5DAE] px-4 py-3 text-white">
            <div class="flex items-center gap-2 text-sm font-bold">
              ${iconSvg('clipboard-list', 'h-4 w-4 text-[#FDE68A]')}
              <span>ภาระงานครู คศ.3 (${metrics.totalTeachingHours} ชม./สัปดาห์)</span>
            </div>
            <button type="button" data-nav="home-workload" class="rounded-lg bg-white/15 px-2.5 py-1 text-xs font-semibold text-white transition hover:bg-white/25">ดูทั้งหมด</button>
          </div>
          <div class="space-y-2.5 p-3">
            ${workloadListHtml}
          </div>
        </div>
      </section>

      ${photosHtml}
    </div>`;
  };

  render();
}

const DAYS: ScheduleSlot['day'][] = ['จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์'];
const PERIODS = [
  { num: 0, time: '07:40–08:35' },
  { num: 1, time: '08:35–09:30' },
  { num: 2, time: '09:30–10:25' },
  { num: 3, time: '10:25–11:20' },
  { num: 4, time: '11:20–12:15' },
  { num: 5, time: '12:15–13:10' },
  { num: 6, time: '13:10–14:05' },
  { num: 7, time: '14:05–15:00' },
  { num: 8, time: '15:00–15:55' },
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
            <span class="text-sm font-semibold text-black">ภาพตารางสอนต้นฉบับ (ภาคเรียนที่ 2 ปีการศึกษา 2569)</span>
            ${
              !readOnly
                ? `<button type="button" id="sch-remove-ref-img" class="text-xs font-medium text-red-600 hover:underline">นำภาพอ้างอิงออก</button>`
                : ''
            }
          </div>
          <img src="${escapeHtml(safeUrl(state.scheduleReferenceUrl))}" alt="ตารางสอน ภาคเรียนที่ 2 ปีการศึกษา 2569 นางสาวพัชรา ทาเอื้อ" class="max-h-[460px] w-full rounded-lg border border-zinc-200 object-contain bg-zinc-50" />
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
          <div class="text-xs font-semibold text-[#742B90]">PROFILE · ตารางสอนภาคเรียนที่ 2 ปีการศึกษา 2569 · จำนวนคาบสอน 17 คาบ</div>
          <h2 class="mt-1 text-2xl font-bold text-black">ตารางสอน ${escapeHtml(state.profile.fullName)}</h2>
          <p class="mt-1 text-sm text-zinc-600">
            ${escapeHtml(state.profile.subjectGroup)} · ${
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
        <table class="w-full min-w-[1080px] border-collapse text-xs">
          <thead>
            <tr class="bg-[#742B90] text-white">
              <th class="w-24 border-r border-white/20 px-3 py-3 text-left font-semibold whitespace-nowrap">วัน / คาบ</th>
              ${PERIODS.map(
                (p) => `<th class="border-r border-white/20 px-2 py-3 text-center font-semibold last:border-r-0">
                  <div class="tabular-nums whitespace-nowrap">${p.num}</div>
                  <div class="mt-0.5 font-mono text-[11px] font-normal text-white/85 tabular-nums whitespace-nowrap">${p.time}</div>
                </th>`
              ).join('')}
            </tr>
          </thead>
          <tbody class="divide-y divide-zinc-200">${tableRowsHtml}</tbody>
        </table>
      </div>
      <p class="text-xs text-zinc-600">หมายเหตุ: ตารางเรียน ทดลองใช้งาน ระหว่างวันที่ 26 - 30 ตุลาคม 2569 (ปรับปรุงแก้ไข ณ วันที่ 24 ต.ค. 69)</p>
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
