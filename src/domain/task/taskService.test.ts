import { describe, it, expect, beforeEach } from 'vitest';
import { TaskService } from './taskService';
import { LocalTaskRepository, LocalTaskEventRepository } from '../../repositories/localRepository';

describe('TaskService & Past-Day Read-Only Rules', () => {
  let taskRepo: LocalTaskRepository;
  let eventRepo: LocalTaskEventRepository;
  let taskService: TaskService;
  const today = '2026-11-12';
  const yesterday = '2026-11-11';
  const tomorrow = '2026-11-13';

  beforeEach(() => {
    localStorage.clear();
    taskRepo = new LocalTaskRepository();
    eventRepo = new LocalTaskEventRepository();
    taskService = new TaskService(taskRepo, eventRepo);
  });

  it('allows creating tasks for today and future days', async () => {
    const taskToday = await taskService.createTask(
      { title: 'Write unit tests', scheduled_date: today },
      today
    );
    expect(taskToday.id).toBeDefined();
    expect(taskToday.title).toBe('Write unit tests');
    expect(taskToday.status).toBe('open');

    const taskFuture = await taskService.createTask(
      { title: 'Future plan', scheduled_date: tomorrow },
      today
    );
    expect(taskFuture.id).toBeDefined();
  });

  it('rejects creating tasks for past days', async () => {
    await expect(
      taskService.createTask(
        { title: 'Past task', scheduled_date: yesterday },
        today
      )
    ).rejects.toThrow('Past days are read-only');
  });

  it('allows toggling task status for today', async () => {
    const task = await taskService.createTask(
      { title: 'Finish MVP', scheduled_date: today },
      today
    );

    const completed = await taskService.toggleTaskStatus(task.id, today);
    expect(completed.status).toBe('completed');
    expect(completed.completed_at).toBeTruthy();

    const reopened = await taskService.toggleTaskStatus(task.id, today);
    expect(reopened.status).toBe('open');
    expect(reopened.completed_at).toBeNull();
  });

  it('rejects modifying task status in past days', async () => {
    // Create task in past using raw repo (simulating old data)
    const oldTask = await taskRepo.create({
      id: 'old-1',
      title: 'Old task',
      scheduled_date: yesterday,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });

    await expect(taskService.toggleTaskStatus(oldTask.id, today)).rejects.toThrow(
      'Past days are read-only'
    );
  });

  it('rejects updating and deleting tasks in past days', async () => {
    const oldTask = await taskRepo.create({
      id: 'old-2',
      title: 'Untouchable task',
      scheduled_date: yesterday,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });

    await expect(
      taskService.updateTask(oldTask.id, { title: 'New title' }, today)
    ).rejects.toThrow('Past days are read-only');

    await expect(taskService.deleteTask(oldTask.id, today)).rejects.toThrow(
      'Past days are read-only'
    );
  });

  it('preserves task title and existing properties when updating subtasks', async () => {
    const task = await taskService.createTask(
      { title: 'Ana Başlık Görevi', scheduled_date: today },
      today
    );

    const updated = await taskService.updateTask(
      task.id,
      {
        subtasks: [
          { id: 'sub-1', title: 'Alt Adım 1', completed: false },
          { id: 'sub-2', title: 'Alt Adım 2', completed: true },
        ],
      },
      today
    );

    expect(updated.title).toBe('Ana Başlık Görevi');
    expect(updated.subtasks?.length).toBe(2);

    const fetched = await taskRepo.findById(task.id);
    expect(fetched?.title).toBe('Ana Başlık Görevi');
    expect(fetched?.subtasks?.length).toBe(2);
  });

  it('supports unscheduled Backlog tasks (scheduled_date: null) without rolling them over', async () => {
    const backlogTask = await taskService.createTask(
      { title: 'Daha sonra planla', scheduled_date: null, estimated_minutes: 30 },
      today
    );
    expect(backlogTask.scheduled_date).toBeNull();
    expect(backlogTask.estimated_minutes).toBe(30);

    const backlogList = await taskRepo.findBacklog();
    expect(backlogList).toHaveLength(1);
    expect(backlogList[0].id).toBe(backlogTask.id);

    const strandedBeforeToday = await taskRepo.findOpenTasksBeforeDate(today);
    expect(strandedBeforeToday).toHaveLength(0);

    const movedToToday = await taskService.moveTask(backlogTask.id, today, today);
    expect(movedToToday.scheduled_date).toBe(today);
    expect(await taskRepo.findBacklog()).toHaveLength(0);
  });

  it('supports bulk complete, bulk move and bulk delete operations', async () => {
    const t1 = await taskService.createTask({ title: 'A', scheduled_date: today }, today);
    const t2 = await taskService.createTask({ title: 'B', scheduled_date: today }, today);
    const t3 = await taskService.createTask({ title: 'C', scheduled_date: today }, today);

    await taskService.bulkComplete([t1.id, t2.id], today);
    expect((await taskRepo.findById(t1.id))?.status).toBe('completed');
    expect((await taskRepo.findById(t2.id))?.status).toBe('completed');

    await taskService.bulkMoveToDate([t3.id], tomorrow, today);
    expect((await taskRepo.findById(t3.id))?.scheduled_date).toBe(tomorrow);

    await taskService.bulkDelete([t1.id, t2.id], today);
    expect(await taskRepo.findById(t1.id)).toBeNull();
    expect(await taskRepo.findById(t2.id)).toBeNull();
  });

  it('preserves subtasks when moving a task to another future date', async () => {
    const task = await taskService.createTask(
      {
        title: 'Taşınacak Görev',
        scheduled_date: today,
        subtasks: [
          { id: 's1', title: 'Alt 1', completed: false },
          { id: 's2', title: 'Alt 2', completed: true },
        ],
      },
      today
    );

    const moved = await taskService.moveTask(task.id, '2027-04-10', today);
    expect(moved.scheduled_date).toBe('2027-04-10');
    expect(moved.subtasks).toHaveLength(2);
    expect(moved.subtasks?.[0]).toMatchObject({ title: 'Alt 1', completed: false });
    expect(moved.subtasks?.[1]).toMatchObject({ title: 'Alt 2', completed: true });
  });
});
