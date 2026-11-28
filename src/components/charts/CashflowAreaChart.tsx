import React, { useMemo, useState } from 'react';
import { MonthlyCashflowPoint } from '../../domain/finance/financeService';
import styles from './CashflowAreaChart.module.css';

interface CashflowAreaChartProps {
  data: MonthlyCashflowPoint[];
  currencySymbol: string;
}

function buildPolylinePath(points: { x: number; y: number }[]): string {
  if (points.length === 0) return '';
  return points.map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`).join(' ');
}

export const CashflowAreaChart: React.FC<CashflowAreaChartProps> = ({ data, currencySymbol }) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(data.length > 0 ? data.length - 1 : null);

  const width = 680;
  const height = 210;
  const padLeft = 54;
  const padRight = 16;
  const padTop = 16;
  const padBottom = 28;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const { maxVal, incomePts, expensePts, areaPath, gridSteps } = useMemo(() => {
    const rawMax = data.reduce(
      (acc, d) => Math.max(acc, d.incomeInBase, d.expenseInBase),
      0
    );
    const maxV = rawMax > 0 ? rawMax * 1.15 : 1000;
    const n = Math.max(1, data.length - 1);

    const toCoord = (idx: number, val: number) => ({
      x: padLeft + (data.length === 1 ? plotW / 2 : (idx / n) * plotW),
      y: padTop + plotH - (Math.max(0, val) / maxV) * plotH,
    });

    const inc = data.map((d, i) => toCoord(i, d.incomeInBase));
    const exp = data.map((d, i) => toCoord(i, d.expenseInBase));

    let area = '';
    if (inc.length > 0) {
      const baseY = (padTop + plotH).toFixed(1);
      area = `${buildPolylinePath(inc)} L ${inc[inc.length - 1].x.toFixed(1)} ${baseY} L ${inc[0].x.toFixed(1)} ${baseY} Z`;
    }

    const steps = [0, 0.25, 0.5, 0.75, 1].map((ratio) => ({
      ratio,
      y: padTop + plotH - ratio * plotH,
      value: Math.round(maxV * ratio),
    }));

    return {
      maxVal: maxV,
      incomePts: inc,
      expensePts: exp,
      areaPath: area,
      gridSteps: steps,
    };
  }, [data, plotH, plotW]);

  const activePoint =
    hoveredIdx !== null && data[hoveredIdx]
      ? data[hoveredIdx]
      : data[data.length - 1] ?? null;

  const activeCoordIdx =
    hoveredIdx !== null && incomePts[hoveredIdx]
      ? hoveredIdx
      : incomePts.length > 0
        ? incomePts.length - 1
        : null;

  const formatCompact = (n: number) => {
    if (n >= 1000000) return `${(n / 1000000).toFixed(1)}M`;
    if (n >= 1000) return `${Math.round(n / 1000)}k`;
    return `${n}`;
  };

  return (
    <div className={styles.chartWrap}>
      <div className={styles.chartHeader}>
        <div className={styles.legend}>
          <span className={styles.legendItem}>
            <span className={styles.dotIncome} /> Gelir
          </span>
          <span className={styles.legendItem}>
            <span className={styles.dotExpense} /> Gider
          </span>
          <span className={styles.legendItem}>
            <span className={styles.dotNet} /> Net Nakit
          </span>
        </div>
      </div>

      <div className={styles.svgHost}>
        <svg
          className={styles.svg}
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label="12 aylık gelir ve gider nakit akışı grafiği"
          onMouseLeave={() => setHoveredIdx(data.length > 0 ? data.length - 1 : null)}
        >
          {gridSteps.map((step) => (
            <g key={step.ratio}>
              <line
                x1={padLeft}
                y1={step.y}
                x2={width - padRight}
                y2={step.y}
                className={styles.gridLine}
              />
              <text x={padLeft - 8} y={step.y + 3} textAnchor="end" className={styles.axisLabel}>
                {currencySymbol}
                {formatCompact(step.value)}
              </text>
            </g>
          ))}

          {areaPath && <path d={areaPath} className={styles.incomeArea} />}
          {incomePts.length > 0 && (
            <path d={buildPolylinePath(incomePts)} className={styles.incomeLine} />
          )}
          {expensePts.length > 0 && (
            <path d={buildPolylinePath(expensePts)} className={styles.expenseLine} />
          )}

          {activeCoordIdx !== null && incomePts[activeCoordIdx] && (
            <>
              <line
                x1={incomePts[activeCoordIdx].x}
                y1={padTop}
                x2={incomePts[activeCoordIdx].x}
                y2={padTop + plotH}
                className={styles.activeGuide}
              />
              <circle
                cx={incomePts[activeCoordIdx].x}
                cy={incomePts[activeCoordIdx].y}
                r={4.5}
                fill="var(--success)"
                stroke="var(--surface)"
                strokeWidth={2}
              />
              <circle
                cx={expensePts[activeCoordIdx].x}
                cy={expensePts[activeCoordIdx].y}
                r={4}
                fill="var(--danger)"
                stroke="var(--surface)"
                strokeWidth={2}
              />
            </>
          )}

          {data.map((point, idx) => {
            const x = incomePts[idx]?.x ?? padLeft;
            const colWidth = plotW / Math.max(1, data.length);
            const showLabel = idx % 2 === 0 || idx === data.length - 1;
            return (
              <g key={point.monthKey}>
                {showLabel && (
                  <text
                    x={x}
                    y={height - 6}
                    textAnchor="middle"
                    className={styles.axisLabel}
                  >
                    {point.label}
                  </text>
                )}
                <rect
                  x={x - colWidth / 2}
                  y={padTop}
                  width={colWidth}
                  height={plotH}
                  fill="transparent"
                  onMouseEnter={() => setHoveredIdx(idx)}
                />
              </g>
            );
          })}
          {maxVal === 0 && null}
        </svg>
      </div>

      {activePoint && (
        <div className={styles.tooltip}>
          <span className={styles.tooltipMonth}>{activePoint.label}</span>
          <div className={styles.tooltipMetrics}>
            <span className={styles.valIncome}>
              Gelir: {activePoint.incomeInBase.toLocaleString('tr-TR')} {currencySymbol}
            </span>
            <span className={styles.valExpense}>
              Gider: {activePoint.expenseInBase.toLocaleString('tr-TR')} {currencySymbol}
            </span>
            <span className={styles.valNet}>
              Net: {activePoint.netInBase.toLocaleString('tr-TR')} {currencySymbol}
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
