import React, { useEffect, useMemo, useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { tr } from 'date-fns/locale';
import { useTasks } from '../../app/providers/TaskProvider';
import { localSpecialDayRepository } from '../../repositories/localSpecialDayRepository';
import { getAlertSpecialDays } from '../../domain/specialDays/specialDayService';
import { SPECIAL_DAY_CATEGORIES, SpecialDay } from '../../types/specialDay';
import styles from './SpecialDayGlobalBanner.module.css';

interface SpecialDayGlobalBannerProps {
  onOpenSpecialDays: () => void;
}

function getDateTileParts(isoDate: string): { day: string; month: string } {
  try {
    const dt = parseISO(isoDate);
    return {
      day: format(dt, 'd', { locale: tr }),
      month: format(dt, 'MMM', { locale: tr }).replace('.', '').toUpperCase(),
    };
  } catch {
    return { day: '—', month: 'GÜN' };
  }
}

export const SpecialDayGlobalBanner: React.FC<SpecialDayGlobalBannerProps> = ({
  onOpenSpecialDays,
}) => {
  const { todayStr, settings } = useTasks();
  const [days, setDays] = useState<SpecialDay[]>(() =>
    localSpecialDayRepository.getSpecialDays()
  );

  useEffect(() => {
    const refresh = () => setDays(localSpecialDayRepository.getSpecialDays());
    refresh();
    window.addEventListener('dali:storage-synced', refresh);
    window.addEventListener('dali:special-days-changed', refresh);
    return () => {
      window.removeEventListener('dali:storage-synced', refresh);
      window.removeEventListener('dali:special-days-changed', refresh);
    };
  }, []);

  const alerts = useMemo(() => getAlertSpecialDays(days, todayStr), [days, todayStr]);

  if (settings.enabled_modules?.special_days === false || alerts.length === 0) {
    return null;
  }

  return (
    <div className={styles.stack} role="region" aria-label="Özel gün bildirimleri">
      {alerts.map((entry) => {
        const { item, daysUntil, isToday, nextOccurrence, displayDateLabel, yearsCount } = entry;
        const catMeta = SPECIAL_DAY_CATEGORIES[item.category] || SPECIAL_DAY_CATEGORIES.other;
        const accentColor = item.color || catMeta.color;
        const tile = getDateTileParts(nextOccurrence);

        if (isToday) {
          return (
            <button
              key={item.id}
              type="button"
              onClick={onOpenSpecialDays}
              className={styles.todayBanner}
              style={{ ['--sd-color' as string]: accentColor }}
            >
              <div className={styles.todayLeft}>
                <div className={styles.dateTile} aria-hidden="true">
                  <span className={styles.dateTileMonth}>{tile.month}</span>
                  <span className={styles.dateTileDay}>{tile.day}</span>
                </div>
                <div className={styles.todayCopy}>
                  <div className={styles.todayTitleRow}>
                    <span className={styles.todayTitle}>
                      {item.title}
                      {yearsCount ? ` · ${yearsCount}. Yıl` : ''}
                    </span>
                    <span className={styles.catChip}>{catMeta.label}</span>
                  </div>
                  <span className={styles.todaySub}>
                    {item.notes ? item.notes : `${displayDateLabel} · Bugün kutlanıyor`}
                  </span>
                </div>
              </div>
              <span className={styles.todayActionPill}>
                <span>Bugün</span>
                <ArrowUpRight size={13} />
              </span>
            </button>
          );
        }

        return (
          <button
            key={item.id}
            type="button"
            onClick={onOpenSpecialDays}
            className={styles.upcomingBanner}
            style={{ ['--sd-color' as string]: accentColor }}
          >
            <div className={styles.upcomingLeft}>
              <span className={styles.miniDateChip}>
                {tile.day} {tile.month}
              </span>
              <span className={styles.upcomingTitle}>{item.title}</span>
              <span className={styles.upcomingMeta}>
                {catMeta.label}
                {yearsCount ? ` · ${yearsCount}. yıl` : ''}
              </span>
            </div>
            <div className={styles.upcomingRight}>
              <span className={styles.countdownPill}>
                {daysUntil === 1 ? 'Yarın' : `${daysUntil} gün`}
              </span>
            </div>
          </button>
        );
      })}
    </div>
  );
};
