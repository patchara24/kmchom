import { AppActions, escapeHtml, safeUrl } from './dom';
import { iconSvg } from './icons';

const PRESET_QUERIES = [
  'เกณฑ์การประเมิน PA ครู คศ.3 ว9/2564 ด้านที่ 1 การจัดการเรียนรู้',
  'แนวทางการเขียนรายงานวิจัยในชั้นเรียน 5 บท และ PLC 50 ชั่วโมง',
  'การเขียนรายงาน T-SAR และผลลัพธ์ผู้เรียน ระดับมัธยมศึกษา',
];

interface SearchResultState {
  text: string;
  sources: Array<{ title: string; uri: string }>;
}

export function renderSearchDrawer(
  container: HTMLElement,
  open: boolean,
  contextTitle: string | undefined,
  actions: AppActions
): void {
  if (!open) {
    container.innerHTML = '';
    return;
  }

  let query = '';
  let loading = false;
  let error = '';
  let result: SearchResultState | null = null;

  const runSearch = async (targetQuery: string) => {
    const trimmed = targetQuery.trim();
    if (!trimmed) {
      error = 'กรุณากรอกหัวข้อหรือคำสำคัญที่ต้องการสืบค้น';
      render();
      return;
    }
    loading = true;
    error = '';
    render();
    try {
      const res = await fetch('/api/search-km', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: trimmed, contextTitle }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'ไม่สามารถสืบค้นข้อมูลได้ในขณะนี้');
      }
      result = {
        text: data.text,
        sources: Array.isArray(data.sources) ? data.sources : [],
      };
    } catch (err) {
      error = err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการสืบค้น';
    } finally {
      loading = false;
      render();
    }
  };

  const render = () => {
    const bodyResultHtml = loading
      ? `<div class="mt-6 space-y-3">
          <div class="h-4 w-3/4 animate-pulse rounded bg-zinc-200"></div>
          <div class="h-4 w-full animate-pulse rounded bg-zinc-200"></div>
          <div class="h-4 w-5/6 animate-pulse rounded bg-zinc-200"></div>
        </div>`
      : result
        ? `<div class="mt-6 space-y-5">
            <div class="rounded-xl border border-zinc-200 bg-white p-5">
              <h3 class="text-sm font-bold text-[#742B90]">สรุปคำแนะนำอ้างอิง</h3>
              <div class="mt-2 whitespace-pre-line text-sm leading-relaxed text-zinc-800">${escapeHtml(result.text)}</div>
            </div>
            ${
              result.sources.length > 0
                ? `<div>
                    <h4 class="text-xs font-semibold text-zinc-600">แหล่งข้อมูลอ้างอิงจาก Google Search (${result.sources.length})</h4>
                    <ul class="mt-2 space-y-1.5">
                      ${result.sources
                        .map(
                          (src) => `<li>
                            <a href="${escapeHtml(safeUrl(src.uri))}" target="_blank" rel="noopener noreferrer" class="flex items-center justify-between gap-2 rounded-lg border border-zinc-200 px-3 py-2 text-xs text-black hover:border-[#742B90] hover:text-[#742B90]">
                              <span class="truncate">${escapeHtml(src.title)}</span>
                              ${iconSvg('external-link', 'h-3.5 w-3.5 shrink-0')}
                            </a>
                          </li>`
                        )
                        .join('')}
                    </ul>
                  </div>`
                : ''
            }
          </div>`
        : '';

    container.innerHTML = `<div class="fixed inset-0 z-50 flex justify-end bg-black/40" role="dialog" aria-modal="true" aria-label="สืบค้นแนวทาง KM และเกณฑ์ ว9/2564">
      <div class="flex h-full w-full max-w-xl flex-col border-l border-zinc-200 bg-white shadow-2xl">
        <div class="flex items-center justify-between border-b border-zinc-200 px-6 py-4">
          <div>
            <h2 class="text-base font-bold text-black">สืบค้นข้อมูลเกณฑ์ คศ.3 และแนวทาง KM</h2>
            ${contextTitle ? `<p class="mt-0.5 text-xs text-zinc-600">หัวข้อปัจจุบัน: ${escapeHtml(contextTitle)}</p>` : ''}
          </div>
          <button type="button" id="search-drawer-close" aria-label="ปิดหน้าต่างสืบค้น" class="rounded-lg p-2 text-zinc-500 hover:bg-zinc-100 hover:text-black">
            ${iconSvg('x', 'h-5 w-5')}
          </button>
        </div>

        <div class="flex-1 overflow-y-auto p-6">
          <form id="km-search-form" class="space-y-3">
            <label for="km-search-input" class="block text-sm font-medium text-black">คำถามหรือเกณฑ์ที่ต้องการอ้างอิงจาก Google Search</label>
            <div class="flex gap-2">
              <input id="km-search-input" type="text" value="${escapeHtml(query)}" placeholder="เช่น เกณฑ์ประเด็นท้าทาย คศ.3 ว9/2564..." class="flex-1 rounded-lg border border-zinc-300 px-3.5 py-2 text-sm text-black focus:border-[#742B90] focus:outline-none" />
              <button type="submit" ${loading ? 'disabled' : ''} class="inline-flex items-center gap-2 rounded-lg bg-[#742B90] px-4 py-2 text-sm font-semibold text-white hover:bg-[#581E6E] disabled:opacity-60 whitespace-nowrap shrink-0">
                ${iconSvg('search', 'h-4 w-4')}
                <span>${loading ? 'กำลังค้นหา...' : 'สืบค้น'}</span>
              </button>
            </div>
          </form>

          <div class="mt-4">
            <div class="text-xs font-medium text-zinc-500">คำค้นแนะนำ</div>
            <div class="mt-2 flex flex-col gap-1.5">
              ${PRESET_QUERIES.map(
                (preset, idx) => `<button type="button" data-search-preset="${idx}" class="rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-left text-xs text-black transition-colors hover:border-[#742B90] hover:bg-[#F7F1FA]">${escapeHtml(preset)}</button>`
              ).join('')}
            </div>
          </div>

          ${error ? `<div class="mt-5 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">${escapeHtml(error)}</div>` : ''}
          ${bodyResultHtml}
        </div>
      </div>
    </div>`;

    container.querySelector<HTMLButtonElement>('#search-drawer-close')?.addEventListener('click', () => {
      actions.closeSearchDrawer();
    });

    const inputEl = container.querySelector<HTMLInputElement>('#km-search-input');
    if (inputEl) {
      inputEl.addEventListener('input', () => {
        query = inputEl.value;
      });
    }

    container.querySelector<HTMLFormElement>('#km-search-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      runSearch(query);
    });

    container.querySelectorAll<HTMLButtonElement>('[data-search-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const preset = PRESET_QUERIES[Number(btn.dataset.searchPreset)];
        if (preset) {
          query = preset;
          runSearch(preset);
        }
      });
    });
  };

  render();
}
