import React from 'react';
import styles from './CircularProgressRing.module.css';

interface CircularProgressRingProps {
  size?: number;
  strokeWidth?: number;
  progress: number; // 0..1
  color?: string;
  children?: React.ReactNode;
}

export const CircularProgressRing: React.FC<CircularProgressRingProps> = ({
  size = 220,
  strokeWidth = 8,
  progress,
  color,
  children,
}) => {
  const clamped = Math.max(0, Math.min(1, progress));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - clamped);

  return (
    <div className={styles.ringWrap} style={{ width: size, height: size }}>
      <svg width={size} height={size} className={styles.svg} aria-hidden="true">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          strokeWidth={strokeWidth}
          className={styles.track}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          className={styles.progress}
          style={color ? { stroke: color } : undefined}
        />
      </svg>
      {children && <div className={styles.centerSlot}>{children}</div>}
    </div>
  );
};
