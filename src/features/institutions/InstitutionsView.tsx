import React, { useCallback, useEffect, useState } from 'react';
import {
  Building2,
  CheckSquare,
  Compass,
  FolderKanban,
  Mail,
  Package,
  Phone,
  Plus,
  Rocket,
  Search,
  Trash2,
  UserRound,
} from 'lucide-react';
import { Client, getInstitutionColor } from '../../types/client';
import { Project, DEFAULT_PROJECT_COLORS } from '../../types/project';
import { localClientRepository } from '../../repositories/localClientRepository';
import { LocalProjectRepository } from '../../repositories/localProjectRepository';
import { localWorkspacePackRepository } from '../../repositories/localWorkspacePackRepository';
import { localInstitutionContentRepository } from '../../repositories/localInstitutionContentRepository';
import { launchWorkspacePack } from '../../services/workspacePackService';
import { useDialog } from '../../app/providers/DialogProvider';
import { useTasks } from '../../app/providers/TaskProvider';
import { PageHeader } from '../../components/ui/PageHeader';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { EmptyState } from '../../components/ui/EmptyState';
import { ClientModal } from '../../components/clients/ClientModal';
import { WorkspacePacksHubModal } from '../../components/workspace/WorkspacePacksHubModal';
import styles from './InstitutionsView.module.css';

const projectRepo = new LocalProjectRepository();

