import React, { useMemo, useState } from 'react';
import { format, parseISO } from 'date-fns';
import { tr } from 'date-fns/locale';
import { HeatmapDayCell } from '../../domain/insights/insightService';
import styles from './ContributionHeatmap.module.css';

interface ContributionHeatmapProps {
  days: HeatmapDayCell[];
}

export const ContributionHeatmap: React.FC<ContributionHeatmapProps> = ({ days }) => {
  const [hovered, setHovered] = useState<HeatmapDayCell | null>(
    days[days.length - 1] || null
  );

  const { columns, monthHeaders } = useMemo(() => {
    if (days.length === 0) return { columns: [], monthHeaders: [] };

    const firstDate = parseISO(days[0].dateStr);
    // Monday = 0, Sunday = 6
    const leadingBlanks = (firstDate.getDay() + 6) % 7;
    const padded: (HeatmapDayCell | null)[] = [
      ...Array.from({ length: leadingBlanks }, () => null),
      ...days,
    ];

    const cols: (HeatmapDayCell | null)[][] = [];
    for (let i = 0; i < padded.length; i += 7) {
      cols.push(padded.slice(i, i + 7));
    }

    const headers: { colIndex: number; label: string }[] = [];
    let lastMonth = '';
    cols.forEach((col, cIdx) => {
      const firstCell = col.find((c) => c !== null);
      if (!firstCell) return;
      const monthKey = firstCell.dateStr.slice(0, 7);
      if (monthKey !== lastMonth) {
        lastMonth = monthKey;
        headers.push({
          colIndex: cIdx,
          label: format(parseISO(firstCell.dateStr), 'MMM', { locale: tr }),
        });
      }
    });

    return { columns: cols, monthHeaders: headers };
  }, [days]);

  const cellSize = 11;
  const gap = 3;
  const step = cellSize + gap;
  const padLeft = 28;
  const padTop = 18;
  const width = padLeft + Math.max(1, columns.length) * step + 6;
  const height = padTop + 7 * step + 4;

  const dayRows = [
    { row: 0, label: 'Pzt' },
    { row: 2, label: 'Çar' },
    { row: 4, label: 'Cum' },
  ];

  return (
    <div className={styles.heatmapWrap}>
      <div className={styles.scrollArea}>
        <svg
          className={styles.svg}
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label="365 günlük üretkenlik katkı haritası"
        >
          {monthHeaders.map((mh) => (
            <text
              key={`${mh.colIndex}-${mh.label}`}
              x={padLeft + mh.colIndex * step}
              y={11}
              className={styles.monthLabel}
            >
              {mh.label}
            </text>
          ))}

          {dayRows.map((dr) => (
            <text
              key={dr.row}
              x={0}
              y={padTop + dr.row * step + 9}
              className={styles.dayLabel}
            >
              {dr.label}
            </text>
          ))}

          {columns.map((col, cIdx) =>
            col.map((cell, rIdx) => {
              if (!cell) return null;
              return (
                <rect
                  key={cell.dateStr}
                  x={padLeft + cIdx * step}
                  y={padTop + rIdx * step}
                  width={cellSize}
                  height={cellSize}
                  className={`${styles.cell} ${styles[`level${cell.level}`]}`}
                  onMouseEnter={() => setHovered(cell)}
                />
              );
            })
          )}
        </svg>
      </div>

      <div className={styles.footerBar}>
        <div className={styles.hoverDetail}>
          {hovered ? (
            <>
              <strong>{hovered.dateStr}</strong> · {hovered.completedTasks} görev ·{' '}
              {hovered.focusMinutes} dk odak · {hovered.habitCheckins} alışkanlık
            </>
          ) : (
            'Gün detayı için karelerin üzerine gelin.'
          )}
        </div>

        <div className={styles.legend}>
          <span>Az</span>
          <span className={`${styles.legendBox} ${styles.legend0}`} />
          <span className={`${styles.legendBox} ${styles.legend1}`} />
          <span className={`${styles.legendBox} ${styles.legend2}`} />
          <span className={`${styles.legendBox} ${styles.legend3}`} />
          <span className={`${styles.legendBox} ${styles.legend4}`} />
          <span>Çok</span>
        </div>
      </div>
    </div>
  );
};
