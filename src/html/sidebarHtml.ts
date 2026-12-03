import { KmDatabaseState, NavSection } from '../types/km';
import { AppActions, escapeHtml, schoolLogoHtml } from './dom';
import { IconName, iconSvg } from './icons';

interface SidebarSubItem {
  id: string;
  label: string;
  icon: IconName;
  active: boolean;
  count?: number;
  href?: string;
  navSection?: NavSection;
  topicId?: string;
  actionType?: 'search';
}

interface SidebarGroup {
  id: string;
  title: string;
  subtitle?: string;
  icon: IconName;
  totalCount: number;
  items: SidebarSubItem[];
}

function getCategoryIcon(domainId: string, index: number): IconName {
  if (domainId === 'domain1' || index === 0) return 'learning-mgmt';
  if (domainId === 'domain2' || index === 1) return 'student-dev';
  if (domainId === 'domain3' || index === 2) return 'teacher-prof-dev';
  if (domainId === 'domain4' || index === 3) return 'student-support-sys';
  return 'file-check-2';
}

function getTopicIcon(topicId: string, menuTitle: string): IconName {
  const title = menuTitle.trim();
  if (topicId === 'd1-lesson-plan' || title === 'แผนการสอน') return 'lesson-plan';
  if (topicId === 'd1-supervision' || title === 'นิเทศการสอน') return 'supervision';
  if (topicId === 'd1-research' || title === 'วิจัยในชั้นเรียน') return 'classroom-research';
  if (topicId === 'd1-media' || title === 'สื่อการสอน') return 'teaching-media';
  if (topicId === 'd2-student-works' || title === 'ผลงานนักเรียน') return 'student-works';
  if (topicId === 'd2-character' || title === 'คุณลักษณะอันพึงประสงค์') return 'desirable-traits';
  if (topicId === 'd2-competency' || title === 'กิจกรรมเสริมสร้างสมรรถนะผู้เรียน') return 'student-competency';
  if (topicId === 'd3-pa' || title === 'PA') return 'menu-pa';
  if (topicId === 'd3-plc' || title === 'PLC') return 'menu-plc';
  if (topicId === 'd3-tsar' || topicId === 'd2-tsar' || title === 'T-SAR') return 'menu-tsar';
  if (topicId === 'd4-curriculum' || title === 'รายงานการใช้หลักสูตร' || title === 'รายงานผลการใช้หลักสูตร') {
    return 'curriculum-report';
  }
  if (topicId === 'd4-care' || title === 'ดูแลช่วยเหลือนักเรียน' || title === 'ระบบดูแลช่วยเหลือนักเรียน') {
    return 'student-care';
  }
  return 'file-text';
}

