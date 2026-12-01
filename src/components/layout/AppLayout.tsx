import React, { useState } from 'react';
import { Sparkles, X } from 'lucide-react';
import { Sidebar, ActiveTab } from './Sidebar';
import { Titlebar } from './Titlebar';
import { SpecialDayGlobalBanner } from '../specialDays/SpecialDayGlobalBanner';
import { useTasks } from '../../app/providers/TaskProvider';
import daliIcon from '../../assets/brand/dali-icon.png';
import styles from './AppLayout.module.css';

interface AppLayoutProps {
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  onToggleWidgetMode?: () => void;
  onOpenCommandPalette?: () => void;
  onOpenQuickCapture?: () => void;
  onAskDali?: () => void;
  focusBadge?: React.ReactNode;
  immersive?: boolean;
  wide?: boolean;
  children: React.ReactNode;
}

export const AppLayout: React.FC<AppLayoutProps> = ({
  activeTab,
  onTabChange,
  onToggleWidgetMode,
  onOpenCommandPalette,
  onOpenQuickCapture,
  onAskDali,
  focusBadge,
  immersive = false,
  wide = false,
  children,
}) => {
  const { feedback, clearFeedback, setSelectedDate, todayStr, settings, updateSettings } = useTasks();
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      if (settings.sidebar_collapsed !== undefined) return settings.sidebar_collapsed;
      return localStorage.getItem('dali_sidebar_collapsed') === 'true';
    } catch {
      return false;
    }
  });

  React.useEffect(() => {
    if (settings.sidebar_collapsed !== undefined) {
      setSidebarCollapsed(settings.sidebar_collapsed);
    }
  }, [settings.sidebar_collapsed]);

  const handleToggleCollapse = () => {
    const next = !sidebarCollapsed;
    setSidebarCollapsed(next);
    void updateSettings({ sidebar_collapsed: next });
    try {
      localStorage.setItem('dali_sidebar_collapsed', String(next));
    } catch {
      // ignore storage errors
    }
  };

  const handleTabChange = (tab: ActiveTab) => {
    if (tab === 'today') {
      setSelectedDate(todayStr);
    }
    onTabChange(tab);
  };

  return (
    <div className={`${styles.layout} ${immersive ? styles.immersive : ''} ${wide ? styles.wide : ''} ${activeTab === 'assistant' ? styles.assistantPage : ''}`}>
      <Titlebar
        immersive={immersive}
        onOpenCommandPalette={onOpenCommandPalette}
        onOpenQuickCapture={onOpenQuickCapture}
        focusBadge={focusBadge}
      />
      <div className={styles.bodyWrapper}>
        {!immersive && (
          <Sidebar
            activeTab={activeTab}
            onTabChange={handleTabChange}
            onToggleWidgetMode={onToggleWidgetMode}
            collapsed={sidebarCollapsed}
            onToggleCollapse={handleToggleCollapse}
          />
        )}
        <main className={styles.contentWrapper}>
          <div className={styles.content}>
            {activeTab !== 'assistant' && <SpecialDayGlobalBanner onOpenSpecialDays={() => handleTabChange('special_days')} />}
            {onAskDali && ['today', 'calendar', 'projects', 'clients', 'notes', 'clipboard', 'captures'].includes(activeTab) && (
              <div className={styles.assistantActionRow}>
                <button type="button" className={styles.assistantAction} onClick={onAskDali}>
                  <Sparkles size={14} /> Dali’ye bu bölüm hakkında sor
                </button>
              </div>
            )}
            <div key={activeTab} className={styles.viewStage}>
              {children}
            </div>
            <div className={styles.bottomSpacer} />
          </div>
          {!immersive && activeTab !== 'assistant' && (
            <button
              type="button"
              className={styles.daliAssistantButton}
              onClick={() => handleTabChange('assistant')}
              aria-label="Dali Yardımcısını aç"
              title="Dali Yardımcısı"
            >
              <img src={daliIcon} alt="" />
              <span>Dali'ye sor</span>
            </button>
          )}
          {feedback && (
            <div className={styles.toast} role="status">
              <span className={styles.toastMessage}>{feedback.message}</span>
              {feedback.onUndo && (
                <button
                  type="button"
                  className={styles.toastUndoButton}
                  onClick={async (e) => {
                    e.stopPropagation();
                    if (feedback.onUndo) {
                      await feedback.onUndo();
                    }
                  }}
                >
                  {feedback.actionLabel || 'Geri Al'}
                </button>
              )}
              <button
                type="button"
                className={styles.toastClose}
                onClick={clearFeedback}
                aria-label="Bildirimi kapat"
              >
                <X size={13} />
              </button>
            </div>
          )}
        </main>
      </div>
    </div>
  );
};
