import React from 'react';
import { useTheme, ResolvedTheme } from '../../app/providers/ThemeProvider';
import daliBeyaz from '../../assets/brand/dali-beyaz.png';
import daliSiyah from '../../assets/brand/dali-siyah.png';
import daliIcon from '../../assets/brand/dali-icon.png';

const DARK_THEMES = new Set<ResolvedTheme>([
  'dark',
  'oled',
  'midnight',
  'forest',
  'amethyst',
  'espresso',
]);

interface DaliLogoProps {
  showIcon?: boolean;
  showWordmark?: boolean;
  iconSize?: number;
  wordmarkHeight?: number;
  srLabel?: boolean;
}

export const DaliLogo: React.FC<DaliLogoProps> = ({
  showIcon = true,
  showWordmark = true,
  iconSize = 20,
  wordmarkHeight = 16,
  srLabel = false,
}) => {
  const { resolvedTheme } = useTheme();
  const isDark = DARK_THEMES.has(resolvedTheme);
  const wordmarkSrc = isDark ? daliBeyaz : daliSiyah;

  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 7,
        userSelect: 'none',
      }}
    >
      {showIcon && (
        <img
          src={daliIcon}
          alt={showWordmark ? '' : 'Dali'}
          aria-hidden={showWordmark ? true : undefined}
          draggable={false}
          style={{
            width: iconSize,
            height: iconSize,
            objectFit: 'contain',
            display: 'block',
            flexShrink: 0,
          }}
        />
      )}
      {showWordmark && (
        <img
          src={wordmarkSrc}
          alt="Dali"
          draggable={false}
          style={{
            height: wordmarkHeight,
            width: 'auto',
            objectFit: 'contain',
            display: 'block',
          }}
        />
      )}
      {srLabel && (
        <span
          style={{
            position: 'absolute',
            width: 1,
            height: 1,
            overflow: 'hidden',
            clip: 'rect(0, 0, 0, 0)',
            whiteSpace: 'nowrap',
          }}
        >
          Dali
        </span>
      )}
    </span>
  );
};