export const InstitutionsView: React.FC = () => {
  const { confirm } = useDialog();
  const { setFeedback, allTasks, refreshProjects } = useTasks();
  const [clients, setClients] = useState<Client[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [packsVersion, setPacksVersion] = useState(0);
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<Client | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [packTargetClient, setPackTargetClient] = useState<Client | null>(null);

  const refresh = useCallback(() => {
    setClients(localClientRepository.getClients());
    setProjects(projectRepo.getProjects());
    setPacksVersion((v) => v + 1);
  }, []);

  useEffect(() => {
    refresh();
    window.addEventListener('dali:collection-persisted', refresh);
    window.addEventListener('dali:storage-synced', refresh);
    return () => {
      window.removeEventListener('dali:collection-persisted', refresh);
      window.removeEventListener('dali:storage-synced', refresh);
    };
  }, [refresh]);

  const save = (data: Omit<Client, 'id' | 'created_at' | 'records'>) => {
    if (editing) {
      localClientRepository.updateClient(editing.id, data);
      setFeedback('Kurum bilgileri güncellendi.');
    } else {
      localClientRepository.createClient(data);
      setFeedback('Kurum eklendi.');
    }
    setModalOpen(false);
    setEditing(null);
    refresh();
  };

  const remove = async (client: Client) => {
    const ok = await confirm({
      title: 'Kurumu Sil',
      message: `${client.name} kurumu ve bu kurumun finans geçmişi silinecek. Devam etmek istiyor musunuz?`,
      confirmLabel: 'Sil',
      cancelLabel: 'Vazgeç',
      tone: 'danger',
    });
    if (!ok) return;
    localClientRepository.deleteClient(client.id);
    setFeedback('Kurum ve ilişkili tahsilat kayıtları silindi.');
    refresh();
  };

  const handleCreateProjectForClient = (client: Client) => {
    const created = projectRepo.createProject({
      name: `${client.name} Projesi`,
      area: 'Müşteri',
      color: getInstitutionColor(client.id, client.color) || DEFAULT_PROJECT_COLORS[0],
      icon: null,
      client_id: client.id,
      description: `${client.name} kurumuna bağlı proje`,
      archived: false,
      milestones: [],
    });
    refreshProjects();
    refresh();
    setFeedback(`"${created.name}" oluşturuldu ve kuruma bağlandı.`);
    window.dispatchEvent(new CustomEvent('dali:open-project', { detail: { projectId: created.id } }));
  };

  const handleLaunchClientPack = async (client: Client) => {
    const pack = localWorkspacePackRepository.getPackForClient(client.id);
    if (!pack) {
      setPackTargetClient(client);
      return;
    }
    try {
      const res = await launchWorkspacePack(pack);
      setPacksVersion((v) => v + 1);
      if (res.failed.length > 0) {
        setFeedback(
          `${res.opened_count} öğe açıldı, ${res.failed.length} öğe açılamadı (${res.failed[0].label}).`
        );
      } else {
        setFeedback(`"${pack.name}" başlatıldı · ${res.opened_count} öğe açıldı.`);
      }
    } catch (err) {
      setFeedback(String(err));
    }
  };

  const filtered = clients.filter((client) =>
    `${client.name} ${client.contact_person || ''} ${client.email || ''}`
      .toLocaleLowerCase('tr')
      .includes(query.toLocaleLowerCase('tr'))
  );

  void packsVersion;

  return (
    <main className={styles.page}>
      <PageHeader
        eyebrow="PORTFÖY YÖNETİMİ"
        title="Kurumlar"
        subtitle="Kurum profillerini, bağlı projeleri, görevleri ve tek tıkla Çalışma Paketlerini (Chrome oturumlarıyla) buradan yönet."
        icon={<Building2 size={20} />}
        actions={
          <Button
            variant="primary"
            icon={<Plus size={16} />}
            onClick={() => {
              setEditing(null);
              setModalOpen(true);
            }}
          >
            Kurum ekle
          </Button>
        }
      />

      <section className={styles.toolbar}>
        <div className={styles.count}>
          <strong>{clients.length}</strong>
          <span>toplam kurum</span>
          <i /> <strong>{clients.filter((item) => item.status === 'active').length}</strong>
          <span>aktif</span>
        </div>
        <label className={styles.search}>
          <Search size={16} />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Kurum, yetkili veya e-posta ara"
          />
        </label>
      </section>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Building2 size={25} />}
          title={query ? 'Kurum bulunamadı' : 'Henüz kurum eklenmemiş'}
          description={
            query
              ? 'Arama ifadesini değiştirebilir veya temizleyebilirsin.'
              : 'İlk kurumunu ekleyerek portföyünü oluşturmaya başla.'
          }
          action={
            !query ? (
              <Button variant="primary" icon={<Plus size={16} />} onClick={() => setModalOpen(true)}>
                İlk kurumu ekle
              </Button>
            ) : undefined
          }
        />
      ) : (
        <section className={styles.grid}>
          {filtered.map((client) => {
            const linkedProjects = projects.filter((p) => p.client_id === client.id && !p.archived);
            const linkedProjectIds = new Set(linkedProjects.map((p) => p.id));
            const openTasksCount = allTasks.filter(
              (t) => t.project_id && linkedProjectIds.has(t.project_id) && t.status !== 'completed'
            ).length;
            const openContentsCount = localInstitutionContentRepository
              .getAll()
              .filter((c) => c.institution_id === client.id && !c.completed).length;
            const clientPacks = localWorkspacePackRepository.getPacksForClient(client.id);
            const pack = localWorkspacePackRepository.getPackForClient(client.id);

            return (
              <article
                className={styles.card}
                key={client.id}
                style={{ '--institution-color': getInstitutionColor(client.id, client.color) } as React.CSSProperties}
              >
                <header className={styles.cardHeader}>
                  <span className={styles.avatar}>
                    <Building2 size={18} />
                  </span>
                  <Badge
                    className={styles.statusBadge}
                    tone={
                      client.status === 'active'
                        ? 'success'
                        : client.status === 'paused'
                          ? 'warning'
                          : 'neutral'
                    }
                  >
                    {client.status === 'active'
                      ? 'Aktif'
                      : client.status === 'paused'
                        ? 'Duraklatıldı'
                        : 'Arşiv'}
                  </Badge>
                </header>

                <h2 title={client.name}>{client.name}</h2>
                <p className={styles.model}>
                  {client.billing_model === 'hourly'
                    ? 'Saatlik çalışma'
                    : client.is_variable_fee
                      ? 'Değişken ücret'
                      : 'Aylık hizmet'}
                </p>

                <div className={styles.meta}>
                  {client.contact_person && (
                    <span>
                      <UserRound size={13} />
                      {client.contact_person}
                    </span>
                  )}
                  {client.email && (
                    <span>
                      <Mail size={13} />
                      {client.email}
                    </span>
                  )}
                  {client.phone && (
                    <span>
                      <Phone size={13} />
                      {client.phone}
                    </span>
                  )}
                </div>

                {/* Linked Projects, Tasks & Workspace Pack summary */}
                <div className={styles.linksBox}>
                  <div className={styles.statsLine}>
                    <span className={styles.statChip}>
                      <FolderKanban size={10} /> {linkedProjects.length} proje
                    </span>
                    <span className={styles.statChip}>
                      <CheckSquare size={10} /> {openTasksCount} açık görev
                    </span>
                    {openContentsCount > 0 && (
                      <span className={styles.statChip}>{openContentsCount} içerik</span>
                    )}
                  </div>

                  {linkedProjects.length > 0 && (
                    <div className={styles.projectPills}>
                      {linkedProjects.slice(0, 3).map((proj) => (
                        <button
                          key={proj.id}
                          type="button"
                          className={styles.projectPill}
                          title={`"${proj.name}" projesini aç`}
                          onClick={() =>
                            window.dispatchEvent(
                              new CustomEvent('dali:open-project', { detail: { projectId: proj.id } })
                            )
                          }
                        >
                          <FolderKanban size={10} />
                          <span>{proj.name}</span>
                        </button>
                      ))}
                    </div>
                  )}

                  {clientPacks.length > 0 && (
                    <span className={styles.packChip} title={pack?.default_profile_label || pack?.name}>
                      {pack?.default_profile_label ? <Compass size={11} /> : <Rocket size={11} />}
                      <span>
                        {clientPacks.length > 1 ? `${clientPacks.length} paket · ` : ''}
                        {pack ? `${pack.items.filter((i) => i.enabled !== false).length} öğe` : ''}
                        {pack?.default_profile_label ? ` · ${pack.default_profile_label}` : ''}
                      </span>
                    </span>
                  )}
                </div>

                {client.notes && <p className={styles.notes}>{client.notes}</p>}

                <footer className={styles.cardFooterWrap}>
                  {pack ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      icon={<Rocket size={13} />}
                      onClick={() => void handleLaunchClientPack(client)}
                    >
                      İşe Başla
                    </Button>
                  ) : null}
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={<Package size={13} />}
                    onClick={() => setPackTargetClient(client)}
                    title="Çalışma Paketlerini yönet"
                  >
                    {clientPacks.length > 0 ? `Paketler (${clientPacks.length})` : 'Paket Bağla'}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    icon={<Plus size={13} />}
                    onClick={() => handleCreateProjectForClient(client)}
                    title="Bu kuruma yeni proje oluştur"
                  >
                    Proje
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setEditing(client);
                      setModalOpen(true);
                    }}
                  >
                    Düzenle
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    icon={<Trash2 size={14} />}
                    onClick={() => void remove(client)}
                    title="Kurumu sil"
                  />
                </footer>
              </article>
            );
          })}
        </section>
      )}

      {modalOpen && (
        <ClientModal
          client={editing}
          onClose={() => {
            setModalOpen(false);
            setEditing(null);
          }}
          onSave={save}
        />
      )}

      {packTargetClient && (
        <WorkspacePacksHubModal
          isOpen={Boolean(packTargetClient)}
          onClose={() => setPackTargetClient(null)}
          title={`${packTargetClient.name} · Çalışma Paketleri`}
          defaultPackName={packTargetClient.name}
          clientId={packTargetClient.id}
          projectId={null}
          packs={localWorkspacePackRepository.getPacksForClient(packTargetClient.id)}
          onChanged={() => refresh()}
          onFeedback={setFeedback}
        />
      )}
    </main>
  );
};
