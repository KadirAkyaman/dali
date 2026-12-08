import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AppWindow,
  Archive,
  ArchiveRestore,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Compass,
  Circle,
  Edit2,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  FolderKanban,
  FolderOpen,
  Globe,
  LayoutGrid,
  Link2,
  ListChecks,
  Milestone,
  NotebookPen,
  Package,
  Plus,
  Rocket,
  Search,
  Terminal,
  Timer,
  Trash2,
  Unlink,
} from 'lucide-react';
import {
  DEFAULT_PROJECT_AREAS,
  DEFAULT_PROJECT_COLORS,
  Project,
  ProjectMilestone,
} from '../../types/project';
import { Subtask, Task, TaskBoardStage, TaskPriority } from '../../types/task';
import { DaliNote } from '../../types/note';
import { Client } from '../../types/client';
import { WorkspacePack } from '../../types/workspacePack';
import { LocalProjectRepository } from '../../repositories/localProjectRepository';
import { localClientRepository } from '../../repositories/localClientRepository';
import { localFocusRepository } from '../../repositories/localFocusRepository';
import { localInstitutionContentRepository } from '../../repositories/localInstitutionContentRepository';
import { localWorkspacePackRepository } from '../../repositories/localWorkspacePackRepository';
import { launchSingleWorkspaceItem, launchWorkspacePack } from '../../services/workspacePackService';
import { addDays, format, parseISO } from 'date-fns';
import { isPastDate } from '../../domain/date/dateService';
import { useTasks } from '../../app/providers/TaskProvider';
import { useDialog } from '../../app/providers/DialogProvider';
import { PageHeader } from '../../components/ui/PageHeader';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { EmptyState } from '../../components/ui/EmptyState';
import { Modal } from '../../components/ui/Modal';
import { DynamicIcon } from '../../components/ui/DynamicIcon';
import { ModernIconPicker } from '../../components/ui/ModernIconPicker';
import { ModernSelect } from '../../components/ui/ModernSelect';
import { WorkspacePackModal } from '../../components/workspace/WorkspacePackModal';
import { ProjectTimelineView } from './ProjectTimelineView';
import { CapturesView } from '../captures/CapturesView';
import styles from './ProjectsView.module.css';

const projectRepo = new LocalProjectRepository();

const BOARD_COLUMNS: { id: TaskBoardStage; label: string }[] = [
  { id: 'todo', label: 'Yapılacak' },
  { id: 'in_progress', label: 'Devam Ediyor' },
  { id: 'on_hold', label: 'Beklemede' },
  { id: 'done', label: 'Tamamlandı' },
];

const PRIORITY_COLOR: Record<TaskPriority, string> = {
  high: '#ef4444',
  medium: '#f59e0b',
  low: '#38bdf8',
};

interface ProjectsViewProps {
  initialProjectId?: string | null;
  onProjectOpened?: () => void;
}

