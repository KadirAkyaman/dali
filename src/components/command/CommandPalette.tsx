import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Briefcase,
  Building2,
  CalendarCheck2,
  CalendarDays,
  CalendarHeart,
  CalendarRange,
  CheckCircle2,
  CircleDollarSign,
  ClipboardCheck,
  Download,
  FileText,
  Flame,
  FolderKanban,
  Inbox,
  Minimize2,
  MoonStar,
  Plus,
  Rocket,
  RotateCw,
  Search,
  Settings2,
  Sparkles,
  Timer,
} from 'lucide-react';
import { ActiveTab } from '../layout/Sidebar';
import { useTasks } from '../../app/providers/TaskProvider';
import { Client } from '../../types/client';
import { DaliNote } from '../../types/note';
import { localWorkspacePackRepository } from '../../repositories/localWorkspacePackRepository';
import { launchWorkspacePack } from '../../services/workspacePackService';
import styles from './CommandPalette.module.css';

export interface CommandItem {
  id: string;
  group: 'Çalışma Paketleri' | 'Sayfalar' | 'Hızlı İşlemler' | 'Görevler' | 'Projeler' | 'Müşteriler' | 'Notlar';
  title: string;
  subtitle?: string;
  badge?: string;
  icon: React.ReactNode;
  run: () => void;
}

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  onNavigate: (tab: ActiveTab) => void;
  onOpenQuickCapture: () => void;
  onToggleWidgetMode: () => void;
  onOpenOnboarding?: () => void;
  onOpenDailyShutdown?: () => void;
  onOpenWeeklyReview?: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  isOpen,
  onClose,
  onNavigate,
  onOpenQuickCapture,
  onToggleWidgetMode,
  onOpenOnboarding,
  onOpenDailyShutdown,
  onOpenWeeklyReview,
}) => {
  const { allTasks, projects, settings, setSelectedDate, todayStr } = useTasks();
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setActiveIndex(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [isOpen]);

  const items = useMemo<CommandItem[]>(() => {
    if (!isOpen) return [];
    const enabled = settings.enabled_modules;

    const views: CommandItem[] = [
      {
        id: 'nav-today',
        group: 'Sayfalar',
        title: 'Günlük Akış (Bugün)',
        subtitle: 'Günün görevleri ve zaman çizelgesi',
        badge: 'Ctrl+1',
        icon: <CalendarCheck2 size={15} />,
        run: () => {
          setSelectedDate(todayStr);
          onNavigate('today');
        },
      },
      ...(enabled?.backlog !== false
        ? [
            {
              id: 'nav-backlog',
              group: 'Sayfalar' as const,
              title: 'Bekleme Havuzu (Backlog)',
              subtitle: 'Planlanmamış görevler ve fikirler',
              icon: <Inbox size={15} />,
              run: () => onNavigate('backlog'),
            },
          ]
        : []),
      ...(enabled?.weekly !== false
        ? [
            {
              id: 'nav-weekly',
              group: 'Sayfalar' as const,
              title: 'Haftalık Planlayıcı',
              subtitle: '7 günlük kapasite ve sürükle-bırak görünümü',
              icon: <CalendarRange size={15} />,
              run: () => onNavigate('weekly'),
            },
          ]
        : []),
      {
        id: 'nav-calendar',
        group: 'Sayfalar',
        title: 'Takvim',
        badge: 'Ctrl+2',
        icon: <CalendarDays size={15} />,
        run: () => onNavigate('calendar'),
      },
      ...(enabled?.projects !== false
        ? [
            {
              id: 'nav-projects',
              group: 'Sayfalar' as const,
              title: 'Projeler',
              icon: <FolderKanban size={15} />,
              run: () => onNavigate('projects'),
            },
          ]
        : []),
      ...(enabled?.notes !== false
        ? [
            {
              id: 'nav-notes',
              group: 'Sayfalar' as const,
              title: 'Notlar',
              icon: <FileText size={15} />,
              run: () => onNavigate('notes'),
            },
          ]
        : []),
      ...(enabled?.focus !== false
        ? [
            {
              id: 'nav-focus',
              group: 'Sayfalar' as const,
              title: 'Odaklan (Pomodoro)',
              icon: <Timer size={15} />,
              run: () => onNavigate('focus'),
            },
          ]
        : []),
      ...(enabled?.clients !== false
        ? [
            {
              id: 'nav-clients',
              group: 'Sayfalar' as const,
              title: 'Finans',
              icon: <CircleDollarSign size={15} />,
              run: () => onNavigate('clients'),
            },
          ]
        : []),
      ...(enabled?.institutions !== false
        ? [{ id: 'nav-institutions', group: 'Sayfalar' as const, title: 'Kurumlar', icon: <Building2 size={15} />, run: () => onNavigate('institutions') }]
        : []),
      ...(enabled?.institution_content !== false
        ? [{ id: 'nav-institution-content', group: 'Sayfalar' as const, title: 'Kurum İçerikleri', icon: <Briefcase size={15} />, run: () => onNavigate('institution_content') }]
        : []),
      ...(enabled?.habits !== false
        ? [
            {
              id: 'nav-habits',
              group: 'Sayfalar' as const,
              title: 'Alışkanlıklar',
              icon: <Flame size={15} />,
              run: () => onNavigate('habits'),
            },
          ]
        : []),
      ...(enabled?.routines !== false
        ? [
            {
              id: 'nav-routines',
              group: 'Sayfalar' as const,
              title: 'Tekrarlananlar',
              icon: <RotateCw size={15} />,
              run: () => onNavigate('routines'),
            },
          ]
        : []),
      ...(enabled?.special_days !== false
        ? [
            {
              id: 'nav-special-days',
              group: 'Sayfalar' as const,
              title: 'Özel Günler',
              icon: <CalendarHeart size={15} />,
              run: () => onNavigate('special_days'),
            },
          ]
        : []),
      ...(enabled?.media !== false
        ? [
            {
              id: 'nav-media',
              group: 'Sayfalar' as const,
              title: 'Medya İndirici',
              icon: <Download size={15} />,
              run: () => onNavigate('media'),
            },
          ]
        : []),
      ...(enabled?.analytics !== false
        ? [
            {
              id: 'nav-analytics',
              group: 'Sayfalar' as const,
              title: 'İstatistikler',
              icon: <BarChart3 size={15} />,
              run: () => onNavigate('analytics'),
            },
          ]
        : []),
      {
        id: 'nav-completed',
        group: 'Sayfalar',
        title: 'Tamamlananlar',
        badge: 'Ctrl+3',
        icon: <CheckCircle2 size={15} />,
        run: () => onNavigate('completed'),
      },
      {
        id: 'nav-settings',
        group: 'Sayfalar',
        title: 'Ayarlar',
        badge: 'Ctrl+,',
        icon: <Settings2 size={15} />,
        run: () => onNavigate('settings'),
      },
    ];

    const quickActions: CommandItem[] = [
      {
        id: 'act-capture',
        group: 'Hızlı İşlemler',
        title: 'Hızlı Görev veya Not Ekle',
        subtitle: 'Spotlight penceresini aç',
        badge: settings.global_capture_shortcut || 'Ctrl+Space',
        icon: <Plus size={15} />,
        run: onOpenQuickCapture,
      },
      {
        id: 'act-widget',
        group: 'Hızlı İşlemler',
        title: 'Mini Widget Modunu Aç',
        badge: 'Ctrl+M',
        icon: <Minimize2 size={15} />,
        run: onToggleWidgetMode,
      },
      ...(onOpenDailyShutdown
        ? [
            {
              id: 'act-daily-shutdown',
              group: 'Hızlı İşlemler' as const,
              title: 'Gün Sonu Kapanışını Başlat',
              subtitle: 'Kalan görevleri taşı ve yarına hazırlan',
              icon: <MoonStar size={15} />,
              run: onOpenDailyShutdown,
            },
          ]
        : []),
      ...(onOpenWeeklyReview
        ? [
            {
              id: 'act-weekly-review',
              group: 'Hızlı İşlemler' as const,
              title: 'Haftalık İnceleme Raporu',
              subtitle: 'Haftalık başarı, odak ve erteleme radarı',
              icon: <ClipboardCheck size={15} />,
              run: onOpenWeeklyReview,
            },
          ]
        : []),
      ...(onOpenOnboarding
        ? [
            {
              id: 'act-onboarding',
              group: 'Hızlı İşlemler' as const,
              title: 'Kurulum Sihirbazını Başlat',
              icon: <Sparkles size={15} />,
              run: onOpenOnboarding,
            },
          ]
        : []),
    ];

    const taskItems: CommandItem[] = allTasks
      .slice(0, 80)
      .map((t) => ({
        id: `task-${t.id}`,
        group: 'Görevler',
        title: t.title,
        subtitle: t.scheduled_date ? `Tarih: ${t.scheduled_date}` : 'Bekleme Havuzu',
        badge: t.status === 'completed' ? 'Bitti' : 'Açık',
        icon: <CheckCircle2 size={15} />,
        run: () => {
          if (t.scheduled_date) {
            setSelectedDate(t.scheduled_date);
            onNavigate('today');
          } else {
            onNavigate('backlog');
          }
        },
      }));

    const projectItems: CommandItem[] = projects.map((p) => ({
      id: `proj-${p.id}`,
      group: 'Projeler',
      title: p.name,
      subtitle: p.area,
      icon: <FolderKanban size={15} style={{ color: p.color }} />,
      run: () => {
        window.dispatchEvent(new CustomEvent('dali:open-project', { detail: { projectId: p.id } }));
        onNavigate('projects');
      },
    }));

    const packItems: CommandItem[] = localWorkspacePackRepository.getPacks().map((pack) => ({
      id: `wpack-${pack.id}`,
      group: 'Çalışma Paketleri',
      title: `İşe Başla · ${pack.name}`,
      subtitle: `${pack.items.length} öğe${pack.default_profile_label ? ` · ${pack.default_profile_label}` : ''}`,
      badge: 'Başlat',
      icon: <Rocket size={15} />,
      run: () => {
        void launchWorkspacePack(pack);
      },
    }));

    let clientItems: CommandItem[] = [];
    try {
      const rawClients = localStorage.getItem('dali_clients');
      const parsed: Client[] = rawClients ? JSON.parse(rawClients) : [];
      if (Array.isArray(parsed)) {
        clientItems = parsed.map((c) => ({
          id: `client-${c.id}`,
          group: 'Müşteriler',
          title: c.name,
          subtitle: `${c.monthly_retainer} ${c.currency}`,
          icon: <Briefcase size={15} />,
          run: () => onNavigate('clients'),
        }));
      }
    } catch {}

    let noteItems: CommandItem[] = [];
    try {
      const rawNotes = localStorage.getItem('dali_notes_collection');
      const parsed: DaliNote[] = rawNotes ? JSON.parse(rawNotes) : [];
      if (Array.isArray(parsed)) {
        noteItems = parsed.slice(0, 20).map((n) => ({
          id: `note-${n.id}`,
          group: 'Notlar',
          title: n.title || 'Başlıksız Not',
          subtitle: n.dateStr,
          icon: <FileText size={15} />,
          run: () => {
            window.dispatchEvent(new CustomEvent('dali:open-note', { detail: { noteId: n.id } }));
            onNavigate('notes');
          },
        }));
      }
    } catch {}

    const all = [...packItems, ...views, ...quickActions, ...taskItems, ...projectItems, ...clientItems, ...noteItems];
    const q = query.trim().toLowerCase();
    if (!q) {
      return [...packItems.slice(0, 4), ...views.slice(0, 7), ...quickActions, ...taskItems.slice(0, 5)];
    }
    return all
      .filter(
        (item) =>
          item.title.toLowerCase().includes(q) ||
          (item.subtitle && item.subtitle.toLowerCase().includes(q)) ||
          item.group.toLowerCase().includes(q)
      )
      .slice(0, 20);
  }, [isOpen, query, allTasks, projects, settings, setSelectedDate, todayStr, onNavigate, onOpenQuickCapture, onToggleWidgetMode, onOpenOnboarding]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  if (!isOpen) return null;

  const executeItem = (item?: CommandItem) => {
    if (!item) return;
    onClose();
    item.run();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (items.length ? (prev + 1) % items.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (items.length ? (prev - 1 + items.length) % items.length : 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      executeItem(items[activeIndex]);
    }
  };

  let lastGroup = '';

  return (
    <div
      className={styles.backdrop}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Komut Paleti"
    >
      <div className={styles.palette} onClick={(e) => e.stopPropagation()} onKeyDown={handleKeyDown}>
        <div className={styles.searchRow}>
          <Search size={17} className={styles.searchIcon} />
          <input
            ref={inputRef}
            type="text"
            className={styles.searchInput}
            placeholder="Sayfa, görev, proje, müşteri veya komut ara..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <span className={styles.escBadge}>ESC</span>
        </div>

        <div className={styles.resultsList}>
          {items.length === 0 ? (
            <div className={styles.empty}>“{query}” ile eşleşen bir kayıt bulunamadı.</div>
          ) : (
            items.map((item, idx) => {
              const showHeader = item.group !== lastGroup;
              lastGroup = item.group;
              return (
                <React.Fragment key={item.id}>
                  {showHeader && <div className={styles.groupHeader}>{item.group}</div>}
                  <button
                    type="button"
                    className={`${styles.itemBtn} ${idx === activeIndex ? styles.itemBtnActive : ''}`}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => executeItem(item)}
                  >
                    <div className={styles.itemLeft}>
                      <span className={styles.itemIcon}>{item.icon}</span>
                      <div className={styles.itemTextCol}>
                        <span className={styles.itemTitle}>{item.title}</span>
                        {item.subtitle && <span className={styles.itemSub}>{item.subtitle}</span>}
                      </div>
                    </div>
                    {item.badge && <span className={styles.itemBadge}>{item.badge}</span>}
                  </button>
                </React.Fragment>
              );
            })
          )}
        </div>

        <div className={styles.footer}>
          <div className={styles.footerHints}>
            <span><kbd className={styles.kbd}>↑</kbd> <kbd className={styles.kbd}>↓</kbd> Gezin</span>
            <span><kbd className={styles.kbd}>Enter</kbd> Aç</span>
          </div>
          <span>Dali Komut Paleti</span>
        </div>
      </div>
    </div>
  );
};
