import React, { createContext, useContext, useState, useCallback } from 'react';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';

interface ConfirmOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'accent' | 'danger';
}

interface AlertOptions {
  title: string;
  message: string;
  confirmLabel?: string;
}

interface DialogContextType {
  confirm: (options: ConfirmOptions) => Promise<boolean>;
  alert: (options: AlertOptions) => Promise<void>;
}

const DialogContext = createContext<DialogContextType | undefined>(undefined);

interface ActiveDialogState {
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel: string;
  tone: 'accent' | 'danger';
  hideCancel: boolean;
  resolve: (result: boolean) => void;
}

export const DialogProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [dialog, setDialog] = useState<ActiveDialogState | null>(null);

  const confirm = useCallback((options: ConfirmOptions) => {
    return new Promise<boolean>((resolve) => {
      setDialog({
        title: options.title,
        message: options.message,
        confirmLabel: options.confirmLabel || 'Onayla',
        cancelLabel: options.cancelLabel || 'Vazgeç',
        tone: options.tone || 'accent',
        hideCancel: false,
        resolve,
      });
    });
  }, []);

  const alert = useCallback((options: AlertOptions) => {
    return new Promise<void>((resolve) => {
      setDialog({
        title: options.title,
        message: options.message,
        confirmLabel: options.confirmLabel || 'Tamam',
        cancelLabel: '',
        tone: 'accent',
        hideCancel: true,
        resolve: () => resolve(),
      });
    });
  }, []);

  const handleConfirm = () => {
    if (!dialog) return;
    const res = dialog.resolve;
    setDialog(null);
    res(true);
  };

  const handleCancel = () => {
    if (!dialog) return;
    const res = dialog.resolve;
    setDialog(null);
    res(false);
  };

  return (
    <DialogContext.Provider value={{ confirm, alert }}>
      {children}
      {dialog && (
        <ConfirmDialog
          isOpen={true}
          title={dialog.title}
          message={dialog.message}
          confirmLabel={dialog.confirmLabel}
          cancelLabel={dialog.cancelLabel}
          tone={dialog.tone}
          hideCancel={dialog.hideCancel}
          onConfirm={handleConfirm}
          onCancel={handleCancel}
        />
      )}
    </DialogContext.Provider>
  );
};

export const useDialog = (): DialogContextType => {
  const ctx = useContext(DialogContext);
  if (!ctx) {
    throw new Error('useDialog must be used within a DialogProvider');
  }
  return ctx;
};