export function renderHeaderHtml(
  state: KmDatabaseState,
  activeSection: NavSection,
  activeTopicId: string,
  mobileMenuOpen: boolean,
  isReadOnlyMode: boolean
): string {
  const activeTopic = state.topics.find((t) => t.id === activeTopicId) ?? state.topics[0];
  const sortedCategories = [...state.categories].sort((a, b) => a.sortOrder - b.sortOrder).slice(0, 4);

  const catLinks = sortedCategories
    .map((cat, idx) => {
      const firstInCat = state.topics.find((t) => t.domainId === cat.id);
      const domainMatch = cat.title.match(/^(ด้านที่\s+\S+)/);
      const shortTitle =
        cat.id === 'domain4' || cat.title === 'ระบบสนับสนุนและดูแลผู้เรียน'
          ? 'ดูแลผู้เรียน'
          : domainMatch
            ? domainMatch[1]
            : cat.title.split(/\s+/).slice(0, 2).join(' ') || `หมวด ${idx + 1}`;
      const isCatActive = activeSection === 'topic-view' && activeTopic?.domainId === cat.id;
      return `<button
        type="button"
        data-header-cat="${escapeHtml(cat.id)}"
        data-first-topic="${escapeHtml(firstInCat?.id ?? '')}"
        class="whitespace-nowrap shrink-0 transition-colors hover:text-[#742B90] ${
          isCatActive ? 'font-bold text-[#742B90]' : ''
        }"
      >${escapeHtml(shortTitle)}</button>`;
    })
    .join('');

  const rightZone = isReadOnlyMode
    ? `<span class="rounded-lg border border-[#742B90]/25 bg-[#F7F1FA] px-3 py-1.5 text-xs font-semibold text-[#742B90] whitespace-nowrap">
        โหมดเผยแพร่ · อ่านอย่างเดียว
      </span>`
    : `<button
        type="button"
        data-nav="database-xlsx"
        class="rounded-lg bg-[#742B90] px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#581E6E] whitespace-nowrap shrink-0 sm:px-4"
      >
        <span class="sm:hidden">ฐานข้อมูล KM</span>
        <span class="hidden sm:inline">จัดการฐานข้อมูล (6 ชีต)</span>
      </button>`;

  const isDashActive =
    activeSection === 'home-dashboard' ||
    activeSection === 'home-schedule' ||
    activeSection === 'home-workload';

  return `<div class="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-3 px-4 sm:gap-8 sm:px-6">
    <div class="flex min-w-0 items-center gap-2 sm:gap-3">
      <button
        type="button"
        id="mobile-menu-toggle"
        aria-label="เปิดเมนูนำทาง"
        class="rounded-lg p-2 text-black hover:bg-zinc-100 lg:hidden shrink-0"
      >
        ${mobileMenuOpen ? iconSvg('x', 'h-5 w-5') : iconSvg('menu', 'h-5 w-5')}
      </button>
      <button
        type="button"
        data-nav="home"
        class="flex min-w-0 items-center gap-2 text-left"
      >
        ${schoolLogoHtml('h-8 w-8 sm:h-9 sm:w-9 shrink-0')}
        <span class="font-display truncate text-sm font-bold tracking-tight text-[#742B90] sm:text-lg whitespace-nowrap">
          KM ครูพัชรา ทาเอื้อ โรงเรียนนครสวรรค์
        </span>
      </button>
    </div>

    <nav aria-label="เมนูหลัก" class="hidden lg:flex items-center gap-4 text-sm font-medium text-zinc-700 xl:gap-5">
      <a
        href="#home"
        data-nav="home"
        class="whitespace-nowrap shrink-0 transition-colors hover:text-[#742B90] ${
          activeSection === 'home' ? 'font-bold text-[#742B90]' : ''
        }"
      >หน้าแรก</a>
      <button
        type="button"
        data-nav="home-dashboard"
        class="whitespace-nowrap shrink-0 transition-colors hover:text-[#742B90] ${
          isDashActive ? 'font-bold text-[#742B90]' : ''
        }"
      >Dashboard KM</button>
      <button
        type="button"
        data-nav="profile-personal"
        class="whitespace-nowrap shrink-0 transition-colors hover:text-[#742B90] ${
          activeSection.startsWith('profile-') ? 'font-bold text-[#742B90]' : ''
        }"
      >ประวัติครู</button>
      ${catLinks}
    </nav>

    <div class="shrink-0">${rightZone}</div>
  </div>`;
}

export function renderFooterHtml(state: KmDatabaseState): string {
  return `<div class="mx-auto flex max-w-[1440px] flex-col justify-between gap-2 sm:flex-row sm:items-center">
    <span>ระบบจัดการความรู้ (KM) ครู คศ.3 · ${escapeHtml(state.profile.fullName)} · ${escapeHtml(state.profile.schoolName)}</span>
    <span>พัฒนาเพื่อการประเมิน ว9/2564 (PA) · โรงเรียนนครสวรรค์</span>
  </div>`;
}

