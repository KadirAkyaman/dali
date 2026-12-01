import React, { useEffect, useState } from 'react';
import {
  Activity,
  CalendarCheck2,
  CalendarHeart,
  ChevronDown,
  Timer,
  Flame,
  FileText,
  RotateCw,
  BarChart3,
  Building2,
  CalendarDays,
  CalendarRange,
  Camera,
  CheckCircle2,
  Clipboard,
  Settings2,
  Minimize2,
  FolderKanban,
  CircleDollarSign,
  Inbox,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react';
import { SojiToolsMenu } from './SojiToolsMenu';
import { useTasks } from '../../app/providers/TaskProvider';
import { OptionalModuleKey } from '../../types/settings';
import { localClientRepository } from '../../repositories/localClientRepository';
import { localReceivableRepository } from '../../repositories/localReceivableRepository';
import { localSpecialDayRepository } from '../../repositories/localSpecialDayRepository';
import { getAlertSpecialDays } from '../../domain/specialDays/specialDayService';
import styles from './Sidebar.module.css';

export type ActiveTab =
  | 'today'
  | 'assistant'
  | 'backlog'
  | 'weekly'
  | 'calendar'
  | 'special_days'
  | 'projects'
  | 'clients'
  | 'institutions'
  | 'institution_content'
  | 'focus'
  | 'habits'
  | 'notes'
  | 'routines'
  | 'media'
  | 'clipboard'
  | 'captures'
  | 'pdf_tools'
  | 'image_tools'
  | 'time_tracker'
  | 'analytics'
  | 'completed'
  | 'settings';

interface SidebarProps {
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  onToggleWidgetMode?: () => void;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
}

interface NavEntry {
  id: ActiveTab;
  label: string;
  icon: React.FC<{ className?: string }>;
  moduleKey?: OptionalModuleKey;
  badge?: number;
  badgeTone?: 'accent' | 'danger';
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  onTabChange,
  onToggleWidgetMode,
  collapsed = false,
  onToggleCollapse,
}) => {
  const { allTasks, backlogTasks, todayStr, settings } = useTasks();
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [, setSpecialTick] = useState(0);

  useEffect(() => {
    const onSpecialChanged = () => setSpecialTick((n) => n + 1);
    window.addEventListener('dali:special-days-changed', onSpecialChanged);
    window.addEventListener('dali:receivables-changed', onSpecialChanged);
    return () => {
      window.removeEventListener('dali:special-days-changed', onSpecialChanged);
      window.removeEventListener('dali:receivables-changed', onSpecialChanged);
    };
  }, []);

  const toggleGroup = (title: string) => {
    setCollapsedGroups((prev) => ({ ...prev, [title]: !prev[title] }));
  };

  const todayPendingCount = allTasks.filter(
    (t) => t.scheduled_date === todayStr && t.status === 'open'
  ).length;
  const backlogPendingCount = backlogTasks.filter((t) => t.status === 'open').length;
  const overdueClientsCount =
    localClientRepository.getOverdueAlerts(todayStr).length +
    localReceivableRepository.getDueAlerts(todayStr).length;
  const specialDaysAlertCount = getAlertSpecialDays(
    localSpecialDayRepository.getSpecialDays(),
    todayStr
  ).length;

  const groups: { title: string; items: NavEntry[] }[] = [
    {
      title: 'Planlama',
      items: [
        {
          id: 'today',
          label: 'Günlük Akış',
          icon: CalendarCheck2,
          badge: todayPendingCount || undefined,
          badgeTone: 'accent',
        },
        {
          id: 'backlog',
          label: 'Bekleme Havuzu',
          icon: Inbox,
          moduleKey: 'backlog',
          badge: backlogPendingCount || undefined,
          badgeTone: 'accent',
        },
        { id: 'weekly', label: 'Haftalık Plan', icon: CalendarRange, moduleKey: 'weekly' },
        { id: 'calendar', label: 'Takvim', icon: CalendarDays },
        {
          id: 'special_days',
          label: 'Özel Günler',
          icon: CalendarHeart,
          moduleKey: 'special_days',
          badge: specialDaysAlertCount || undefined,
          badgeTone: 'accent',
        },
        { id: 'routines', label: 'Tekrarlananlar', icon: RotateCw, moduleKey: 'routines' },
        { id: 'completed', label: 'Tamamlananlar', icon: CheckCircle2 },
      ],
    },
    {
      title: 'Çalışma Alanı',
      items: [
        { id: 'projects', label: 'Projeler', icon: FolderKanban, moduleKey: 'projects' },
        { id: 'notes', label: 'Notlar', icon: FileText, moduleKey: 'notes' },
        { id: 'focus', label: 'Odaklan', icon: Timer, moduleKey: 'focus' },
        { id: 'time_tracker', label: 'Süre Günlüğü', icon: Activity, moduleKey: 'time_tracker' },
        { id: 'clipboard', label: 'Pano', icon: Clipboard, moduleKey: 'clipboard' },
        { id: 'captures', label: 'Ekran Yakalamaları', icon: Camera, moduleKey: 'captures' },
      ],
    },
    {
      title: 'Takip & Finans',
      items: [
        { id: 'habits', label: 'Alışkanlıklar', icon: Flame, moduleKey: 'habits' },
        { id: 'institutions', label: 'Kurumlar', icon: Building2, moduleKey: 'institutions' },
        { id: 'institution_content', label: 'Kurum İçerikleri', icon: FileText, moduleKey: 'institution_content' },
        {
          id: 'clients',
          label: 'Finans',
          icon: CircleDollarSign,
          moduleKey: 'clients',
          badge: overdueClientsCount || undefined,
          badgeTone: 'danger',
        },
        { id: 'analytics', label: 'İstatistikler', icon: BarChart3, moduleKey: 'analytics' },
      ],
    },
  ];

  const enabledModules = settings.enabled_modules;
  const visibleGroups = groups
    .map((group) => ({
      ...group,
      items: group.items.filter(
        (item) => !item.moduleKey || enabledModules?.[item.moduleKey] !== false
      ),
    }))
    .filter((group) => group.items.length > 0);

  return (
    <aside className={`${styles.sidebar} ${collapsed ? styles.sidebarCollapsed : ''}`}>
      <div className={styles.scrollArea}>
        {visibleGroups.map((group) => {
          const isGroupCollapsed = !collapsed && Boolean(collapsedGroups[group.title]);
          return (
            <div key={group.title} className={styles.section}>
              {!collapsed && (
                <button
                  type="button"
                  className={styles.sectionToggle}
                  onClick={() => toggleGroup(group.title)}
                  aria-expanded={!isGroupCollapsed}
                >
                  <span>{group.title}</span>
                  <ChevronDown
                    size={12}
                    className={`${styles.sectionChevron} ${
                      isGroupCollapsed ? styles.sectionChevronCollapsed : ''
                    }`}
                  />
                </button>
              )}
              {!isGroupCollapsed && (
                <nav className={styles.navGroup} aria-label={group.title}>
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const isActive = activeTab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        className={`${styles.navItem} ${isActive ? styles.navItemActive : ''}`}
                        onClick={() => onTabChange(item.id)}
                        aria-label={item.label}
                        title={collapsed ? item.label : undefined}
                      >
                        <Icon className={styles.navItemIcon} />
                        {!collapsed && <span className={styles.navLabel}>{item.label}</span>}
                        {!collapsed && item.badge !== undefined && (
                          <span
                            className={`${styles.badge} ${
                              item.badgeTone === 'danger' ? styles.badgeDanger : styles.badgeAccent
                            }`}
                          >
                            {item.badge}
                          </span>
                        )}
                      </button>
                    );
                  })}
                  {group.title === 'Çalışma Alanı' && (
                    <SojiToolsMenu
                      activeTab={activeTab}
                      onTabChange={onTabChange}
                      collapsed={collapsed}
                      enabledModules={enabledModules}
                    />
                  )}
                </nav>
              )}
            </div>
          );
        })}
      </div>

      <div className={styles.bottomGroup}>
        {onToggleWidgetMode && (
          <button
            type="button"
            className={styles.navItem}
            onClick={onToggleWidgetMode}
            aria-label="Mini Pencere Modu"
            title="Mini pencere görünümüne geç (Ctrl + M)"
          >
            <Minimize2 className={styles.navItemIcon} />
            {!collapsed && <span className={styles.navLabel}>Mini Mod</span>}
          </button>
        )}

        <button
          type="button"
          className={`${styles.navItem} ${activeTab === 'settings' ? styles.navItemActive : ''}`}
          onClick={() => onTabChange('settings')}
          aria-label="Ayarlar"
          title={collapsed ? 'Ayarlar' : undefined}
        >
          <Settings2 className={styles.navItemIcon} />
          {!collapsed && <span className={styles.navLabel}>Ayarlar</span>}
        </button>

        {onToggleCollapse && (
          <button
            type="button"
            className={styles.collapseBtn}
            onClick={onToggleCollapse}
            aria-label={collapsed ? 'Kenar çubuğunu genişlet' : 'Kenar çubuğunu daralt'}
            title={collapsed ? 'Kenar çubuğunu genişlet' : 'Kenar çubuğunu daralt'}
          >
            {collapsed ? <PanelLeftOpen size={15} /> : <PanelLeftClose size={15} />}
            {!collapsed && <span>Daralt</span>}
          </button>
        )}
      </div>
    </aside>
  );
};
