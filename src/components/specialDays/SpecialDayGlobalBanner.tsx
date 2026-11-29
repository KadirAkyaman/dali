import React, { useEffect, useMemo, useState } from 'react';
import { Cake, CalendarHeart, Flag, Sparkles, Star } from 'lucide-react';
import { useTasks } from '../../app/providers/TaskProvider';
import { localSpecialDayRepository } from '../../repositories/localSpecialDayRepository';
import { getAlertSpecialDays } from '../../domain/specialDays/specialDayService';
import { SPECIAL_DAY_CATEGORIES, SpecialDay, SpecialDayCategory } from '../../types/specialDay';
import styles from './SpecialDayGlobalBanner.module.css';

interface SpecialDayGlobalBannerProps {
  onOpenSpecialDays: () => void;
}

function getCategoryIcon(category: SpecialDayCategory, size: number) {
  switch (category) {
    case 'birthday':
      return <Cake size={size} />;
    case 'anniversary':
      return <CalendarHeart size={size} />;
    case 'holiday':
      return <Flag size={size} />;
    case 'memorial':
      return <Star size={size} />;
    default:
      return <Sparkles size={size} />;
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
        const { item, daysUntil, isToday, displayDateLabel, yearsCount } = entry;
        const catMeta = SPECIAL_DAY_CATEGORIES[item.category] || SPECIAL_DAY_CATEGORIES.other;
        const accentColor = item.color || catMeta.color;

        if (isToday) {
          return (
            <button
              key={item.id}
              type="button"
              onClick={onOpenSpecialDays}
              className={styles.todayBanner}
              style={{ ['--sd-color' as string]: accentColor }}
            >
              <span className={styles.todayParticles} aria-hidden="true">
                <i />
                <i />
                <i />
                <i />
              </span>
              <div className={styles.todayLeft}>
                <span className={styles.todayIconBadge}>
                  {getCategoryIcon(item.category, 18)}
                </span>
                <div className={styles.todayCopy}>
                  <span className={styles.todayEyebrow}>
                    Bugün · {catMeta.label}
                  </span>
                  <span className={styles.todayTitle}>
                    {item.title}
                    {yearsCount ? ` · ${yearsCount}. Yıl` : ''}
                  </span>
                  <span className={styles.todaySub}>
                    {displayDateLabel}
                    {item.notes ? ` — ${item.notes}` : ' — Detayları görüntüle'}
                  </span>
                </div>
              </div>
              <span className={styles.todayBadge}>Bugün</span>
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
              <span className={styles.colorDot} />
              <span className={styles.upcomingIcon}>
                {getCategoryIcon(item.category, 15)}
              </span>
              <span className={styles.upcomingTitle}>{item.title}</span>
              <span className={styles.upcomingMeta}>
                · {displayDateLabel} ({catMeta.label})
                {yearsCount ? ` · ${yearsCount}. yıl` : ''}
              </span>
            </div>
            <div className={styles.upcomingRight}>
              <span className={styles.countdownPill}>
                {daysUntil === 1 ? 'Yarın' : `${daysUntil} gün kaldı`}
              </span>
            </div>
          </button>
        );
      })}
    </div>
  );
};