export function renderSidebarHtml(
  state: KmDatabaseState,
  activeSection: NavSection,
  activeTopicId: string,
  isReadOnlyMode: boolean,
  collapsedGroups: Record<string, boolean>
): string {
  const sortedCategories = [...state.categories].sort((a, b) => a.sortOrder - b.sortOrder);

  const groups: SidebarGroup[] = [
    {
      id: 'group-home',
      title: 'HOME',
      icon: 'home',
      totalCount: 2,
      items: [
        {
          id: 'home',
          label: 'หน้าแรก',
          icon: 'home',
          active: activeSection === 'home',
          href: '#home',
          navSection: 'home',
        },
        {
          id: 'home-dashboard',
          label: 'Dashboard KM',
          icon: 'layout-dashboard',
          active: activeSection === 'home-dashboard',
          navSection: 'home-dashboard',
        },
      ],
    },
    {
      id: 'group-profile',
      title: 'PROFILE',
      icon: 'user',
      totalCount: 5,
      items: [
        {
          id: 'profile-personal',
          label: 'ประวัติส่วนตัว',
          icon: 'user',
          active: activeSection === 'profile-personal',
          href: '#profile-personal',
          navSection: 'profile-personal',
        },
        {
          id: 'profile-career',
          label: 'ประวัติการทำงาน',
          icon: 'book-open',
          active: activeSection === 'profile-career',
          href: '#profile-career',
          navSection: 'profile-career',
        },
        {
          id: 'profile-subjects',
          label: 'รายวิชาที่สอน',
          icon: 'book-open',
          active: activeSection === 'profile-subjects',
          href: '#profile-subjects',
          navSection: 'profile-subjects',
        },
        {
          id: 'home-schedule',
          label: 'ตารางสอน',
          icon: 'calendar',
          active: activeSection === 'home-schedule',
          href: '#profile-schedule',
          navSection: 'home-schedule',
        },
        {
          id: 'home-workload',
          label: 'ภาระงาน',
          icon: 'clipboard-list',
          active: activeSection === 'home-workload',
          href: '#profile-workload',
          navSection: 'home-workload',
        },
      ],
    },
    ...sortedCategories.map((dom, index): SidebarGroup => {
      const domTopics = state.topics.filter((t) => t.domainId === dom.id);
      return {
        id: dom.id,
        title: dom.title,
        subtitle: dom.indicatorsLabel,
        icon: getCategoryIcon(dom.id, index),
        totalCount: domTopics.length,
        items: domTopics.map((topic) => ({
          id: topic.id,
          label: topic.menuTitle,
          icon: getTopicIcon(topic.id, topic.menuTitle),
          active: activeSection === 'topic-view' && activeTopicId === topic.id,
          count: topic.evidenceRows.length,
          topicId: topic.id,
        })),
      };
    }),
  ];

  if (!isReadOnlyMode) {
    groups.push({
      id: 'group-database',
      title: 'ฐานข้อมูล & เชื่อมต่อระบบ',
      icon: 'database',
      totalCount: 3,
      items: [
        {
          id: 'database-xlsx',
          label: 'ฐานข้อมูล Google Sheets (6 ชีต)',
          icon: 'database',
          active: activeSection === 'database-xlsx',
          navSection: 'database-xlsx',
        },
        {
          id: 'workspace-sync',
          label: 'Google Sheets & Drive',
          icon: 'folder-sync',
          active: activeSection === 'workspace-sync',
          navSection: 'workspace-sync',
        },
        {
          id: 'search-km-assistant',
          label: 'สืบค้นเกณฑ์ PA/KM ออนไลน์',
          icon: 'search',
          active: false,
          actionType: 'search',
        },
      ],
    });
  }

  const driveFolderId = state.sync.driveFolderId.trim();
  const driveUrl = driveFolderId
    ? `https://drive.google.com/drive/folders/${encodeURIComponent(driveFolderId)}`
    : 'https://drive.google.com/drive/folders/1JzU4mtcXEM2ZDHTSdqS8wbbej-Ce7Mbs';

  const groupsHtml = groups
    .map((group) => {
      const hasActiveChild = group.items.some((item) => item.active);
      const isCollapsed = Boolean(collapsedGroups[group.id]);
      const isDomainGroup = !group.id.startsWith('group-');

      const itemsHtml =
        group.items.length === 0
          ? `<div class="px-2 py-2 text-center text-[11px] text-zinc-500">ยังไม่มีเมนูย่อยในหมวดนี้</div>`
          : group.items
              .map((item) => {
                const classes = `flex w-full cursor-pointer items-center gap-2 rounded-lg border px-2 py-1.5 text-left transition-all ${
                  item.active
                    ? 'border-[#B98CCA] bg-[#814297] font-bold text-white shadow-sm'
                    : 'border-[#D5B9E1] bg-[#E7D8EF]/85 text-[#2A0F35] hover:border-[#B98CCA] hover:bg-[#D5B9E1]/75'
                }`;

                const iconWrapperClass = item.active
                  ? 'bg-white/20 text-[#FDE68A] ring-1 ring-white/30'
                  : isDomainGroup
                    ? 'border border-[#B98CCA]/70 bg-gradient-to-br from-white to-[#F4ECF7] text-[#742B90] shadow-xs'
                    : 'border border-[#D5B9E1]/60 bg-white/85 text-[#742B90]';

                const inner = `<span class="flex ${isDomainGroup ? 'h-7 w-7 rounded-lg' : 'h-6 w-6 rounded-md'} shrink-0 items-center justify-center ${iconWrapperClass}">
                  ${iconSvg(item.icon, isDomainGroup ? 'h-4 w-4' : 'h-3.5 w-3.5')}
                </span>
                <span class="min-w-0 flex-1 text-xs leading-tight ${
                  item.active ? 'font-bold' : 'font-semibold'
                }">${escapeHtml(item.label)}</span>
                ${
                  typeof item.count === 'number'
                    ? `<span class="shrink-0 rounded-full px-1.5 py-0.5 text-[11px] font-bold tabular-nums ${
                        item.active ? 'bg-[#FBBF24] text-[#2A0F35]' : 'bg-[#9A5DAE] text-white'
                      }">${item.count}</span>`
                    : ''
                }`;

                const dataAttrs = item.navSection
                  ? `data-sidebar-nav="${escapeHtml(item.navSection)}"`
                  : item.topicId
                    ? `data-sidebar-topic="${escapeHtml(item.topicId)}"`
                    : item.actionType === 'search'
                      ? `data-sidebar-action="search"`
                      : '';

                if (item.href) {
                  return `<a href="${escapeHtml(item.href)}" ${dataAttrs} class="${classes}">${inner}</a>`;
                }
                return `<button type="button" ${dataAttrs} class="${classes}">${inner}</button>`;
              })
              .join('');

      return `<div class="overflow-hidden rounded-xl border shadow-[0_1px_2px_0_rgba(0,0,0,0.05)] transition-colors ${
        hasActiveChild ? 'border-[#B98CCA] bg-[#F4ECF7]' : 'border-[#D5B9E1] bg-[#F4ECF7]/75'
      }">
        <button
          type="button"
          data-sidebar-group-toggle="${escapeHtml(group.id)}"
          aria-expanded="${!isCollapsed}"
          class="flex w-full cursor-pointer items-center justify-between gap-2 px-2.5 py-2 text-left transition ${
            hasActiveChild ? 'bg-[#814297] text-white' : 'bg-[#9A5DAE] text-white hover:bg-[#814297]'
          }"
        >
          <div class="flex min-w-0 items-center gap-2">
            ${
              isDomainGroup
                ? `<span class="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/15 text-[#FDE68A] ring-1 ring-white/25">${iconSvg(group.icon, 'h-4 w-4')}</span>`
                : iconSvg(group.icon, 'h-4 w-4 shrink-0 text-[#FDE68A]')
            }
            <div class="min-w-0">
              <div class="text-xs font-bold leading-tight">${escapeHtml(group.title)}</div>
              ${
                group.subtitle
                  ? `<div class="text-[10px] font-medium text-white/85">${escapeHtml(group.subtitle)}</div>`
                  : ''
              }
            </div>
          </div>
          <div class="flex shrink-0 items-center gap-1">
            <span class="rounded-full border border-[#D5B9E1] bg-white/95 px-1.5 py-0.5 text-[11px] font-bold text-[#431853] tabular-nums">
              ${group.totalCount}
            </span>
            ${iconSvg(
              'chevron-down',
              'h-4 w-4 text-[#FDE68A] transition-transform duration-200',
              `transform: ${isCollapsed ? 'rotate(-90deg)' : 'rotate(0deg)'}`
            )}
          </div>
        </button>
        <div
          data-sidebar-group-body="${escapeHtml(group.id)}"
          class="${isCollapsed ? 'hidden' : 'block'} space-y-1 border-t border-[#D5B9E1] bg-[#F4ECF7]/85 p-1.5"
        >
          ${itemsHtml}
        </div>
      </div>`;
    })
    .join('');

  return `<div class="h-full space-y-3.5 overflow-y-auto bg-[#FAF6FB] p-3 text-sm">
    <div class="overflow-hidden rounded-2xl border-[1.5px] border-[#B98CCA] bg-white shadow-[0_4px_20px_-2px_rgba(116,43,144,0.08)]">
      <div class="flex min-h-[50px] items-center justify-between bg-gradient-to-r from-[#742B90] via-[#8D4AA2] to-[#A56AB7] px-3.5 py-2.5 text-white">
        <div class="flex items-center gap-2 font-display text-sm font-bold sm:text-base">
          ${iconSvg('list', 'h-4 w-4 shrink-0 text-[#FDE68A]')}
          <span>เมนูหลัก</span>
        </div>
        <button
          type="button"
          data-sidebar-nav="home"
          title="กลับหน้าแรก"
          aria-label="กลับหน้าแรก"
          class="cursor-pointer rounded-xl bg-white/15 p-1.5 text-white transition hover:bg-white/30"
        >
          ${iconSvg('home', 'h-4 w-4')}
        </button>
      </div>
      <div class="space-y-2.5 bg-[#FAF6FB]/80 p-2.5">
        ${groupsHtml}
      </div>
    </div>

    <div class="rounded-2xl border border-purple-500/30 bg-gradient-to-br from-[#5B2072] to-[#2A0F35] p-3.5 text-white shadow-md">
      <div class="flex items-center gap-2 text-xs font-bold text-[#FDE68A]">
        ${iconSvg('sparkles', 'h-4 w-4 shrink-0')}
        <span>คลังข้อมูล Teacher KMS</span>
      </div>
      <p class="mt-1 text-[11px] leading-relaxed text-purple-200">
        เข้าถึงแผนการสอน ผลงานนักเรียน สื่อการเรียนรู้ และเอกสารใน Google Drive
      </p>
      <a
        href="${escapeHtml(driveUrl)}"
        target="_blank"
        rel="noopener noreferrer"
        class="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#FBBF24] px-3 py-2 text-xs font-bold text-[#2A0F35] shadow transition hover:bg-[#F59E0B]"
      >
        ${iconSvg('folder-open', 'h-4 w-4 shrink-0')}
        <span>เปิดโฟลเดอร์ Google Drive</span>
      </a>
    </div>

    <div class="px-1 pb-2 text-center text-[11px] text-zinc-500">
      โรงเรียนนครสวรรค์ · สพม.นว.
    </div>
  </div>`;
}

export function bindSidebarEvents(
  container: HTMLElement,
  actions: AppActions,
  collapsedGroups: Record<string, boolean>,
  onToggleGroup: (groupId: string) => void
): void {
  container.onclick = (e) => {
    const target = e.target as HTMLElement;
    const toggleBtn = target.closest<HTMLElement>('[data-sidebar-group-toggle]');
    if (toggleBtn) {
      const groupId = toggleBtn.dataset.sidebarGroupToggle;
      if (groupId) {
        onToggleGroup(groupId);
      }
      return;
    }

    const navEl = target.closest<HTMLElement>('[data-sidebar-nav]');
    if (navEl) {
      e.preventDefault();
      const sec = navEl.dataset.sidebarNav as NavSection | undefined;
      if (sec) actions.navigateToSection(sec);
      return;
    }

    const topicEl = target.closest<HTMLElement>('[data-sidebar-topic]');
    if (topicEl) {
      e.preventDefault();
      const tid = topicEl.dataset.sidebarTopic;
      if (tid) actions.openTopic(tid, false);
      return;
    }

    const actionEl = target.closest<HTMLElement>('[data-sidebar-action]');
    if (actionEl && actionEl.dataset.sidebarAction === 'search') {
      e.preventDefault();
      actions.openSearchDrawer();
    }
  };
}
