import { ServerAuthStatus } from '../utils/authSession';
import { escapeHtml } from './dom';
import { iconSvg } from './icons';

export interface AuthModalViewOptions {
  status: ServerAuthStatus;
  errorMsg: string;
  busy: boolean;
}

export function renderAuthModalHtml(opts: AuthModalViewOptions): string {
  const isSetup = opts.status.needsSetup;
  return `<div
    id="auth-modal-overlay"
    class="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
    role="dialog"
    aria-modal="true"
    aria-labelledby="auth-modal-title"
  >
    <div class="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-6 shadow-2xl">
      <div class="flex items-start justify-between gap-3">
        <div class="flex items-start gap-3">
          <div class="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F4ECF7] text-[#742B90]">
            ${iconSvg(isSetup ? 'key-round' : 'lock', 'h-5 w-5')}
          </div>
          <div>
            <div class="text-[11px] font-bold tracking-wide text-[#742B90]">
              ${isSetup ? 'FIRST-RUN ADMIN SETUP' : 'ADMIN ACCESS VERIFICATION'}
            </div>
            <h3 id="auth-modal-title" class="text-base font-bold text-black">
              ${
                isSetup
                  ? 'ตั้งรหัสผ่านเข้าใช้งานเพื่อแก้ไข เพิ่ม และลบข้อมูล'
                  : 'เข้าสู่ระบบเพื่อแก้ไข เพิ่ม และลบข้อมูล'
              }
            </h3>
          </div>
        </div>
        <button
          type="button"
          data-auth-close="true"
          aria-label="ปิดหน้าต่างเข้าสู่ระบบ"
          class="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100 hover:text-black"
        >
          ${iconSvg('x', 'h-4 w-4')}
        </button>
      </div>

      <p class="mt-3 text-xs leading-relaxed text-zinc-600">
        ${
          isSetup
            ? 'กรุณาตั้งรหัสผ่านผู้ดูแลระบบสำหรับปกป้องการแก้ไข เพิ่ม ลบข้อมูลบนเว็บไซต์และการเขียนข้อมูลไปยัง Google Sheets (รหัสผ่านจะถูกเข้ารหัส scrypt บนเซิร์ฟเวอร์)'
            : 'กรุณากรอกรหัสผ่านผู้ดูแลระบบเพื่อปลดล็อกสิทธิ์การแก้ไข เพิ่ม ลบข้อมูล และซิงโครไนซ์ฐานข้อมูล Google Sheets'
        }
      </p>

      ${
        opts.errorMsg
          ? `<div id="auth-modal-error" role="alert" class="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">${escapeHtml(opts.errorMsg)}</div>`
          : ''
      }

      <form id="auth-modal-form" class="mt-4 space-y-3.5">
        <div>
          <label for="auth-password-input" class="block text-xs font-semibold text-black">
            ${isSetup ? 'กำหนดรหัสผ่านใหม่ (อย่างน้อย 6 ตัวอักษร) *' : 'รหัสผ่านผู้ดูแลระบบ *'}
          </label>
          <input
            id="auth-password-input"
            type="password"
            autocomplete="${isSetup ? 'new-password' : 'current-password'}"
            required
            placeholder="${isSetup ? 'อย่างน้อย 6 ตัวอักษร' : 'กรอกรหัสผ่านเพื่อปลดล็อก'}"
            class="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2.5 text-sm text-black focus:border-[#742B90] focus:outline-none"
          />
        </div>

        ${
          isSetup
            ? `<div>
                <label for="auth-password-confirm-input" class="block text-xs font-semibold text-black">ยืนยันรหัสผ่านอีกครั้ง *</label>
                <input
                  id="auth-password-confirm-input"
                  type="password"
                  autocomplete="new-password"
                  required
                  placeholder="กรอกรหัสผ่านซ้ำอีกครั้ง"
                  class="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2.5 text-sm text-black focus:border-[#742B90] focus:outline-none"
                />
              </div>`
            : ''
        }

        <label class="flex items-start gap-2 rounded-lg border border-[#D5B9E1]/60 bg-[#FAF6FB] p-2.5 text-xs text-zinc-700 cursor-pointer">
          <input
            id="auth-sync-script-pw-check"
            type="checkbox"
            checked
            class="mt-0.5 h-3.5 w-3.5 rounded border-zinc-300 text-[#742B90]"
          />
          <span>ใช้รหัสผ่านนี้สำหรับยืนยันการเขียน/แก้ไขข้อมูลบน Google Sheets (Code.gs) ในเซสชันนี้ด้วย</span>
        </label>

        <div class="flex items-center justify-end gap-2.5 pt-2">
          <button
            type="button"
            data-auth-close="true"
            class="rounded-lg border border-zinc-300 bg-white px-4 py-2 text-xs font-semibold text-black hover:bg-zinc-50"
          >
            ดูแบบอ่านอย่างเดียวต่อไป
          </button>
          <button
            type="submit"
            ${opts.busy ? 'disabled' : ''}
            class="inline-flex items-center gap-1.5 rounded-lg bg-[#742B90] px-4 py-2 text-xs font-semibold text-white hover:bg-[#581E6E] disabled:opacity-50"
          >
            ${iconSvg('unlock', 'h-3.5 w-3.5')}
            <span>${
              opts.busy
                ? 'กำลังตรวจสอบ...'
                : isSetup
                  ? 'บันทึกรหัสผ่านและปลดล็อก'
                  : 'ปลดล็อกเพื่อแก้ไข'
            }</span>
          </button>
        </div>
      </form>
    </div>
  </div>`;
}

