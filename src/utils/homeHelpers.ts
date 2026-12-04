import { KmTopic, MediaAttachment, ScheduleSlot } from '../types/km';

export interface BriefScheduleCell {
  subjectCode: string;
  classroom: string;
  room: string;
  isActivity?: boolean;
}

export interface BriefScheduleRow {
  period: number;
  timeSlot: string;
  days: Record<'จันทร์' | 'อังคาร' | 'พุธ' | 'พฤหัสบดี' | 'ศุกร์', BriefScheduleCell | null>;
}

export const SCHEDULE_DAYS: Array<'จันทร์' | 'อังคาร' | 'พุธ' | 'พฤหัสบดี' | 'ศุกร์'> = [
  'จันทร์',
  'อังคาร',
  'พุธ',
  'พฤหัสบดี',
  'ศุกร์',
];

export const SCHEDULE_PERIODS = [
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

export function getScheduleSlot(
  schedule: ScheduleSlot[],
  day: ScheduleSlot['day'],
  period: number
): ScheduleSlot | undefined {
  return schedule.find((s) => s.day === day && s.period === period);
}

const WEEKDAYS = SCHEDULE_DAYS;

export function buildBriefScheduleRows(
  schedule: ScheduleSlot[],
  maxRows = 9
): BriefScheduleRow[] {
  const sorted = [...schedule].sort((a, b) => a.period - b.period);
  const timeOrder: string[] = [];
  const rowMap = new Map<string, BriefScheduleRow>();

  for (const slot of sorted) {
    if (!WEEKDAYS.includes(slot.day)) continue;
    const key = slot.timeRange.trim();
    if (!key) continue;
    if (!rowMap.has(key)) {
      timeOrder.push(key);
      rowMap.set(key, {
        period: slot.period,
        timeSlot: key,
        days: {
          จันทร์: null,
          อังคาร: null,
          พุธ: null,
          พฤหัสบดี: null,
          ศุกร์: null,
        },
      });
    }
    const row = rowMap.get(key)!;
    const subjectCode = slot.subjectCode?.trim() || slot.subjectName?.trim() || '-';
    row.days[slot.day] = {
      subjectCode,
      classroom: slot.classroom?.trim() || '',
      room: slot.room?.trim() || '',
      isActivity: slot.isActivity,
    };
  }

  return timeOrder.slice(0, maxRows).map((t) => rowMap.get(t)!);
}

export interface HomeActivityPhoto {
  id: string;
  url: string;
  caption: string;
  topicId: string;
  topicTitle: string;
}

export function collectHomeActivityPhotos(
  topics: KmTopic[],
  maxItems = 5
): HomeActivityPhoto[] {
  const seenUrls = new Set<string>();
  const results: HomeActivityPhoto[] = [];

  for (const topic of topics) {
    for (const att of topic.attachments as MediaAttachment[]) {
      if (att.kind !== 'image' || !att.url || seenUrls.has(att.url)) continue;
      seenUrls.add(att.url);
      results.push({
        id: att.id,
        url: att.url,
        caption: att.caption || att.name || topic.menuTitle,
        topicId: topic.id,
        topicTitle: topic.menuTitle,
      });
      if (results.length >= maxItems) {
        return results;
      }
    }
  }

  return results;
}
