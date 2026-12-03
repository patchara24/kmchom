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
} from '../types/km';
import { ParsedWorkbookImport } from '../utils/xlsxExport';
import { ServerAuthStatus } from '../utils/authSession';
import { iconSvg } from './icons';

export function escapeHtml(value: unknown): string {
  const str = value == null ? '' : String(value);
  return str
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function safeUrl(raw: string | undefined, fallback = ''): string {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return fallback;
  if (trimmed.startsWith('/')) return trimmed;
  if (/^data:(image\/[a-zA-Z0-9+.-]+|application\/pdf);base64,/i.test(trimmed)) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return fallback;
  } catch {
    return fallback;
  }
}

export function schoolLogoHtml(className = 'w-10 h-10'): string {
  return `<img src="/api/school-logo" alt="ตราประจำโรงเรียนนครสวรรค์" data-school-logo="true" class="${escapeHtml(className)} object-contain shrink-0 rounded-md bg-white" />`;
}

export function schoolLogoFallbackSvg(className = 'w-10 h-10'): string {
  return `<svg viewBox="0 0 64 64" class="${escapeHtml(className)} shrink-0" role="img" aria-label="ตราประจำโรงเรียนนครสวรรค์">
    <rect width="64" height="64" rx="12" fill="#742B90" />
    <circle cx="32" cy="32" r="23" fill="none" stroke="#FFFFFF" stroke-width="2.5" />
    <path d="M32 14 L38 24 L46 24 L40 31 L43 42 L32 36 L21 42 L24 31 L18 24 L26 24 Z" fill="#FFFFFF" />
    <text x="32" y="53" text-anchor="middle" fill="#FFFFFF" font-size="8" font-weight="700" font-family="sans-serif">นว</text>
  </svg>`;
}

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('ไม่สามารถอ่านไฟล์ได้'));
      }
    };
    reader.onerror = () => reject(new Error('ไม่สามารถอ่านไฟล์ที่เลือกได้'));
    reader.readAsDataURL(file);
  });
}

export interface ConfirmDialogOptions {
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  onConfirm: () => void | Promise<void>;
}

export interface AppActions {
  getState: () => KmDatabaseState;
  getActiveSection: () => NavSection;
  getActiveTopicId: () => string;
  isEditingTopic: () => boolean;
  isReadOnlyMode: () => boolean;
  isUrlReadOnly: () => boolean;
  getAuthStatus: () => ServerAuthStatus;
  openAuthModal: (redirectSection?: NavSection) => void;
  lockSession: () => void;
  requestAppsScriptPassword: (
    onVerified: (password: string) => void | Promise<void>
  ) => void;
  navigateToSection: (section: NavSection) => void;
  openTopic: (topicId: string, editMode?: boolean) => void;
  setEditingTopic: (editing: boolean) => void;
  openSearchDrawer: (contextTitle?: string) => void;
  closeSearchDrawer: () => void;
  showToast: (msg: string) => void;
  openConfirm: (options: ConfirmDialogOptions) => void;
  openLightbox: (att: MediaAttachment) => void;
  saveTopic: (updated: KmTopic, previousId?: string) => void;
  createTopic: (newTopic: KmTopic) => void;
  deleteTopic: (topicId: string) => void;
  saveCategories: (categories: KmCategory[], reassignedTopics?: KmTopic[]) => void;
  updateAnnouncements: (items: AnnouncementItem[]) => void;
  updateBanner: (dataUrl: string) => void;
  updateSchedule: (slots: ScheduleSlot[]) => void;
  updateScheduleImage: (url: string) => void;
  updateWorkload: (items: WorkloadItem[]) => void;
  updateProfile: (profile: TeacherProfile) => void;
  deleteAttachment: (topicId: string, att: MediaAttachment) => Promise<void>;
  createGoogleDoc: (topic: KmTopic) => Promise<void>;
  importDatabase: (imported: ParsedWorkbookImport) => void;
  updateSyncMeta: (
    spreadsheetId: string,
    driveFolderId: string,
    appsScriptUrl: string,
    lastSyncedAt?: string,
    spreadsheetTitle?: string
  ) => void;
  resetDatabaseToDefaults: () => void;
  pullDatabase: (
    pulled: {
      categories: KmCategory[];
      topics: KmTopic[];
      schedule: ScheduleSlot[];
      workload: WorkloadItem[];
      profile: TeacherProfile;
    },
    lastSyncedAt: string
  ) => void;
}