export function renderScriptPasswordPromptModalHtml(errorMsg = ''): string {
  return `<div
    id="script-pw-modal-overlay"
    class="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
    role="dialog"
    aria-modal="true"
    aria-labelledby="script-pw-modal-title"
  >
    <div class="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-6 shadow-2xl">
      <div class="flex items-start justify-between gap-3">
        <div class="flex items-start gap-3">
          <div class="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F4ECF7] text-[#742B90]">
            ${iconSvg('shield-check', 'h-5 w-5')}
          </div>
          <div>
            <div class="text-[11px] font-bold tracking-wide text-[#742B90]">GOOGLE SHEETS WRITE AUTH</div>
            <h3 id="script-pw-modal-title" class="text-base font-bold text-black">ยืนยันรหัสผ่าน Google Sheets (Code.gs)</h3>
          </div>
        </div>
        <button
          type="button"
          data-script-pw-cancel="true"
          aria-label="ปิดหน้าต่างยืนยันรหัสผ่าน"
          class="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100 hover:text-black"
        >
          ${iconSvg('x', 'h-4 w-4')}
        </button>
      </div>

      <p class="mt-3 text-xs leading-relaxed text-zinc-600">
        กรุณากรอกรหัสผ่านที่ตั้งไว้ใน Apps Script (KM_WRITE_PASSWORD) เพื่ออนุญาตให้แก้ไข เพิ่ม หรือลบข้อมูลบน Google Sheets และ Google Drive
      </p>

      ${
        errorMsg
          ? `<div role="alert" class="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">${escapeHtml(errorMsg)}</div>`
          : ''
      }

      <form id="script-pw-modal-form" class="mt-4 space-y-4">
        <div>
          <label for="script-pw-prompt-input" class="block text-xs font-semibold text-black">รหัสผ่าน Google Sheets (Apps Script) *</label>
          <input
            id="script-pw-prompt-input"
            type="password"
            autocomplete="current-password"
            required
            placeholder="กรอกรหัสผ่าน Code.gs"
            class="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2.5 text-sm text-black focus:border-[#742B90] focus:outline-none"
          />
        </div>
        <div class="flex items-center justify-end gap-2.5">
          <button
            type="button"
            data-script-pw-cancel="true"
            class="rounded-lg border border-zinc-300 bg-white px-4 py-2 text-xs font-semibold text-black hover:bg-zinc-50"
          >
            ยกเลิก
          </button>
          <button
            type="submit"
            class="inline-flex items-center gap-1.5 rounded-lg bg-[#742B90] px-4 py-2 text-xs font-semibold text-white hover:bg-[#581E6E]"
          >
            ${iconSvg('check', 'h-3.5 w-3.5')}
            <span>ยืนยันและดำเนินการต่อ</span>
          </button>
        </div>
      </form>
    </div>
  </div>`;
}
