import React, { useState } from 'react';
import * as Popover from '@radix-ui/react-popover';
import { RotateCw, Check, ChevronDown } from 'lucide-react';
import { RecurrenceFrequency } from '../../types/recurrence';
import styles from './ModernRepeatSelect.module.css';

export interface DetailedRecurrenceConfig {
  frequency: RecurrenceFrequency | '';
  interval?: number;
  weekdays?: number[]; // 1=Pzt..7=Paz
  month_day?: number | null;
  end_date?: string | null;
}

interface ModernRepeatSelectProps {
  value: RecurrenceFrequency | '';
  onChange: (value: RecurrenceFrequency | '') => void;
  detailedValue?: DetailedRecurrenceConfig;
  onChangeDetailed?: (cfg: DetailedRecurrenceConfig) => void;
}

const OPTIONS: { label: string; value: RecurrenceFrequency | '' }[] = [
  { label: 'Tekrarlama yok', value: '' },
  { label: 'Her gün', value: 'daily' },
  { label: 'Hafta içi (Pzt-Cum)', value: 'weekdays' },
  { label: 'Her hafta', value: 'weekly' },
  { label: 'Her ay', value: 'monthly' },
];

const WEEKDAYS = [
  { num: 1, label: 'Pt' },
  { num: 2, label: 'Sa' },
  { num: 3, label: 'Ça' },
  { num: 4, label: 'Pe' },
  { num: 5, label: 'Cu' },
  { num: 6, label: 'Ct' },
  { num: 7, label: 'Pz' },
];

export const ModernRepeatSelect: React.FC<ModernRepeatSelectProps> = ({
  value,
  onChange,
  detailedValue,
  onChangeDetailed,
}) => {
  const [open, setOpen] = useState(false);

  const interval = detailedValue?.interval ?? 1;
  const weekdays = detailedValue?.weekdays ?? [];
  const monthDay = detailedValue?.month_day ?? null;
  const endDate = detailedValue?.end_date ?? null;

  const updateDetailed = (patch: Partial<DetailedRecurrenceConfig>) => {
    const nextFreq = patch.frequency !== undefined ? patch.frequency : value;
    if (patch.frequency !== undefined) {
      onChange(patch.frequency);
    }
    if (onChangeDetailed) {
      onChangeDetailed({
        frequency: nextFreq,
        interval: patch.interval ?? interval,
        weekdays: patch.weekdays ?? weekdays,
        month_day: patch.month_day !== undefined ? patch.month_day : monthDay,
        end_date: patch.end_date !== undefined ? patch.end_date : endDate,
      });
    }
  };

  const toggleWeekday = (num: number) => {
    const exists = weekdays.includes(num);
    const nextDays = exists
      ? weekdays.filter((d) => d !== num)
      : [...weekdays, num].sort((a, b) => a - b);
    updateDetailed({ frequency: 'weekly', weekdays: nextDays });
  };

  const summaryLabel = (() => {
    const base = OPTIONS.find((o) => o.value === value) || OPTIONS[0];
    if (!value) return base.label;
    if (interval > 1) {
      const unit = value === 'daily' ? 'gün' : value === 'monthly' ? 'ay' : 'hafta';
      return `Her ${interval} ${unit}`;
    }
    if (value === 'weekly' && weekdays.length > 0) {
      return `Haftalık (${weekdays.map((d) => WEEKDAYS.find((w) => w.num === d)?.label).join(',')})`;
    }
    return base.label;
  })();

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <button
          type="button"
          className={`${styles.trigger} ${value ? styles.triggerActive : ''}`}
          aria-label="Tekrar sıklığı seç"
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setOpen(true);
            }
          }}
        >
          <RotateCw size={12} strokeWidth={2} />
          <span>{summaryLabel}</span>
          <ChevronDown size={11} strokeWidth={2} style={{ opacity: 0.6 }} />
        </button>
      </Popover.Trigger>

      <Popover.Portal>
        <Popover.Content
          className={styles.menuContent}
          side="top"
          align="start"
          sideOffset={8}
        >
          {OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              className={`${styles.menuItem} ${value === opt.value ? styles.menuItemActive : ''}`}
              onClick={() => {
                updateDetailed({ frequency: opt.value });
                if (!opt.value || !onChangeDetailed) {
                  setOpen(false);
                }
              }}
            >
              <span>{opt.label}</span>
              {value === opt.value && <Check size={13} className={styles.checkIcon} />}
            </button>
          ))}

          {onChangeDetailed && value !== '' && (
            <>
              <div className={styles.divider} />
              <div className={styles.advancedSection}>
                <span className={styles.advancedTitle}>Özel Aralık & Koşul</span>

                {value !== 'weekdays' && (
                  <label className={styles.inlineField}>
                    <span>Sıklık aralığı</span>
                    <input
                      type="number"
                      min={1}
                      max={30}
                      value={interval}
                      onChange={(e) =>
                        updateDetailed({ interval: Math.max(1, parseInt(e.target.value, 10) || 1) })
                      }
                      className={styles.numberInput}
                    />
                  </label>
                )}

                {value === 'weekly' && (
                  <div className={styles.weekdayRow}>
                    {WEEKDAYS.map((wd) => {
                      const active = weekdays.includes(wd.num);
                      return (
                        <button
                          key={wd.num}
                          type="button"
                          className={`${styles.weekdayBtn} ${active ? styles.weekdayBtnActive : ''}`}
                          onClick={() => toggleWeekday(wd.num)}
                          aria-pressed={active}
                        >
                          {wd.label}
                        </button>
                      );
                    })}
                  </div>
                )}

                {value === 'monthly' && (
                  <label className={styles.inlineField}>
                    <span>Ayın günü (1–31)</span>
                    <input
                      type="number"
                      min={1}
                      max={31}
                      placeholder="Auto"
                      value={monthDay ?? ''}
                      onChange={(e) =>
                        updateDetailed({
                          month_day: e.target.value ? Math.min(31, Math.max(1, parseInt(e.target.value, 10))) : null,
                        })
                      }
                      className={styles.numberInput}
                    />
                  </label>
                )}

                <label className={styles.inlineField}>
                  <span>Bitiş</span>
                  <input
                    type="date"
                    value={endDate || ''}
                    onChange={(e) => updateDetailed({ end_date: e.target.value || null })}
                    className={styles.dateInput}
                  />
                </label>
              </div>
            </>
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
};
