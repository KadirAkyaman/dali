import React, { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  Briefcase,
  CheckCircle2,
  Circle,
  Edit2,
  FileText,
  FolderKanban,
  Milestone,
  Plus,
  Timer,
  Trash2,
} from 'lucide-react';
import {
  DEFAULT_PROJECT_AREAS,
  DEFAULT_PROJECT_COLORS,
  Project,
  ProjectMilestone,
} from '../../types/project';
import { TaskBoardStage } from '../../types/task';
import { DaliNote } from '../../types/note';
import { LocalProjectRepository } from '../../repositories/localProjectRepository';
import { localClientRepository } from '../../repositories/localClientRepository';
import { localFocusRepository } from '../../repositories/localFocusRepository';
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

export const ProjectsView: React.FC = () => {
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
  const [archiveFilter, setArchiveFilter] = useState<'active' | 'archived'>('active');
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [detailTab, setDetailTab] = useState<'list' | 'kanban' | 'timeline' | 'captures' | 'milestones'>('list');

  // Form modal states
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [formName, setFormName] = useState('');
  const [formArea, setFormArea] = useState<Project['area']>('İş');
  const [formColor, setFormColor] = useState<string>(DEFAULT_PROJECT_COLORS[0]);
  const [formIcon, setFormIcon] = useState<string>('');
  const [formClientId, setFormClientId] = useState<string | null>(null);
  const [formDesc, setFormDesc] = useState('');

  // Inline add task & milestone
  const [newProjectTaskTitle, setNewProjectTaskTitle] = useState('');
  const [newMilestoneTitle, setNewMilestoneTitle] = useState('');
  const [newMilestoneDue, setNewMilestoneDue] = useState('');

  const clients = useMemo(() => localClientRepository.getClients(), []);
  const clientsById = useMemo(() => {
    const map: Record<string, string> = {};
    for (const c of clients) map[c.id] = c.name;
    return map;
  }, [clients]);

  const refreshProjects = () => {
    const list = projectRepo.getProjects();
    setProjects(list);
    refreshContextProjects();
    if (!selectedProjectId && list.length > 0) {
      const firstActive = list.find((p) => !p.archived) || list[0];
      setSelectedProjectId(firstActive.id);
    }
  };

  useEffect(() => {
    refreshProjects();
    const syncHandler = () => refreshProjects();
    window.addEventListener('dali:storage-synced', syncHandler);
    return () => window.removeEventListener('dali:storage-synced', syncHandler);
  }, []);

  const filteredProjects = useMemo(
    () => projects.filter((p) => (archiveFilter === 'archived' ? Boolean(p.archived) : !p.archived)),
    [projects, archiveFilter]
  );

  const selectedProject =
    filteredProjects.find((p) => p.id === selectedProjectId) || filteredProjects[0] || null;

  const projectTasks = useMemo(
    () => (selectedProject ? allTasks.filter((t) => t.project_id === selectedProject.id) : []),
    [allTasks, selectedProject]
  );

  const completedCount = projectTasks.filter((t) => t.status === 'completed').length;
  const totalCount = projectTasks.length;
  const progressPercent = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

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
  }, [selectedProject]);

  const handleOpenCreateModal = () => {
    setEditingProject(null);
    setFormName('');
    setFormArea('İş');
    setFormColor(DEFAULT_PROJECT_COLORS[0]);
    setFormIcon('');
    setFormClientId(null);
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

    refreshProjects();
    setIsModalOpen(false);
  };

  const handleToggleArchive = (proj: Project, e: React.MouseEvent) => {
    e.stopPropagation();
    projectRepo.updateProject(proj.id, { archived: !proj.archived });
    refreshProjects();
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
      const list = projectRepo.getProjects();
      setProjects(list);
      refreshContextProjects();
      if (selectedProjectId === id) {
        setSelectedProjectId(list[0]?.id || null);
      }
    }
  };

  const handleAddProjectTask = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newProjectTaskTitle.trim();
    if (!trimmed || !selectedProject) return;

    await addTask({
      title: trimmed,
      scheduled_date: todayStr,
      project_id: selectedProject.id,
      board_stage: 'todo',
    });

    setNewProjectTaskTitle('');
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
    refreshProjects();
  };

  const handleToggleMilestone = (msId: string) => {
    if (!selectedProject) return;
    const nextList = (selectedProject.milestones || []).map((m) =>
      m.id === msId ? { ...m, completed: !m.completed } : m
    );
    projectRepo.updateProject(selectedProject.id, { milestones: nextList });
    refreshProjects();
  };

  const handleDeleteMilestone = (msId: string) => {
    if (!selectedProject) return;
    const nextList = (selectedProject.milestones || []).filter((m) => m.id !== msId);
    projectRepo.updateProject(selectedProject.id, { milestones: nextList });
    refreshProjects();
  };

  return (
    <div className={styles.container}>
      <PageHeader
        eyebrow="Çalışma Alanı"
        title="Projeler & Odak Alanları"
        subtitle="Liste, Kanban panosu ve kilometre taşlarıyla projelerini baştan sona yönet."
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
          {filteredProjects.length === 0 ? (
            <div className={styles.areaTitle} style={{ padding: '12px 4px', textTransform: 'none' }}>
              {archiveFilter === 'archived' ? 'Arşivlenmiş proje yok.' : 'Henüz aktif proje yok.'}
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
                          <span className={styles.projectName}>{proj.name}</span>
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
                    {selectedProject.client_id && clientsById[selectedProject.client_id] && (
                      <Badge tone="neutral" icon={<Briefcase size={11} />}>
                        {clientsById[selectedProject.client_id]}
                      </Badge>
                    )}
                    {projectFocusMinutes > 0 && (
                      <Badge tone="success" icon={<Timer size={11} />}>
                        {projectFocusMinutes} dk odak
                      </Badge>
                    )}
                  </div>

                  <SegmentedControl
                    ariaLabel="Proje görünüm modu"
                    value={detailTab}
                    onChange={setDetailTab}
                    options={[
                      { value: 'list', label: 'Liste' },
                      { value: 'kanban', label: 'Kanban' },
                      { value: 'timeline', label: 'Zaman Çizelgesi' },
                      { value: 'captures', label: 'Ekran Görüntüleri' },
                      {
                        value: 'milestones',
                        label: `Kilometre Taşları (${(selectedProject.milestones || []).length})`,
                      },
                    ]}
                  />
                </div>

                {selectedProject.description && (
                  <p className={styles.detailDesc}>{selectedProject.description}</p>
                )}

                <div className={styles.progressContainer}>
                  <div className={styles.progressTextRow}>
                    <span>
                      Görev İlerlemesi ({completedCount} / {totalCount} tamamlandı)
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

              {detailTab !== 'milestones' && detailTab !== 'captures' && (
                <form onSubmit={handleAddProjectTask} className={styles.taskAddForm}>
                  <input
                    type="text"
                    className={styles.taskAddInput}
                    placeholder={`"${selectedProject.name}" projesine görev ekle (Enter)...`}
                    value={newProjectTaskTitle}
                    onChange={(e) => setNewProjectTaskTitle(e.target.value)}
                  />
                  <Button type="submit" variant="primary" size="md" disabled={!newProjectTaskTitle.trim()} icon={<Plus size={13} />}>
                    Ekle
                  </Button>
                </form>
              )}

              {detailTab === 'list' && (
                <div className={styles.tasksList}>
                  {projectTasks.map((t) => {
                    const pastLocked = isPastDate(t.scheduled_date, todayStr);
                    return (
                      <div
                        key={t.id}
                        className={`${styles.taskRow} ${t.status === 'completed' ? styles.taskRowCompleted : ''}`}
                      >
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
                        <span className={styles.taskTitleText}>{t.title}</span>
                        <span className={styles.taskDateBadge}>
                          {t.scheduled_date || 'Havuz'}
                        </span>
                        {!pastLocked && (
                          <button
                            type="button"
                            className={styles.iconBtn}
                            onClick={() => deleteTask(t.id)}
                            title="Görevi sil"
                          >
                            <Trash2 size={12} />
                          </button>
                        )}
                      </div>
                    );
                  })}
                  {projectTasks.length === 0 && (
                    <EmptyState
                      icon={<FolderKanban size={18} />}
                      title="Bu projede henüz görev yok"
                      description="Yukarıdaki kutudan projeye doğrudan görev ekleyebilirsin."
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
                              <span className={styles.kanbanCardTitle}>{t.title}</span>
                              <div className={styles.kanbanCardFooter}>
                                <span className={styles.taskDateBadge}>
                                  {t.scheduled_date || 'Havuz'}
                                </span>
                                <select
                                  className={styles.stageSelect}
                                  disabled={pastLocked}
                                  value={t.board_stage || (t.status === 'completed' ? 'done' : 'todo')}
                                  onChange={(e) => handleMoveStage(t.id, e.target.value as TaskBoardStage)}
                                  aria-label="Aşama değiştir"
                                >
                                  <option value="todo">Yapılacak</option>
                                  <option value="in_progress">Devam Ediyor</option>
                                  <option value="on_hold">Beklemede</option>
                                  <option value="done">Tamamlandı</option>
                                </select>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })}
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
                            style={ms.completed ? { textDecoration: 'line-through', color: 'var(--text-muted)' } : undefined}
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
                      <span className={styles.detailDesc}>Notlar sekmesinden bir notu bu projeye bağlayabilirsiniz.</span>
                    ) : (
                      projectNotes.map((n) => (
                        <div key={n.id} className={styles.milestoneRow}>
                          <span className={styles.taskTitleText}>{n.title || 'Başlıksız Not'}</span>
                          <span className={styles.taskDateBadge}>{n.dateStr}</span>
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
        <form id="project-editor-form" onSubmit={handleSaveProject} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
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
              <select
                className={styles.formSelect}
                value={formArea}
                onChange={(e) => setFormArea(e.target.value as Project['area'])}
              >
                {DEFAULT_PROJECT_AREAS.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
            </div>

            <div className={styles.formGroup} style={{ flex: 1 }}>
              <label className={styles.formLabel}>Bağlı Kurum / Müşteri</label>
              <select
                className={styles.formSelect}
                value={formClientId || ''}
                onChange={(e) => setFormClientId(e.target.value || null)}
              >
                <option value="">Bağlı müşteri yok</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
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
    </div>
  );
};