export const ProjectsView: React.FC<ProjectsViewProps> = ({
  initialProjectId,
  onProjectOpened,
}) => {
  const {
    allTasks,
    addTask,
    toggleTask,
    updateTask,
    deleteTask,
    todayStr,
    setFeedback,
    refreshProjects: refreshContextProjects,
  } = useTasks();
  const { confirm } = useDialog();

  const [projects, setProjects] = useState<Project[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [packsVersion, setPacksVersion] = useState(0);
  const [archiveFilter, setArchiveFilter] = useState<'active' | 'archived'>('active');
  const [clientFilter, setClientFilter] = useState<string>('');
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(initialProjectId || null);
  const [detailTab, setDetailTab] = useState<
    'list' | 'kanban' | 'pack' | 'timeline' | 'captures' | 'milestones'
  >('list');

  // Form modal states
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [formName, setFormName] = useState('');
  const [formArea, setFormArea] = useState<Project['area']>('İş');
  const [formColor, setFormColor] = useState<string>(DEFAULT_PROJECT_COLORS[0]);
  const [formIcon, setFormIcon] = useState<string>('');
  const [formClientId, setFormClientId] = useState<string | null>(null);
  const [formDesc, setFormDesc] = useState('');

  // Enhanced Project Task Composer
  const [newProjectTaskTitle, setNewProjectTaskTitle] = useState('');
  const [newTaskDateMode, setNewTaskDateMode] = useState<'today' | 'tomorrow' | 'backlog' | 'custom'>('today');
  const [newTaskCustomDate, setNewTaskCustomDate] = useState(todayStr);
  const [newTaskPriority, setNewTaskPriority] = useState<TaskPriority | ''>('');

  // Inline Subtask management
  const [expandedTaskIds, setExpandedTaskIds] = useState<Record<string, boolean>>({});
  const [subtaskDrafts, setSubtaskDrafts] = useState<Record<string, string>>({});

  // Assign Existing Task modal
  const [isAssignModalOpen, setIsAssignModalOpen] = useState(false);
  const [assignQuery, setAssignQuery] = useState('');

  // Workspace Pack modal
  const [isPackModalOpen, setIsPackModalOpen] = useState(false);
  const [launchingPack, setLaunchingPack] = useState(false);

  // Milestones
  const [newMilestoneTitle, setNewMilestoneTitle] = useState('');
  const [newMilestoneDue, setNewMilestoneDue] = useState('');

  const refreshAll = useCallback(() => {
    const list = projectRepo.getProjects();
    setProjects(list);
    setClients(localClientRepository.getClients());
    setPacksVersion((v) => v + 1);
    refreshContextProjects();
    setSelectedProjectId((prev) => {
      if (prev && list.some((p) => p.id === prev)) return prev;
      const firstActive = list.find((p) => !p.archived) || list[0];
      return firstActive?.id || null;
    });
  }, [refreshContextProjects]);

  useEffect(() => {
    refreshAll();
    const syncHandler = () => refreshAll();
    window.addEventListener('dali:storage-synced', syncHandler);
    window.addEventListener('dali:collection-persisted', syncHandler);
    return () => {
      window.removeEventListener('dali:storage-synced', syncHandler);
      window.removeEventListener('dali:collection-persisted', syncHandler);
    };
  }, [refreshAll]);

  useEffect(() => {
    if (!initialProjectId) return;
    const match = projects.find((p) => p.id === initialProjectId);
    if (match) {
      setArchiveFilter(match.archived ? 'archived' : 'active');
      setClientFilter('');
      setSelectedProjectId(match.id);
      onProjectOpened?.();
    }
  }, [initialProjectId, projects, onProjectOpened]);

  const clientsById = useMemo(() => {
    const map: Record<string, Client> = {};
    for (const c of clients) map[c.id] = c;
    return map;
  }, [clients]);

  const filteredProjects = useMemo(
    () =>
      projects.filter((p) => {
        if (archiveFilter === 'archived' ? !p.archived : Boolean(p.archived)) return false;
        if (clientFilter && p.client_id !== clientFilter) return false;
        return true;
      }),
    [projects, archiveFilter, clientFilter]
  );

  const selectedProject =
    filteredProjects.find((p) => p.id === selectedProjectId) || filteredProjects[0] || null;

  const selectedClient = selectedProject?.client_id ? clientsById[selectedProject.client_id] || null : null;

  const projectTasks = useMemo(
    () => (selectedProject ? allTasks.filter((t) => t.project_id === selectedProject.id) : []),
    [allTasks, selectedProject]
  );

  const completedCount = projectTasks.filter((t) => t.status === 'completed').length;
  const totalCount = projectTasks.length;
  const subtaskTotals = useMemo(() => {
    let total = 0;
    let done = 0;
    for (const t of projectTasks) {
      if (t.subtasks && t.subtasks.length > 0) {
        total += t.subtasks.length;
        done += t.subtasks.filter((s) => s.completed).length;
      }
    }
    return { total, done };
  }, [projectTasks]);

  const progressPercent = useMemo(() => {
    const denom = totalCount + subtaskTotals.total;
    if (denom === 0) return 0;
    return Math.round(((completedCount + subtaskTotals.done) / denom) * 100);
  }, [completedCount, totalCount, subtaskTotals]);

  const activePack = useMemo<WorkspacePack | null>(() => {
    if (!selectedProject) return null;
    void packsVersion;
    return localWorkspacePackRepository.getPackForProject(selectedProject.id, selectedProject.client_id);
  }, [selectedProject, packsVersion]);

  const isInheritedClientPack = Boolean(
    activePack && selectedProject && activePack.project_id !== selectedProject.id
  );

  const institutionOpenContentCount = useMemo(() => {
    if (!selectedProject?.client_id) return 0;
    return localInstitutionContentRepository
      .getAll()
      .filter((c) => c.institution_id === selectedProject.client_id && !c.completed).length;
  }, [selectedProject, packsVersion]);

  const projectFocusMinutes = useMemo(() => {
    if (!selectedProject) return 0;
    return localFocusRepository
      .getFocusSessions()
      .filter((s) => s.project_id === selectedProject.id)
      .reduce((sum, s) => sum + (s.duration_minutes || 0), 0);
  }, [selectedProject, allTasks]);

  const projectNotes = useMemo<DaliNote[]>(() => {
    if (!selectedProject) return [];
    try {
      const raw = localStorage.getItem('dali_notes_collection');
      const parsed: DaliNote[] = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed)
        ? parsed.filter((n) => n.project_id === selectedProject.id)
        : [];
    } catch {
      return [];
    }
  }, [selectedProject, packsVersion]);

  const assignableTasks = useMemo(() => {
    if (!selectedProject || !isAssignModalOpen) return [];
    const q = assignQuery.trim().toLowerCase();
    return allTasks
      .filter((t) => t.project_id !== selectedProject.id && !isPastDate(t.scheduled_date, todayStr))
      .filter((t) => (!q ? true : t.title.toLowerCase().includes(q)))
      .slice(0, 40);
  }, [allTasks, selectedProject, isAssignModalOpen, assignQuery, todayStr]);

  const handleOpenCreateModal = () => {
    setEditingProject(null);
    setFormName('');
    setFormArea('İş');
    setFormColor(DEFAULT_PROJECT_COLORS[0]);
    setFormIcon('');
    setFormClientId(clientFilter || null);
    setFormDesc('');
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (proj: Project, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingProject(proj);
    setFormName(proj.name);
    setFormArea(proj.area);
    setFormColor(proj.color);
    setFormIcon(proj.icon || '');
    setFormClientId(proj.client_id || null);
    setFormDesc(proj.description || '');
    setIsModalOpen(true);
  };

  const handleSaveProject = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = formName.trim();
    if (!trimmed) return;

    if (editingProject) {
      projectRepo.updateProject(editingProject.id, {
        name: trimmed,
        area: formArea,
        color: formColor,
        icon: formIcon || null,
        client_id: formClientId,
        description: formDesc.trim() || null,
      });
    } else {
      const created = projectRepo.createProject({
        name: trimmed,
        area: formArea,
        color: formColor,
        icon: formIcon || null,
        client_id: formClientId,
        description: formDesc.trim() || null,
        archived: false,
        milestones: [],
      });
      setArchiveFilter('active');
      setSelectedProjectId(created.id);
    }

    refreshAll();
    setIsModalOpen(false);
  };

  const handleToggleArchive = (proj: Project, e: React.MouseEvent) => {
    e.stopPropagation();
    projectRepo.updateProject(proj.id, { archived: !proj.archived });
    refreshAll();
  };

  const handleDeleteProject = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const ok = await confirm({
      title: 'Projeyi Sil',
      message: 'Bu projeyi silmek istediğinize emin misiniz? (Projeye bağlı görevler silinmez)',
      confirmLabel: 'Projeyi Sil',
      tone: 'danger',
    });
    if (ok) {
      projectRepo.deleteProject(id);
      refreshAll();
    }
  };

  const handleAddProjectTask = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newProjectTaskTitle.trim();
    if (!trimmed || !selectedProject) return;

    const targetDate =
      newTaskDateMode === 'backlog'
        ? null
        : newTaskDateMode === 'tomorrow'
          ? format(addDays(parseISO(todayStr), 1), 'yyyy-MM-dd')
          : newTaskDateMode === 'custom'
            ? newTaskCustomDate || todayStr
            : todayStr;

    await addTask({
      title: trimmed,
      scheduled_date: targetDate,
      project_id: selectedProject.id,
      priority: newTaskPriority || null,
      board_stage: 'todo',
      subtasks: [],
    });

    setNewProjectTaskTitle('');
    setNewTaskPriority('');
  };

  const handleAssignExistingTask = async (task: Task) => {
    if (!selectedProject) return;
    await updateTask(task.id, {
      project_id: selectedProject.id,
      board_stage: task.status === 'completed' ? 'done' : task.board_stage || 'todo',
    });
    setFeedback(`"${task.title}" projeye bağlandı.`);
  };

  const handleUnlinkTask = async (task: Task) => {
    await updateTask(task.id, { project_id: null });
    setFeedback(`"${task.title}" projeden ayrıldı (görev silinmedi).`);
  };

  const handleToggleSubtask = async (task: Task, subtaskId: string) => {
    const next: Subtask[] = (task.subtasks || []).map((st) =>
      st.id === subtaskId ? { ...st, completed: !st.completed } : st
    );
    await updateTask(task.id, { subtasks: next });
  };

  const handleAddSubtask = async (task: Task) => {
    const title = (subtaskDrafts[task.id] || '').trim();
    if (!title) return;
    const next: Subtask[] = [
      ...(task.subtasks || []),
      {
        id: `st-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        title,
        completed: false,
      },
    ];
    await updateTask(task.id, { subtasks: next });
    setSubtaskDrafts((prev) => ({ ...prev, [task.id]: '' }));
    setExpandedTaskIds((prev) => ({ ...prev, [task.id]: true }));
  };

  const handleDeleteSubtask = async (task: Task, subtaskId: string) => {
    const next = (task.subtasks || []).filter((st) => st.id !== subtaskId);
    await updateTask(task.id, { subtasks: next });
  };

  const handleMoveStage = async (taskId: string, nextStage: TaskBoardStage) => {
    const task = projectTasks.find((t) => t.id === taskId);
    if (!task) return;
    if (isPastDate(task.scheduled_date, todayStr)) {
      setFeedback('Geçmiş günlere ait görevlerin aşaması değiştirilemez.');
      return;
    }
    if (nextStage === 'done' && task.status !== 'completed') {
      await toggleTask(taskId);
    } else if (nextStage !== 'done' && task.status === 'completed') {
      await toggleTask(taskId);
    }
    await updateTask(taskId, { board_stage: nextStage });
  };

  const handleLaunchPack = async () => {
    if (!activePack || launchingPack) return;
    setLaunchingPack(true);
    try {
      const res = await launchWorkspacePack(activePack);
      setPacksVersion((v) => v + 1);
      if (res.failed.length > 0) {
        setFeedback(
          `${res.opened_count} öğe açıldı, ${res.failed.length} öğe açılamadı (${res.failed[0].label}: ${res.failed[0].reason}).`
        );
      } else {
        setFeedback(`"${activePack.name}" başlatıldı · ${res.opened_count} öğe açıldı.`);
      }
    } catch (err) {
      setFeedback(String(err));
    } finally {
      setLaunchingPack(false);
    }
  };

  const handleAddMilestone = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProject || !newMilestoneTitle.trim()) return;
    const nextMs: ProjectMilestone = {
      id: `ms-${Date.now()}`,
      title: newMilestoneTitle.trim(),
      completed: false,
      due_date: newMilestoneDue || null,
    };
    projectRepo.updateProject(selectedProject.id, {
      milestones: [...(selectedProject.milestones || []), nextMs],
    });
    setNewMilestoneTitle('');
    setNewMilestoneDue('');
    refreshAll();
  };

  const handleToggleMilestone = (msId: string) => {
    if (!selectedProject) return;
    const nextList = (selectedProject.milestones || []).map((m) =>
      m.id === msId ? { ...m, completed: !m.completed } : m
    );
    projectRepo.updateProject(selectedProject.id, { milestones: nextList });
    refreshAll();
  };

  const handleDeleteMilestone = (msId: string) => {
    if (!selectedProject) return;
    const nextList = (selectedProject.milestones || []).filter((m) => m.id !== msId);
    projectRepo.updateProject(selectedProject.id, { milestones: nextList });
    refreshAll();
  };

  return (
    <div className={styles.container}>
      <PageHeader
        eyebrow="Çalışma Alanı"
        title="Projeler & Çalışma Paketleri"
        subtitle="Projelerine görev ve alt görev ata, kurumlarla bağla ve tek tıkla Çalışma Paketi ile işe başla."
        icon={<FolderKanban size={18} />}
        actions={
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <SegmentedControl
              ariaLabel="Proje arşiv filtresi"
              value={archiveFilter}
              onChange={setArchiveFilter}
              options={[
                { value: 'active', label: `Aktif (${projects.filter((p) => !p.archived).length})` },
                { value: 'archived', label: `Arşiv (${projects.filter((p) => p.archived).length})` },
              ]}
            />
            <Button type="button" variant="primary" size="md" icon={<Plus size={14} />} onClick={handleOpenCreateModal}>
              Yeni Proje
            </Button>
          </div>
        }
      />

      <div className={styles.layout}>
        <aside className={styles.projectList}>
          {clients.length > 0 && (
            <div className={styles.clientFilterWrap}>
              <ModernSelect
                fullWidth
                size="sm"
                ariaLabel="Kuruma göre filtrele"
                value={clientFilter}
                onChange={setClientFilter}
                options={[
                  { value: '', label: `Tüm Kurumlar (${clients.length})` },
                  ...clients.map((c) => ({ value: c.id, label: c.name })),
                ]}
              />
            </div>
          )}

          {filteredProjects.length === 0 ? (
            <div className={styles.areaTitle} style={{ padding: '12px 4px', textTransform: 'none' }}>
              {archiveFilter === 'archived' ? 'Arşivlenmiş proje yok.' : 'Eşleşen aktif proje yok.'}
            </div>
          ) : (
            DEFAULT_PROJECT_AREAS.map((area) => {
              const areaProjects = filteredProjects.filter((p) => p.area === area);
              if (areaProjects.length === 0) return null;

              return (
                <div key={area} className={styles.areaGroup}>
                  <span className={styles.areaTitle}>{area}</span>
                  <div className={styles.areaList}>
                    {areaProjects.map((proj) => {
                      const isSelected = proj.id === selectedProject?.id;
                      const pTasks = allTasks.filter((t) => t.project_id === proj.id);
                      const pCompleted = pTasks.filter((t) => t.status === 'completed').length;
                      const linkedClient = proj.client_id ? clientsById[proj.client_id] : null;
                      const hasPack = Boolean(
                        localWorkspacePackRepository.getPackForProject(proj.id, proj.client_id)
                      );

                      return (
                        <div
                          key={proj.id}
                          className={`${styles.projectItem} ${isSelected ? styles.projectItemActive : ''}`}
                          onClick={() => setSelectedProjectId(proj.id)}
                        >
                          {proj.icon ? (
                            <span style={{ color: proj.color, display: 'flex' }}>
                              <DynamicIcon name={proj.icon} size={14} />
                            </span>
                          ) : (
                            <span className={styles.projectDot} style={{ backgroundColor: proj.color }} />
                          )}
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <span className={styles.projectName}>{proj.name}</span>
                            {linkedClient && (
                              <span className={styles.projectMetaSub}>
                                {linkedClient.name}
                                {hasPack ? ' · 🚀 Paket' : ''}
                              </span>
                            )}
                          </div>
                          <span className={styles.projectCountBadge}>
                            {pCompleted}/{pTasks.length}
                          </span>

                          <div className={styles.projectItemActions}>
                            <button
                              type="button"
                              className={styles.iconBtn}
                              onClick={(e) => handleToggleArchive(proj, e)}
                              title={proj.archived ? 'Arşivden çıkar' : 'Arşivle'}
                            >
                              {proj.archived ? <ArchiveRestore size={12} /> : <Archive size={12} />}
                            </button>
                            <button
                              type="button"
                              className={styles.iconBtn}
                              onClick={(e) => handleOpenEditModal(proj, e)}
                              title="Projeyi düzenle"
                            >
                              <Edit2 size={12} />
                            </button>
                            <button
                              type="button"
                              className={styles.iconBtn}
                              onClick={(e) => handleDeleteProject(proj.id, e)}
                              title="Projeyi sil"
                            >
                              <Trash2 size={12} />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })
          )}
        </aside>

        <main className={styles.projectDetail}>
          {selectedProject ? (
            <>
              <div className={styles.detailHeader}>
                <div className={styles.detailTop}>
                  <div className={styles.detailIdentity}>
                    {selectedProject.icon ? (
                      <span style={{ color: selectedProject.color, display: 'flex' }}>
                        <DynamicIcon name={selectedProject.icon} size={18} />
                      </span>
                    ) : (
                      <span className={styles.detailDot} style={{ backgroundColor: selectedProject.color }} />
                    )}
                    <h2 className={styles.detailTitle}>{selectedProject.name}</h2>
                    <Badge tone="accent">{selectedProject.area}</Badge>
                    {selectedClient && (
                      <Badge tone="neutral" icon={<Building2 size={11} />}>
                        {selectedClient.name}
                        {institutionOpenContentCount > 0 ? ` · ${institutionOpenContentCount} içerik` : ''}
                      </Badge>
                    )}
                    {projectFocusMinutes > 0 && (
                      <Badge tone="success" icon={<Timer size={11} />}>
                        {projectFocusMinutes} dk odak
                      </Badge>
                    )}
                  </div>

                  <div className={styles.detailActionsRow}>
                    {activePack && (
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        icon={<Rocket size={13} />}
                        onClick={() => void handleLaunchPack()}
                        disabled={launchingPack}
                      >
                        {launchingPack ? 'Açılıyor...' : 'İşe Başla'}
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      icon={<Package size={13} />}
                      onClick={() => setIsPackModalOpen(true)}
                    >
                      {activePack ? 'Paketi Düzenle' : 'Çalışma Paketi Bağla'}
                    </Button>
                  </div>
                </div>

                {selectedProject.description && (
                  <p className={styles.detailDesc}>{selectedProject.description}</p>
                )}

                {/* Quick Workspace Pack Status Strip */}
                {activePack && (
                  <div className={styles.workspaceBanner}>
                    <div className={styles.workspaceBannerInfo}>
                      <span className={styles.workspaceBannerTitle}>
                        <Rocket size={13} style={{ color: 'var(--accent)' }} />
                        {activePack.name}
                        {isInheritedClientPack && <Badge tone="neutral">Kurum Paketi</Badge>}
                      </span>
                      <span className={styles.workspaceBannerSub}>
                        {activePack.items.length} öğe hazır
                        {activePack.default_profile_label ? ` · ${activePack.default_profile_label}` : ''}
                        {activePack.launch_count ? ` · ${activePack.launch_count} kez başlatıldı` : ''}
                      </span>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="primary"
                      icon={<Rocket size={12} />}
                      onClick={() => void handleLaunchPack()}
                      disabled={launchingPack}
                    >
                      Tümünü Aç ({activePack.items.length})
                    </Button>
                  </div>
                )}

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                  <SegmentedControl
                    ariaLabel="Proje görünüm modu"
                    value={detailTab}
                    onChange={setDetailTab}
                    options={[
                      { value: 'list', label: `Görevler (${totalCount})` },
                      { value: 'kanban', label: 'Kanban' },
                      {
                        value: 'pack',
                        label: `Çalışma Paketi${activePack ? ` (${activePack.items.length})` : ''}`,
                      },
                      { value: 'timeline', label: 'Zaman Çizelgesi' },
                      { value: 'captures', label: 'Ekran Görüntüleri' },
                      {
                        value: 'milestones',
                        label: `Kilometre Taşları (${(selectedProject.milestones || []).length})`,
                      },
                    ]}
                  />
                </div>

                <div className={styles.progressContainer}>
                  <div className={styles.progressTextRow}>
                    <span>
                      İlerleme: {completedCount}/{totalCount} görev
                      {subtaskTotals.total > 0 ? ` · ${subtaskTotals.done}/${subtaskTotals.total} alt görev` : ''}
                    </span>
                    <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 600 }}>%{progressPercent}</span>
                  </div>
                  <div className={styles.progressBarTrack}>
                    <div
                      className={styles.progressBarFill}
                      style={{ width: `${progressPercent}%`, backgroundColor: selectedProject.color }}
                    />
                  </div>
                </div>
              </div>

              {(detailTab === 'list' || detailTab === 'kanban' || detailTab === 'timeline') && (
                <form onSubmit={handleAddProjectTask} className={styles.taskComposerCard}>
                  <div className={styles.taskAddForm}>
                    <input
                      type="text"
                      className={styles.taskAddInput}
                      placeholder={`"${selectedProject.name}" projesine yeni görev ekle (Enter)...`}
                      value={newProjectTaskTitle}
                      onChange={(e) => setNewProjectTaskTitle(e.target.value)}
                    />
                    <Button
                      type="submit"
                      variant="primary"
                      size="md"
                      disabled={!newProjectTaskTitle.trim()}
                      icon={<Plus size={13} />}
                    >
                      Görev Ekle
                    </Button>
                  </div>
                  <div className={styles.taskComposerControls}>
                    <ModernSelect
                      size="sm"
                      ariaLabel="Görev tarihi"
                      value={newTaskDateMode}
                      onChange={(v) => setNewTaskDateMode(v as typeof newTaskDateMode)}
                      options={[
                        { value: 'today', label: 'Bugün' },
                        { value: 'tomorrow', label: 'Yarın' },
                        { value: 'backlog', label: 'Havuz (Tarihsiz)' },
                        { value: 'custom', label: 'Tarih Seç...' },
                      ]}
                    />
                    {newTaskDateMode === 'custom' && (
                      <input
                        type="date"
                        className={styles.formInput}
                        style={{ width: 145, height: 30, padding: '0 8px' }}
                        value={newTaskCustomDate}
                        onChange={(e) => setNewTaskCustomDate(e.target.value)}
                      />
                    )}
                    <ModernSelect
                      size="sm"
                      ariaLabel="Görev önceliği"
                      value={newTaskPriority}
                      onChange={(v) => setNewTaskPriority(v as TaskPriority | '')}
                      options={[
                        { value: '', label: 'Öncelik: Normal' },
                        { value: 'high', label: '🔴 Yüksek' },
                        { value: 'medium', label: '🟡 Orta' },
                        { value: 'low', label: '🔵 Düşük' },
                      ]}
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      icon={<Link2 size={12} />}
                      onClick={() => {
                        setAssignQuery('');
                        setIsAssignModalOpen(true);
                      }}
                      style={{ marginLeft: 'auto' }}
                    >
                      Mevcut Görev Bağla
                    </Button>
                  </div>
                </form>
              )}

              {detailTab === 'list' && (
                <div className={styles.tasksList}>
                  {projectTasks.map((t) => {
                    const pastLocked = isPastDate(t.scheduled_date, todayStr);
                    const subtasks = t.subtasks || [];
                    const doneSub = subtasks.filter((s) => s.completed).length;
                    const isExpanded = Boolean(expandedTaskIds[t.id]);

                    return (
                      <div
                        key={t.id}
                        className={`${styles.taskCardBlock} ${t.status === 'completed' ? styles.taskRowCompleted : ''}`}
                      >
                        <div className={styles.taskCardMain}>
                          <button
                            type="button"
                            className={styles.taskCheck}
                            disabled={pastLocked}
                            title={pastLocked ? 'Geçmiş gün görevi salt okunur' : undefined}
                            onClick={() => !pastLocked && toggleTask(t.id)}
                          >
                            {t.status === 'completed' ? (
                              <CheckCircle2 size={16} color="var(--success)" />
                            ) : (
                              <Circle size={16} />
                            )}
                          </button>

                          {t.priority && (
                            <span
                              className={styles.priorityDot}
                              style={{ backgroundColor: PRIORITY_COLOR[t.priority] }}
                              title={`Öncelik: ${t.priority}`}
                            />
                          )}

                          <span className={styles.taskTitleText}>{t.title}</span>

                          <button
                            type="button"
                            className={styles.subtaskToggleBtn}
                            onClick={() =>
                              setExpandedTaskIds((prev) => ({ ...prev, [t.id]: !prev[t.id] }))
                            }
                            title="Alt görevleri aç / ekle"
                          >
                            {isExpanded ? <ChevronDown size={11} /> : <ChevronRight size={11} />}
                            <ListChecks size={11} />
                            {subtasks.length > 0 ? `${doneSub}/${subtasks.length} alt görev` : 'Alt görev'}
                          </button>

                          <span className={styles.taskDateBadge}>{t.scheduled_date || 'Havuz'}</span>

                          {!pastLocked && (
                            <>
                              <button
                                type="button"
                                className={styles.iconBtn}
                                onClick={() => void handleUnlinkTask(t)}
                                title="Projeden ayır (görev silinmez)"
                              >
                                <Unlink size={12} />
                              </button>
                              <button
                                type="button"
                                className={styles.iconBtn}
                                onClick={() => void deleteTask(t.id)}
                                title="Görevi sil"
                              >
                                <Trash2 size={12} />
                              </button>
                            </>
                          )}
                        </div>

                        {isExpanded && (
                          <div className={styles.subtaskPanel}>
                            {subtasks.map((st) => (
                              <div key={st.id} className={styles.subtaskRow}>
                                <button
                                  type="button"
                                  className={styles.taskCheck}
                                  disabled={pastLocked}
                                  onClick={() => !pastLocked && void handleToggleSubtask(t, st.id)}
                                >
                                  {st.completed ? (
                                    <CheckCircle2 size={14} color="var(--success)" />
                                  ) : (
                                    <Circle size={14} />
                                  )}
                                </button>
                                <span
                                  style={{ flex: 1 }}
                                  className={st.completed ? styles.subtaskTitleDone : undefined}
                                >
                                  {st.title}
                                </span>
                                {!pastLocked && (
                                  <button
                                    type="button"
                                    className={styles.iconBtn}
                                    onClick={() => void handleDeleteSubtask(t, st.id)}
                                    title="Alt görevi sil"
                                  >
                                    <Trash2 size={11} />
                                  </button>
                                )}
                              </div>
                            ))}

                            {!pastLocked && (
                              <div className={styles.subtaskAddRow}>
                                <input
                                  type="text"
                                  className={styles.subtaskInput}
                                  placeholder="Yeni alt görev ekle (Enter)..."
                                  value={subtaskDrafts[t.id] || ''}
                                  onChange={(e) =>
                                    setSubtaskDrafts((prev) => ({ ...prev, [t.id]: e.target.value }))
                                  }
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      void handleAddSubtask(t);
                                    }
                                  }}
                                />
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="secondary"
                                  icon={<Plus size={12} />}
                                  disabled={!(subtaskDrafts[t.id] || '').trim()}
                                  onClick={() => void handleAddSubtask(t)}
                                >
                                  Ekle
                                </Button>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                  {projectTasks.length === 0 && (
                    <EmptyState
                      icon={<FolderKanban size={18} />}
                      title="Bu projede henüz görev yok"
                      description="Yukarıdan yeni görev ekleyebilir veya mevcut günlük görevlerinden birini bu projeye bağlayabilirsin."
                    />
                  )}
                </div>
              )}

              {detailTab === 'kanban' && (
                <div className={styles.kanbanGrid}>
                  {BOARD_COLUMNS.map((col) => {
                    const colTasks = projectTasks.filter((t) => {
                      const stage: TaskBoardStage =
                        t.board_stage || (t.status === 'completed' ? 'done' : 'todo');
                      return stage === col.id;
                    });
                    return (
                      <div
                        key={col.id}
                        className={styles.kanbanCol}
                        onDragOver={(e) => {
                          e.preventDefault();
                          e.dataTransfer.dropEffect = 'move';
                        }}
                        onDrop={async (e) => {
                          e.preventDefault();
                          const taskId = e.dataTransfer.getData('text/kanban-task-id');
                          if (taskId) {
                            await handleMoveStage(taskId, col.id);
                          }
                        }}
                      >
                        <div className={styles.kanbanColHeader}>
                          <span>{col.label}</span>
                          <Badge tone="neutral">{colTasks.length}</Badge>
                        </div>

                        {colTasks.map((t) => {
                          const pastLocked = isPastDate(t.scheduled_date, todayStr);
                          const subLen = t.subtasks?.length || 0;
                          const subDone = t.subtasks?.filter((s) => s.completed).length || 0;
                          return (
                            <div
                              key={t.id}
                              draggable={!pastLocked}
                              onDragStart={(e) => {
                                if (pastLocked) return;
                                e.dataTransfer.setData('text/kanban-task-id', t.id);
                                e.dataTransfer.effectAllowed = 'move';
                              }}
                              className={styles.kanbanCard}
                            >
                              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                {t.priority && (
                                  <span
                                    className={styles.priorityDot}
                                    style={{ backgroundColor: PRIORITY_COLOR[t.priority] }}
                                  />
                                )}
                                <span className={styles.kanbanCardTitle}>{t.title}</span>
                              </div>
                              {subLen > 0 && (
                                <span className={styles.taskDateBadge}>
                                  ✓ {subDone}/{subLen} alt görev
                                </span>
                              )}
                              <div className={styles.kanbanCardFooter}>
                                <span className={styles.taskDateBadge}>
                                  {t.scheduled_date || 'Havuz'}
                                </span>
                                <ModernSelect
                                  size="sm"
                                  disabled={pastLocked}
                                  ariaLabel="Aşama değiştir"
                                  value={t.board_stage || (t.status === 'completed' ? 'done' : 'todo')}
                                  onChange={(val) => handleMoveStage(t.id, val as TaskBoardStage)}
                                  options={[
                                    { value: 'todo', label: 'Yapılacak' },
                                    { value: 'in_progress', label: 'Devam Ediyor' },
                                    { value: 'on_hold', label: 'Beklemede' },
                                    { value: 'done', label: 'Tamamlandı' },
                                  ]}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })}
                </div>
              )}

              {detailTab === 'pack' && (
                <div className={styles.milestoneCard}>
                  {!activePack ? (
                    <EmptyState
                      icon={<Rocket size={20} />}
                      title="Henüz Çalışma Paketi bağlanmadı"
                      description="Bu projenin web portallarını (özel Chrome oturumuyla), yerel klasörünü, Excel dosyalarını ve Dali notunu bir pakette topla; tek tıkla hepsini aynı anda aç."
                      action={
                        <Button
                          type="button"
                          variant="primary"
                          icon={<Plus size={14} />}
                          onClick={() => setIsPackModalOpen(true)}
                        >
                          Çalışma Paketi Oluştur
                        </Button>
                      }
                    />
                  ) : (
                    <>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
                        <div>
                          <strong style={{ fontSize: 13 }}>{activePack.name}</strong>
                          <div className={styles.detailDesc}>
                            {activePack.default_profile_label ? (
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                                <Compass size={12} /> {activePack.default_profile_label}
                              </span>
                            ) : (
                              'Varsayılan sistem tarayıcısı'
                            )}
                          </div>
                        </div>
                        <div style={{ display: 'flex', gap: 8 }}>
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            icon={<Edit2 size={12} />}
                            onClick={() => setIsPackModalOpen(true)}
                          >
                            Paketi Düzenle
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="primary"
                            icon={<Rocket size={13} />}
                            onClick={() => void handleLaunchPack()}
                            disabled={launchingPack}
                          >
                            İşe Başla ({activePack.items.length} öğe)
                          </Button>
                        </div>
                      </div>

                      <div className={styles.packItemsGrid}>
                        {activePack.items.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            className={styles.packItemCard}
                            style={item.enabled === false ? { opacity: 0.45 } : undefined}
                            onClick={() => void launchSingleWorkspaceItem(activePack, item)}
                            title="Sadece bu öğeyi aç"
                          >
                            {item.kind === 'url' && <Globe size={16} style={{ color: 'var(--accent)', flexShrink: 0 }} />}
                            {item.kind === 'app' && <AppWindow size={16} style={{ color: '#a78bfa', flexShrink: 0 }} />}
                            {item.kind === 'folder' && <FolderOpen size={16} style={{ color: '#f59e0b', flexShrink: 0 }} />}
                            {item.kind === 'file' && <FileSpreadsheet size={16} style={{ color: '#10b981', flexShrink: 0 }} />}
                            {item.kind === 'pc_note' && <NotebookPen size={16} style={{ color: '#fb923c', flexShrink: 0 }} />}
                            {item.kind === 'dali_note' && <FileText size={16} style={{ color: '#38bdf8', flexShrink: 0 }} />}
                            {item.kind === 'dali_tab' && <LayoutGrid size={16} style={{ color: '#f472b6', flexShrink: 0 }} />}
                            {item.kind === 'command' && <Terminal size={16} style={{ color: 'var(--text-secondary)', flexShrink: 0 }} />}
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div className={styles.projectName}>{item.label}</div>
                              <div className={styles.projectMetaSub}>
                                {item.kind === 'dali_note' ? 'Dali Notu' : item.kind === 'dali_tab' ? `Dali Ekranı` : item.target}
                              </div>
                            </div>
                            <ExternalLink size={12} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              )}

              {detailTab === 'timeline' && (
                <ProjectTimelineView
                  tasks={projectTasks}
                  milestones={selectedProject.milestones || []}
                  todayStr={todayStr}
                  projectColor={selectedProject.color}
                  onUpdateTaskDate={(taskId, newDate) => updateTask(taskId, { scheduled_date: newDate })}
                  onToggleTask={(taskId) => toggleTask(taskId)}
                />
              )}

              {detailTab === 'captures' && (
                <CapturesView embeddedProjectId={selectedProject.id} />
              )}

              {detailTab === 'milestones' && (
                <div className={styles.milestoneCard}>
                  <form className={styles.milestoneForm} onSubmit={handleAddMilestone}>
                    <input
                      type="text"
                      className={styles.taskAddInput}
                      placeholder="Yeni kilometre taşı hedefi..."
                      value={newMilestoneTitle}
                      onChange={(e) => setNewMilestoneTitle(e.target.value)}
                    />
                    <input
                      type="date"
                      className={styles.formInput}
                      style={{ width: 150 }}
                      value={newMilestoneDue}
                      onChange={(e) => setNewMilestoneDue(e.target.value)}
                      aria-label="Kilometre taşı hedef tarihi"
                    />
                    <Button type="submit" variant="primary" size="md" icon={<Milestone size={14} />}>
                      Ekle
                    </Button>
                  </form>

                  {(selectedProject.milestones || []).length === 0 ? (
                    <EmptyState
                      icon={<Milestone size={18} />}
                      title="Henüz kilometre taşı eklenmedi"
                      description="Büyük hedefleri teslimat adımlarına bölerek proje ritmini takip et."
                    />
                  ) : (
                    <div className={styles.tasksList}>
                      {(selectedProject.milestones || []).map((ms) => (
                        <div key={ms.id} className={styles.milestoneRow}>
                          <button
                            type="button"
                            className={styles.taskCheck}
                            onClick={() => handleToggleMilestone(ms.id)}
                          >
                            {ms.completed ? (
                              <CheckCircle2 size={16} color="var(--success)" />
                            ) : (
                              <Circle size={16} />
                            )}
                          </button>
                          <span
                            className={styles.taskTitleText}
                            style={
                              ms.completed
                                ? { textDecoration: 'line-through', color: 'var(--text-muted)' }
                                : undefined
                            }
                          >
                            {ms.title}
                          </span>
                          {ms.due_date && <span className={styles.taskDateBadge}>{ms.due_date}</span>}
                          <button
                            type="button"
                            className={styles.iconBtn}
                            onClick={() => handleDeleteMilestone(ms.id)}
                            title="Sil"
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className={styles.linkedPanel}>
                    <span className={styles.linkedTitle}>
                      <FileText size={13} style={{ verticalAlign: 'middle', marginRight: 6 }} />
                      Projeye Bağlı Notlar ({projectNotes.length})
                    </span>
                    {projectNotes.length === 0 ? (
                      <span className={styles.detailDesc}>
                        Notlar sekmesinden bir notu bu projeye bağlayabilirsiniz.
                      </span>
                    ) : (
                      projectNotes.map((n) => (
                        <div key={n.id} className={styles.milestoneRow}>
                          <span className={styles.taskTitleText}>{n.title || 'Başlıksız Not'}</span>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <span className={styles.taskDateBadge}>{n.dateStr}</span>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              onClick={() =>
                                window.dispatchEvent(
                                  new CustomEvent('dali:open-note', { detail: { noteId: n.id } })
                                )
                              }
                            >
                              Aç
                            </Button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </>
          ) : (
            <EmptyState
              icon={<FolderKanban size={20} />}
              title="Proje Seçilmedi"
              description="Soldan bir proje seç veya yeni bir proje oluştur."
            />
          )}
        </main>
      </div>

      {/* Create / Edit Project Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingProject ? 'Projeyi Düzenle' : 'Yeni Proje Oluştur'}
        size="md"
        footer={
          <>
            <Button type="button" variant="secondary" onClick={() => setIsModalOpen(false)}>
              Vazgeç
            </Button>
            <Button type="submit" form="project-editor-form" variant="primary" disabled={!formName.trim()}>
              {editingProject ? 'Kaydet' : 'Oluştur'}
            </Button>
          </>
        }
      >
        <form
          id="project-editor-form"
          onSubmit={handleSaveProject}
          style={{ display: 'flex', flexDirection: 'column', gap: 14 }}
        >
          <div className={styles.formGroup}>
            <label className={styles.formLabel}>Proje Adı *</label>
            <input
              type="text"
              autoFocus
              required
              className={styles.formInput}
              placeholder="Örn: Yeni Web Sitesi, Mali Raporlama..."
              value={formName}
              onChange={(e) => setFormName(e.target.value)}
            />
          </div>

          <div className={styles.formRow}>
            <div className={styles.formGroup} style={{ flex: 1 }}>
              <label className={styles.formLabel}>Odak Alanı</label>
              <ModernSelect
                fullWidth
                ariaLabel="Odak Alanı"
                value={formArea}
                onChange={(val) => setFormArea(val as Project['area'])}
                options={DEFAULT_PROJECT_AREAS.map((a) => ({ value: a, label: a }))}
              />
            </div>

            <div className={styles.formGroup} style={{ flex: 1 }}>
              <label className={styles.formLabel}>Bağlı Kurum</label>
              <ModernSelect
                fullWidth
                ariaLabel="Bağlı Kurum"
                value={formClientId || ''}
                onChange={(val) => setFormClientId(val || null)}
                options={[
                  { value: '', label: 'Bağlı kurum yok' },
                  ...clients.map((c) => ({ value: c.id, label: c.name })),
                ]}
              />
            </div>
          </div>

          <div className={styles.formRow}>
            <div className={styles.formGroup} style={{ flex: 1 }}>
              <label className={styles.formLabel}>İkon & Renk</label>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <ModernIconPicker value={formIcon} onChange={setFormIcon} />
                <div className={styles.colorPalette}>
                  {DEFAULT_PROJECT_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      className={`${styles.colorBtn} ${formColor === c ? styles.colorBtnActive : ''}`}
                      style={{ backgroundColor: c }}
                      onClick={() => setFormColor(c)}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className={styles.formGroup}>
            <label className={styles.formLabel}>Açıklama (Opsiyonel)</label>
            <textarea
              className={styles.formTextarea}
              rows={2}
              placeholder="Projenin amacı veya kapsamı..."
              value={formDesc}
              onChange={(e) => setFormDesc(e.target.value)}
            />
          </div>
        </form>
      </Modal>

      {/* Assign Existing Task Modal */}
      <Modal
        isOpen={isAssignModalOpen}
        onClose={() => setIsAssignModalOpen(false)}
        title={`"${selectedProject?.name || ''}" Projesine Mevcut Görev Bağla`}
        size="md"
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
            <Search size={14} style={{ position: 'absolute', left: 10, color: 'var(--text-muted)' }} />
            <input
              type="text"
              className={styles.formInput}
              style={{ paddingLeft: 32 }}
              placeholder="Günlük veya havuz görevlerinde ara..."
              value={assignQuery}
              onChange={(e) => setAssignQuery(e.target.value)}
              autoFocus
            />
          </div>

          {assignableTasks.length === 0 ? (
            <EmptyState
              icon={<Link2 size={18} />}
              title="Bağlanabilecek uygun görev bulunamadı"
              description="Yeni görev eklemek için proje ekranındaki görev kutusunu kullanabilirsin."
            />
          ) : (
            <div className={styles.assignModalList}>
              {assignableTasks.map((task) => {
                const currentProj = task.project_id
                  ? projects.find((p) => p.id === task.project_id)
                  : null;
                return (
                  <div key={task.id} className={styles.assignTaskRow}>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div className={styles.projectName}>{task.title}</div>
                      <div className={styles.projectMetaSub}>
                        {task.scheduled_date || 'Havuz'}
                        {currentProj ? ` · Şu an: ${currentProj.name}` : ' · Projesiz'}
                      </div>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="primary"
                      icon={<Plus size={12} />}
                      onClick={() => void handleAssignExistingTask(task)}
                    >
                      Bağla
                    </Button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </Modal>

      {/* Workspace Pack Modal */}
      {selectedProject && (
        <WorkspacePackModal
          isOpen={isPackModalOpen}
          onClose={() => setIsPackModalOpen(false)}
          existingPack={isInheritedClientPack ? null : activePack}
          defaultName={selectedProject.name}
          projectId={selectedProject.id}
          clientId={selectedProject.client_id || null}
          onSaved={(saved) => {
            setPacksVersion((v) => v + 1);
            setFeedback(`"${saved.name}" kaydedildi.`);
          }}
          onDeleted={() => {
            setPacksVersion((v) => v + 1);
            setFeedback('Çalışma paketi silindi.');
          }}
          onFeedback={setFeedback}
        />
      )}
    </div>
  );
};
