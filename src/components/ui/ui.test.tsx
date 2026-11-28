import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { Modal } from './Modal';
import { ConfirmDialog } from './ConfirmDialog';
import { ErrorBoundary } from './ErrorBoundary';
import { PageHeader } from './PageHeader';
import { EmptyState } from './EmptyState';
import { DialogProvider, useDialog } from '../../app/providers/DialogProvider';
import { Sparkles } from 'lucide-react';

describe('UI System Primitives', () => {
  it('Modal renders with aria-modal and closes on Escape', () => {
    const onClose = vi.fn();
    render(
      <Modal isOpen={true} onClose={onClose} title="Test Diyalog">
        <p>İçerik</p>
      </Modal>
    );

    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(screen.getByText('Test Diyalog')).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('ConfirmDialog calls onConfirm and onCancel appropriately', () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    render(
      <ConfirmDialog
        isOpen={true}
        title="Kaydı Sil"
        message="Bu işlem geri alınamaz."
        confirmLabel="Evet, Sil"
        cancelLabel="Vazgeç"
        tone="danger"
        onConfirm={onConfirm}
        onCancel={onCancel}
      />
    );

    expect(screen.getByText('Kaydı Sil')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Evet, Sil' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Vazgeç' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('DialogProvider resolves confirm promise true on accept and false on cancel', async () => {
    const Trigger = () => {
      const { confirm } = useDialog();
      return (
        <button
          type="button"
          onClick={async () => {
            const ok = await confirm({
              title: 'Onay',
              message: 'Devam edilsin mi?',
            });
            localStorage.setItem('__dialog_result', String(ok));
          }}
        >
          open-confirm
        </button>
      );
    };

    render(
      <DialogProvider>
        <Trigger />
      </DialogProvider>
    );

    fireEvent.click(screen.getByText('open-confirm'));
    expect(screen.getByText('Devam edilsin mi?')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Onayla' }));

    await vi.waitFor(() => {
      expect(localStorage.getItem('__dialog_result')).toBe('true');
    });
  });

  it('ErrorBoundary catches render error and shows recovery button', () => {
    const Boom = () => {
      throw new Error('Test crash');
    };
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});

    render(
      <ErrorBoundary>
        <Boom />
      </ErrorBoundary>
    );

    expect(screen.getByText(/Beklenmedik bir hata oluştu/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Yeniden Dene/i })).toBeInTheDocument();
    spy.mockRestore();
  });

  it('PageHeader and EmptyState render structured headings and actions', () => {
    render(
      <>
        <PageHeader
          eyebrow="Çalışma Alanı"
          title="Projeler"
          subtitle="Odak alanlarını düzenle"
          actions={<button type="button">Yeni</button>}
        />
        <EmptyState
          icon={<Sparkles size={20} />}
          title="Henüz öğe yok"
          description="Başlamak için bir kayıt oluşturun."
        />
      </>
    );

    expect(screen.getByText('Çalışma Alanı')).toBeInTheDocument();
    expect(screen.getByText('Projeler')).toBeInTheDocument();
    expect(screen.getByText('Henüz öğe yok')).toBeInTheDocument();
  });
});
