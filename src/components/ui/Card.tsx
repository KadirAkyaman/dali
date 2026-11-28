import React from 'react';
import styles from './Card.module.css';

interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  padding?: 'none' | 'sm' | 'md' | 'lg';
  elevated?: boolean;
  interactive?: boolean;
}

export const Card: React.FC<CardProps> = ({
  padding = 'md',
  elevated = false,
  interactive = false,
  className = '',
  children,
  ...props
}) => {
  return (
    <div
      className={`${styles.card} ${styles[`pad_${padding}`]} ${elevated ? styles.elevated : ''} ${
        interactive ? styles.interactive : ''
      } ${className}`}
      {...props}
    >
      {children}
    </div>
  );
};
