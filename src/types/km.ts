export type DomainId = string;

export interface KmCategory {
  id: string;
  title: string;
  indicatorsLabel: string;
  sortOrder: number;
}

export type NavSection =
  | 'home'
  | 'home-dashboard'
  | 'home-schedule'
  | 'home-workload'
  | 'profile-personal'
  | 'profile-career'
  | 'profile-subjects'
  | 'topic-view'
  | 'database-xlsx'
  | 'workspace-sync';

export interface AnnouncementItem {
  id: string;
  title: string;
  dateLabel: string;
  summary: string;
  targetTopicId?: string;
  targetSection?: NavSection;
}

export type EvidenceStatus = 'ครบถ้วน' | 'กำลังดำเนินการ' | 'รอตรวจสอบ';

export interface EvidenceRow {
  id: string;
  title: string;
  fileType: 'PDF' | 'รูปภาพ' | 'Google Sheets' | 'Google Docs' | 'Google Slides' | 'Google Drive' | 'Canva' | 'เอกสาร';
  recordedDate: string;
  linkUrl: string;
  status: EvidenceStatus;
  note: string;
}

export interface MediaAttachment {
  id: string;
  name: string;
  kind: 'image' | 'pdf' | 'canva';
  url: string;
  embedUrl?: string;
  driveFileId?: string;
  uploadedAt: string;
  caption: string;
}

export interface WorkspaceLinks {
  driveFolderUrl: string;
  sheetsUrl: string;
  docsUrl: string;
  slidesUrl: string;
  canvaUrl?: string;
}

export interface KmTopic {
  id: string;
  domainId: DomainId;
  domainTitle: string;
  indicatorCountLabel: string;
  indicatorCode: string;
  menuTitle: string;
  academicYear: string;
  fiscalYear: string;
  description: string;
  objectives: string[];
  evidenceRows: EvidenceRow[];
  attachments: MediaAttachment[];
  workspaceLinks: WorkspaceLinks;
  studentOutcomes: string;
  studentMetrics: Array<{ label: string; value: string }>;
  reflection: string;
  improvementNotes?: string;
  nextSteps: string;
  status: EvidenceStatus;
  updatedAt: string;
}

export interface ScheduleSlot {
  id: string;
  day: 'จันทร์' | 'อังคาร' | 'พุธ' | 'พฤหัสบดี' | 'ศุกร์';
  period: number; // 1..8
  timeRange: string;
  subjectCode: string;
  subjectName: string;
  classroom: string;
  room: string;
  isActivity?: boolean;
}

export interface WorkloadItem {
  id: string;
  category: string;
  taskTitle: string;
  hoursPerWeek: number;
  detail: string;
}

export interface CareerRecord {
  id: string;
  period: string;
  position: string;
  department: string;
  school: string;
}

export interface TaughtSubject {
  id: string;
  code: string;
  name: string;
  gradeLevel: string;
  credits: number;
  hoursPerWeek: number;
  semester: string;
}

export interface TeacherProfile {
  fullName: string;
  position: string;
  academicStanding: string;
  subjectGroup: string;
  schoolName: string;
  affiliation: string;
  email: string;
  phone: string;
  education: string[];
  motto: string;
  avatarUrl: string;
  careerHistory: CareerRecord[];
  taughtSubjects: TaughtSubject[];
}

export interface SyncMetadata {
  spreadsheetId: string;
  spreadsheetTitle: string;
  driveFolderId: string;
  appsScriptUrl: string;
  lastSyncedAt: string;
}

export interface KmDatabaseState {
  headerBannerUrl: string;
  scheduleReferenceUrl: string;
  profile: TeacherProfile;
  categories: KmCategory[];
  schedule: ScheduleSlot[];
  workload: WorkloadItem[];
  topics: KmTopic[];
  announcements?: AnnouncementItem[];
  sync: SyncMetadata;
}
