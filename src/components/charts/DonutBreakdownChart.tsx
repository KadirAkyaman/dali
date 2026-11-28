import React from 'react';
import { CategorySlice } from '../../domain/finance/financeService';
import styles from './DonutBreakdownChart.module.css';

interface DonutBreakdownChartProps {
  slices: CategorySlice[];
  currencySymbol: string;
}

const SLICE_COLORS = [
  'var(--accent)',
  '#10b981',
  '#f59e0b',
  '#6366f1',
  '#ec4899',
];

export const DonutBreakdownChart: React.FC<DonutBreakdownChartProps> = ({
  slices,
  currencySymbol,
}) => {
  const total = slices.reduce((sum, s) => sum + s.amountInBase, 0);

  if (slices.length === 0 || total <= 0) {
    return <div className={styles.empty}>Henüz kategoriye ayrılmış gider kaydı bulunmuyor.</div>;
  }

  const size = 160;
  const strokeWidth = 22;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  let cumulativeFraction = 0;

  return (
    <div className={styles.donutWrap}>
      <div className={styles.svgWrap}>
        <svg className={styles.svg} viewBox={`0 0 ${size} ${size}`} role="img" aria-label="Gider kategori dağılımı">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="var(--surface-subtle)"
            strokeWidth={strokeWidth}
          />
          {slices.map((slice, idx) => {
            const fraction = slice.amountInBase / total;
            const dashLength = Math.max(0, fraction * circumference - 2);
            const dashOffset = -cumulativeFraction * circumference;
            cumulativeFraction += fraction;
            const color = SLICE_COLORS[idx % SLICE_COLORS.length];

            return (
              <circle
                key={slice.category}
                cx={size / 2}
                cy={size / 2}
                r={radius}
                fill="none"
                stroke={color}
                strokeWidth={strokeWidth}
                strokeDasharray={`${dashLength} ${circumference}`}
                strokeDashoffset={dashOffset}
              />
            );
          })}
        </svg>
        <div className={styles.centerLabel}>
          <span className={styles.centerTitle}>Toplam Gider</span>
          <span className={styles.centerValue}>
            {Math.round(total).toLocaleString('tr-TR')} {currencySymbol}
          </span>
        </div>
      </div>

      <div className={styles.legendList}>
        {slices.map((slice, idx) => (
          <div key={slice.category} className={styles.legendRow}>
            <span
              className={styles.swatch}
              style={{ backgroundColor: SLICE_COLORS[idx % SLICE_COLORS.length] }}
            />
            <span className={styles.labelText}>{slice.label}</span>
            <span className={styles.shareText}>%{slice.sharePercent}</span>
            <span className={styles.amountText}>
              {Math.round(slice.amountInBase).toLocaleString('tr-TR')} {currencySymbol}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};
