import React, { useEffect, useState } from 'react';
import { ChevronDown, Download, FilePlus2, ImageDown, Wrench } from 'lucide-react';
import { OptionalModuleKey } from '../../types/settings';
import type { ActiveTab } from './Sidebar';
import styles from './Sidebar.module.css';

interface SojiToolItem {
  id: ActiveTab;
  label: string;
  icon: React.FC<{ className?: string }>;
  moduleKey: OptionalModuleKey;
}

const SOJI_TOOLS: SojiToolItem[] = [
  { id: 'pdf_tools', label: 'PDF Stüdyo', icon: FilePlus2, moduleKey: 'pdf_tools' },
  { id: 'media', label: 'Medya İndirici', icon: Download, moduleKey: 'media' },
  { id: 'image_tools', label: 'Görsel Dönüştürücü', icon: ImageDown, moduleKey: 'image_tools' },
];

interface SojiToolsMenuProps {
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  collapsed?: boolean;
  enabledModules?: Record<string, boolean>;
}

export const SojiToolsMenu: React.FC<SojiToolsMenuProps> = ({
  activeTab,
  onTabChange,
  collapsed = false,
  enabledModules,
}) => {
  const visibleTools = SOJI_TOOLS.filter(
    (item) => !item.moduleKey || enabledModules?.[item.moduleKey] !== false
  );

  const isToolActive = visibleTools.some((t) => t.id === activeTab);
  const [isOpen, setIsOpen] = useState<boolean>(isToolActive);

  useEffect(() => {
    if (isToolActive) setIsOpen(true);
  }, [isToolActive]);

  if (visibleTools.length === 0) return null;

  return (
    <div className={styles.sojiGroup}>
      <button
        type="button"
        className={`${styles.navItem} ${styles.sojiTrigger} ${
          isToolActive && (!isOpen || collapsed) ? styles.navItemActive : ''
        }`}
        onClick={() => {
          if (collapsed) {
            onTabChange(visibleTools[0].id);
          } else {
            setIsOpen((prev) => !prev);
          }
        }}
        aria-expanded={!collapsed ? isOpen : undefined}
        aria-label="Araçlar"
        title={collapsed ? 'Araçlar' : undefined}
      >
        <Wrench className={styles.navItemIcon} />
        {!collapsed && (
          <>
            <span className={styles.navLabel}>Araçlar</span>
            <ChevronDown
              size={13}
              className={`${styles.sojiChevron} ${isOpen ? styles.sojiChevronOpen : ''}`}
            />
          </>
        )}
      </button>

      {!collapsed && isOpen && (
        <div className={styles.sojiSubmenu} role="group" aria-label="Araçlar listesi">
          {visibleTools.map((tool) => {
            const Icon = tool.icon;
            const isActive = activeTab === tool.id;
            return (
              <button
                key={tool.id}
                type="button"
                className={`${styles.navItem} ${styles.sojiSubItem} ${
                  isActive ? styles.navItemActive : ''
                }`}
                onClick={() => onTabChange(tool.id)}
                aria-label={tool.label}
              >
                <Icon className={styles.navItemIcon} />
                <span className={styles.navLabel}>{tool.label}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