export function renderConfirmModalHtml(opts: ConfirmDialogOptions): string {
  const danger = opts.danger ?? true;
  const confirmLabel = opts.confirmLabel ?? 'ยืนยันดำเนินการ';
  const cancelLabel = opts.cancelLabel ?? 'ยกเลิก';
  return `<div
    id="confirm-dialog-overlay"
    class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
    role="dialog"
    aria-modal="true"
    aria-labelledby="confirm-dialog-title"
  >
    <div class="w-full max-w-md rounded-xl border border-zinc-200 bg-white p-6 shadow-xl">
      <div class="flex items-start justify-between gap-4">
        <div class="flex items-start gap-3">
          <div class="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
            danger ? 'bg-red-50 text-red-700' : 'bg-[#F7F1FA] text-[#742B90]'
          }">
            ${iconSvg('alert-triangle', 'h-5 w-5')}
          </div>
          <div>
            <h3 id="confirm-dialog-title" class="text-base font-bold text-black">
              ${escapeHtml(opts.title)}
            </h3>
            <p class="mt-1.5 text-sm leading-relaxed text-zinc-700">
              ${escapeHtml(opts.description)}
            </p>
          </div>
        </div>
        <button
          type="button"
          data-confirm-cancel="true"
          aria-label="ปิดหน้าต่างยืนยัน"
          class="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100 hover:text-black"
        >
          ${iconSvg('x', 'h-4 w-4')}
        </button>
      </div>
      <div class="mt-6 flex items-center justify-end gap-3">
        <button
          type="button"
          data-confirm-cancel="true"
          class="rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-black hover:bg-zinc-50"
        >
          ${escapeHtml(cancelLabel)}
        </button>
        <button
          type="button"
          data-confirm-ok="true"
          class="rounded-lg px-4 py-2 text-sm font-semibold text-white transition-colors ${
            danger ? 'bg-red-600 hover:bg-red-700' : 'bg-[#742B90] hover:bg-[#581E6E]'
          }"
        >
          ${escapeHtml(confirmLabel)}
        </button>
      </div>
    </div>
  </div>`;
}

export function renderLightboxModalHtml(att: MediaAttachment): string {
  const isCanva = att.kind === 'canva';
  const safeHref = safeUrl(att.url);
  const safeEmbed = safeUrl(att.embedUrl || att.url);
  return `<div
    id="lightbox-overlay"
    class="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4"
    role="dialog"
    aria-modal="true"
  >
    <div class="relative max-h-[90vh] w-full max-w-4xl overflow-hidden rounded-xl bg-white">
      <div class="flex items-center justify-between border-b border-zinc-200 px-4 py-3">
        <span class="flex items-center gap-2 text-sm font-bold text-black">
          ${
            isCanva
              ? iconSvg('palette', 'h-4 w-4 text-[#00C4CC]')
              : iconSvg('image', 'h-4 w-4 text-[#742B90]')
          }
          <span>${escapeHtml(att.name)}</span>
        </span>
        <div class="flex items-center gap-2">
          ${
            isCanva && safeHref
              ? `<a href="${escapeHtml(safeHref)}" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1 rounded-lg border border-[#742B90] px-2.5 py-1 text-xs font-semibold text-[#742B90] hover:bg-[#F7F1FA]">
                  <span>เปิดใน Canva</span>
                  ${iconSvg('external-link', 'h-3.5 w-3.5')}
                </a>`
              : ''
          }
          <button
            type="button"
            data-lightbox-close="true"
            aria-label="ปิดภาพขยาย"
            class="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100 hover:text-black"
          >
            ${iconSvg('x', 'h-5 w-5')}
          </button>
        </div>
      </div>
      ${
        isCanva
          ? `<iframe src="${escapeHtml(safeEmbed)}" title="${escapeHtml(att.name)}" allowfullscreen class="h-[70vh] w-full border-0 bg-zinc-50"></iframe>`
          : `<img src="${escapeHtml(safeHref)}" alt="${escapeHtml(att.name)}" class="max-h-[75vh] w-full object-contain bg-zinc-950" />`
      }
      ${
        att.caption
          ? `<div class="px-4 py-3 text-xs text-zinc-700">${escapeHtml(att.caption)}</div>`
          : ''
      }
    </div>
  </div>`;
}
