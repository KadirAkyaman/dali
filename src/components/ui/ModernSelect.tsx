import React, { useMemo, useState } from 'react';
import * as Popover from '@radix-ui/react-popover';
import { Check, ChevronDown } from 'lucide-react';
import styles from './ModernSelect.module.css';

export interface ModernSelectOption {
  value: string;
  label: string;
  hint?: string;
  disabled?: boolean;
}

export interface ModernSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: ModernSelectOption[];
  placeholder?: string;
  disabled?: boolean;
  ariaLabel?: string;
  title?: string;
  size?: 'sm' | 'md';
  fullWidth?: boolean;
  className?: string;
}

export const ModernSelect: React.FC<ModernSelectProps> = ({
  value,
  onChange,
  options,
  placeholder = 'Seçin...',
  disabled = false,
  ariaLabel,
  title,
  size = 'md',
  fullWidth = false,
  className,
}) => {
  const [open, setOpen] = useState(false);

  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === value),
    [options, value]
  );

  return (
    <Popover.Root open={disabled ? false : open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <button
          type="button"
          disabled={disabled}
          aria-label={ariaLabel}
          title={title}
          className={[
            styles.trigger,
            size === 'sm' ? styles.triggerSm : styles.triggerMd,
            fullWidth ? styles.fullWidth : '',
            open ? styles.triggerOpen : '',
            className || '',
          ]
            .filter(Boolean)
            .join(' ')}
        >
          <span className={selectedOption ? styles.valueText : styles.placeholderText}>
            {selectedOption ? selectedOption.label : placeholder}
          </span>
          <ChevronDown
            size={size === 'sm' ? 13 : 14}
            className={`${styles.chevron} ${open ? styles.chevronOpen : ''}`}
          />
        </button>
      </Popover.Trigger>

      <Popover.Portal>
        <Popover.Content
          className={styles.content}
          side="bottom"
          align="start"
          sideOffset={6}
          collisionPadding={10}
          onCloseAutoFocus={(e) => e.preventDefault()}
        >
          <div className={styles.list} role="listbox" aria-label={ariaLabel}>
            {options.map((opt) => {
              const isSelected = opt.value === value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  disabled={opt.disabled}
                  className={`${styles.item} ${isSelected ? styles.itemSelected : ''}`}
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                  }}
                >
                  <span className={styles.itemCopy}>
                    <span className={styles.itemLabel}>{opt.label}</span>
                    {opt.hint && <span className={styles.itemHint}>{opt.hint}</span>}
                  </span>
                  {isSelected && <Check size={13} className={styles.checkIcon} />}
                </button>
              );
            })}
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
};
