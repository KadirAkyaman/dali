import React, { useState } from 'react';
import {
  AppWindow,
  Compass,
  Copy,
  Edit2,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Globe,
  LayoutGrid,
  NotebookPen,
  Plus,
  Rocket,
  Terminal,
  Trash2,
} from 'lucide-react';
import { WorkspacePack, WorkspacePackItemKind } from '../../types/workspacePack';
import { localWorkspacePackRepository } from '../../repositories/localWorkspacePackRepository';
import { launchWorkspacePack } from '../../services/workspacePackService';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { EmptyState } from '../ui/EmptyState';
import { WorkspacePackModal } from './WorkspacePackModal';
import styles from './WorkspacePackModal.module.css';

interface WorkspacePacksHubModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  defaultPackName: string;
  clientId?: string | null;
  projectId?: string | null;
  packs: WorkspacePack[];
  onChanged: () => void;
  onFeedback?: (msg: string) => void;
}

function renderMiniKindIcon(kind: WorkspacePackItemKind) {
  switch (kind) {
    case 'url':
      return <Globe size={11} />;
    case 'app':
      return <AppWindow size={11} />;
    case 'folder':
      return <FolderOpen size={11} />;
    case 'file':
      return <FileSpreadsheet size={11} />;
    case 'pc_note':
      return <NotebookPen size={11} />;
    case 'dali_note':
      return <FileText size={11} />;
    case 'dali_tab':
      return <LayoutGrid size={11} />;
    case 'command':
      return <Terminal size={11} />;
  }
}

export const WorkspacePacksHubModal: React.FC<WorkspacePacksHubModalProps> = ({
  isOpen,
  onClose,
  title,
  defaultPackName,
  clientId = null,
  projectId = null,
  packs,
  onChanged,
  onFeedback,
}) => {
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingPack, setEditingPack] = useState<WorkspacePack | null>(null);
  const [launchingId, setLaunchingId] = useState<string | null>(null);

  const handleLaunch = async (pack: WorkspacePack) => {
    setLaunchingId(pack.id);
    try {
      const res = await launchWorkspacePack(pack);
      onChanged();
      if (res.failed.length > 0) {
        onFeedback?.(
          `${res.opened_count} öğe açıldı, ${res.failed.length} öğe açılamadı (${res.failed[0].label}).`
        );
      } else {
        onFeedback?.(`"${pack.name}" başlatıldı · ${res.opened_count} öğe açıldı.`);
      }
    } catch (err) {
      onFeedback?.(String(err));
    } finally {
      setLaunchingId(null);
    }
  };

  const handleDuplicate = (pack: WorkspacePack) => {
    const dup = localWorkspacePackRepository.duplicatePack(pack.id);
    if (dup) {
      onChanged();
      onFeedback?.(`"${pack.name}" kopyalandı.`);
    }
  };

  const handleDelete = (pack: WorkspacePack) => {
    localWorkspacePackRepository.deletePack(pack.id);
    onChanged();
    onFeedback?.(`"${pack.name}" silindi.`);
  };

  return (
    <>
      <Modal
        isOpen={isOpen}
        onClose={onClose}
        title={title}
        size="lg"
        footer={
          <div className={styles.footerBar}>
            <span className={styles.sectionHint}>
              Her kuruma birden fazla çalışma paketi bağlayabilirsin (ör. Sabah Rutini, Ay Sonu Fatura).
            </span>
            <div style={{ display: 'flex', gap: 8 }}>
              <Button type="button" variant="secondary" onClick={onClose}>
                Kapat
              </Button>
              <Button
                type="button"
                variant="primary"
                icon={<Plus size={13} />}
                onClick={() => {
                  setEditingPack(null);
                  setEditorOpen(true);
                }}
              >
                Yeni Paket Ekle
              </Button>
            </div>
          </div>
        }
      >
        {packs.length === 0 ? (
          <EmptyState
            icon={<Rocket size={20} />}
            title="Henüz Çalışma Paketi bağlanmadı"
            description="Bu kurum için web portalları (Chrome oturumuyla), masaüstü uygulamaları, PC notları, Dali notları, klasör ve Excel dosyalarını tek pakette topla."
            action={
              <Button
                type="button"
                variant="primary"
                icon={<Plus size={14} />}
                onClick={() => {
                  setEditingPack(null);
                  setEditorOpen(true);
                }}
              >
                İlk Çalışma Paketini Oluştur
              </Button>
            }
          />
        ) : (
          <div className={styles.hubList}>
            {packs.map((pack) => {
              const activeCount = pack.items.filter((i) => i.enabled !== false).length;
              return (
                <div key={pack.id} className={styles.hubCard}>
                  <div className={styles.hubCardTop}>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div className={styles.hubTitle}>{pack.name}</div>
                      <div className={styles.hubSub}>
                        {activeCount} aktif öğe
                        {pack.default_profile_label ? (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, marginLeft: 8 }}>
                            <Compass size={11} /> {pack.default_profile_label}
                          </span>
                        ) : null}
                        {pack.launch_count ? ` · ${pack.launch_count} kez başlatıldı` : ''}
                      </div>
                      {pack.description && <div className={styles.hubSub}>{pack.description}</div>}
                    </div>

                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        icon={<Copy size={12} />}
                        onClick={() => handleDuplicate(pack)}
                        title="Paketi kopyala"
                      />
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        icon={<Edit2 size={12} />}
                        onClick={() => {
                          setEditingPack(pack);
                          setEditorOpen(true);
                        }}
                      >
                        Düzenle
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        icon={<Trash2 size={12} />}
                        onClick={() => handleDelete(pack)}
                        title="Sil"
                      />
                      <Button
                        type="button"
                        size="sm"
                        variant="primary"
                        icon={<Rocket size={12} />}
                        disabled={launchingId === pack.id || activeCount === 0}
                        onClick={() => void handleLaunch(pack)}
                      >
                        {launchingId === pack.id ? 'Açılıyor...' : 'İşe Başla'}
                      </Button>
                    </div>
                  </div>

                  <div className={styles.hubItemsChips}>
                    {pack.items.map((item) => (
                      <span
                        key={item.id}
                        className={styles.hubItemChip}
                        style={item.enabled === false ? { opacity: 0.45, textDecoration: 'line-through' } : undefined}
                      >
                        {renderMiniKindIcon(item.kind)}
                        <span>{item.label}</span>
                      </span>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Modal>

      <WorkspacePackModal
        isOpen={editorOpen}
        onClose={() => setEditorOpen(false)}
        existingPack={editingPack}
        defaultName={defaultPackName}
        clientId={clientId}
        projectId={projectId}
        onSaved={(saved) => {
          onChanged();
          onFeedback?.(`"${saved.name}" kaydedildi.`);
        }}
        onDeleted={() => {
          onChanged();
          onFeedback?.('Çalışma paketi silindi.');
        }}
        onFeedback={onFeedback}
      />
    </>
  );
};
