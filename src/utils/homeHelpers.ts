import { KmTopic, MediaAttachment, ScheduleSlot } from '../types/km';

export interface BriefScheduleRow {
  timeSlot: string;
  days: Record<'จันทร์' | 'อังคาร' | 'พุธ' | 'พฤหัสบดี' | 'ศุกร์', string>;
}

const WEEKDAYS: Array<'จันทร์' | 'อังคาร' | 'พุธ' | 'พฤหัสบดี' | 'ศุกร์'> = [
  'จันทร์',
  'อังคาร',
  'พุธ',
  'พฤหัสบดี',
  'ศุกร์',
];

export function buildBriefScheduleRows(
  schedule: ScheduleSlot[],
  maxRows = 4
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
        timeSlot: key,
        days: {
          จันทร์: '-',
          อังคาร: '-',
          พุธ: '-',
          พฤหัสบดี: '-',
          ศุกร์: '-',
        },
      });
    }
    const row = rowMap.get(key)!;
    const label = slot.subjectCode?.trim() || slot.subjectName?.trim() || '-';
    row.days[slot.day] = label;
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
