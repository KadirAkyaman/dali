import { Task, TaskEvent, CreateTaskDTO } from '../types/task';
import { DEFAULT_FINANCE_SETTINGS, FinanceSettings } from '../types/finance';
import {
  AppSettings,
  DEFAULT_AI_SETTINGS,
  DEFAULT_APP_SETTINGS,
  DEFAULT_ENABLED_MODULES,
} from '../types/settings';
import { RecurrenceRule, CreateRecurrenceRuleDTO } from '../types/recurrence';
import { persistCollection } from '../services/storageBridge';
import {
  ITaskRepository,
  ITaskEventRepository,
  ISettingsRepository,
  IRecurrenceRepository,
} from './interfaces';

const STORAGE_KEYS = {
  TASKS: 'dali_tasks',
  EVENTS: 'dali_task_events',
  SETTINGS: 'dali_settings',
  RECURRENCE: 'dali_recurrence_rules',
};

export class LocalTaskRepository implements ITaskRepository {
  private getTasks(): Task[] {
    try {
      const data = localStorage.getItem(STORAGE_KEYS.TASKS);
      const parsed: Task[] = data ? JSON.parse(data) : [];
      return parsed.map((t) => ({
        ...t,
        title: t.title && t.title !== 'undefined' ? t.title : 'Görev',
      }));
    } catch {
      return [];
    }
  }

  private saveTasks(tasks: Task[]): void {
    persistCollection('dali_tasks', tasks);
  }

  async findAll(): Promise<Task[]> {
    return this.getTasks().sort((a, b) => {
      const dateCompare = (a.scheduled_date || '9999-99-99').localeCompare(
        b.scheduled_date || '9999-99-99'
      );
      if (dateCompare !== 0) return dateCompare;
      if (a.sort_order !== b.sort_order) return a.sort_order - b.sort_order;
      return a.created_at.localeCompare(b.created_at);
    });
  }

  async findBacklog(): Promise<Task[]> {
    return this.getTasks()
      .filter((t) => !t.scheduled_date)
      .sort((a, b) => {
        if (a.status !== b.status) return a.status === 'completed' ? 1 : -1;
        if (a.sort_order !== b.sort_order) return a.sort_order - b.sort_order;
        return a.created_at.localeCompare(b.created_at);
      });
  }

  async findById(id: string): Promise<Task | null> {
    const tasks = this.getTasks();
    return tasks.find((t) => t.id === id) || null;
  }

  async findByRecurrenceRuleAndDate(ruleId: string, date: string): Promise<Task | null> {
    const tasks = this.getTasks();
    return (
      tasks.find((t) => t.recurrence_rule_id === ruleId && t.scheduled_date === date) || null
    );
  }

  async findByDate(date: string): Promise<Task[]> {
    const tasks = this.getTasks();
    return tasks
      .filter((t) => t.scheduled_date === date)
      .sort((a, b) => {
        // First sort by sort_order
        if (a.sort_order !== b.sort_order) {
          return a.sort_order - b.sort_order;
        }
        // Then by created_at
        return a.created_at.localeCompare(b.created_at);
      });
  }

  async findOpenTasksBeforeDate(date: string): Promise<Task[]> {
    const tasks = this.getTasks();
    return tasks.filter(
      (t) => t.status === 'open' && Boolean(t.scheduled_date) && (t.scheduled_date as string) < date
    );
  }

  async findAllCompleted(): Promise<Task[]> {
    const tasks = this.getTasks();
    return tasks
      .filter((t) => t.status === 'completed')
      .sort((a, b) => (b.completed_at || '').localeCompare(a.completed_at || ''));
  }

  async create(taskData: CreateTaskDTO & { id: string; created_at: string; updated_at: string }): Promise<Task> {
    const tasks = this.getTasks();
    const newTask: Task = {
      id: taskData.id,
      title: taskData.title,
      notes: taskData.notes || null,
      scheduled_date: taskData.scheduled_date ?? null,
      status: 'open',
      sort_order: taskData.sort_order ?? tasks.filter((t) => t.scheduled_date === (taskData.scheduled_date ?? null)).length,
      created_at: taskData.created_at,
      updated_at: taskData.updated_at,
      completed_at: null,
      source_task_id: null,
      rollover_count: 0,
      reminder_at: taskData.reminder_at || null,
      remind_before_minutes: taskData.remind_before_minutes ?? 0,
      recurrence_rule_id: taskData.recurrence_rule_id || null,
      icon: taskData.icon || null,
      priority: taskData.priority || null,
      project_id: taskData.project_id || null,
      estimated_minutes: taskData.estimated_minutes ?? null,
      actual_minutes: 0,
      board_stage: taskData.board_stage ?? 'todo',
      subtasks: taskData.subtasks || [],
      source_routine_id: taskData.source_routine_id ?? null,
    };
    tasks.push(newTask);
    this.saveTasks(tasks);
    return newTask;
  }

  async update(id: string, updates: Partial<Task>): Promise<Task> {
    const tasks = this.getTasks();
    const index = tasks.findIndex((t) => t.id === id);
    if (index === -1) {
      throw new Error(`Task with id ${id} not found`);
    }

    const cleanUpdates = Object.fromEntries(
      Object.entries(updates).filter(([_, v]) => v !== undefined)
    );

    const updatedTask: Task = {
      ...tasks[index],
      ...cleanUpdates,
      updated_at: new Date().toISOString(),
    };
    tasks[index] = updatedTask;
    this.saveTasks(tasks);
    return updatedTask;
  }

  async delete(id: string): Promise<boolean> {
    const tasks = this.getTasks();
    const filtered = tasks.filter((t) => t.id !== id);
    if (filtered.length === tasks.length) return false;
    this.saveTasks(filtered);
    return true;
  }

  async getTaskCountsByMonth(yearMonth: string): Promise<Record<string, { total: number; completed: number }>> {
    const tasks = this.getTasks();
    const result: Record<string, { total: number; completed: number }> = {};

    tasks.forEach((task) => {
      if (task.scheduled_date && task.scheduled_date.startsWith(yearMonth)) {
        if (!result[task.scheduled_date]) {
          result[task.scheduled_date] = { total: 0, completed: 0 };
        }
        result[task.scheduled_date].total += 1;
        if (task.status === 'completed') {
          result[task.scheduled_date].completed += 1;
        }
      }
    });

    return result;
  }
}

export class LocalTaskEventRepository implements ITaskEventRepository {
  private getEvents(): TaskEvent[] {
    try {
      const data = localStorage.getItem(STORAGE_KEYS.EVENTS);
      return data ? JSON.parse(data) : [];
    } catch {
      return [];
    }
  }

  private saveEvents(events: TaskEvent[]): void {
    persistCollection('dali_task_events', events);
  }

  async create(eventData: Omit<TaskEvent, 'id'> & { id: string }): Promise<TaskEvent> {
    const events = this.getEvents();
    const newEvent: TaskEvent = { ...eventData };
    events.push(newEvent);
    this.saveEvents(events);
    return newEvent;
  }

  async findByTaskId(taskId: string): Promise<TaskEvent[]> {
    const events = this.getEvents();
    return events.filter((e) => e.task_id === taskId);
  }

  async findAll(): Promise<TaskEvent[]> {
    return this.getEvents();
  }
}

export class LocalSettingsRepository implements ISettingsRepository {
  async getSettings(): Promise<AppSettings> {
    try {
      const data = localStorage.getItem(STORAGE_KEYS.SETTINGS);
      if (!data) return DEFAULT_APP_SETTINGS;
      const parsed = JSON.parse(data);
      const savedAiSettings = parsed?.ai_settings || {};
      const savedAiScopes = Array.isArray(savedAiSettings.index_scopes)
        ? savedAiSettings.index_scopes as string[]
        : DEFAULT_AI_SETTINGS.index_scopes || [];
      const memoryScopeConfigured = savedAiSettings.memory_scope_configured === true;
      const normalizedAiScopes = [
        ...savedAiScopes,
        ...(!memoryScopeConfigured && !savedAiScopes.includes('memories') ? ['memories'] : []),
        ...(!savedAiScopes.includes('institution_content') ? ['institution_content'] : []),
      ];
      return {
        ...DEFAULT_APP_SETTINGS,
        ...parsed,
        enabled_modules: {
          ...DEFAULT_ENABLED_MODULES,
          ...(parsed?.enabled_modules || {}),
        },
        ai_settings: {
          ...DEFAULT_AI_SETTINGS,
          ...savedAiSettings,
          index_scopes: normalizedAiScopes,
          memory_scope_configured: true,
          model:
            parsed?.ai_settings?.provider !== 'openai_compatible' &&
            (!parsed?.ai_settings?.model || parsed.ai_settings.model === 'llama3.1:8b')
              ? DEFAULT_AI_SETTINGS.model
              : parsed?.ai_settings?.model || DEFAULT_AI_SETTINGS.model,
        },
        finance_settings: {
          ...DEFAULT_FINANCE_SETTINGS,
          ...(parsed?.finance_settings || {}),
          rates_to_base: {
            ...DEFAULT_FINANCE_SETTINGS.rates_to_base,
            ...(parsed?.finance_settings?.rates_to_base || {}),
          },
        },
      };
    } catch {
      return DEFAULT_APP_SETTINGS;
    }
  }

  async updateSettings(settings: Partial<AppSettings>): Promise<AppSettings> {
    const current = await this.getSettings();
    const currentFinance = current.finance_settings || DEFAULT_FINANCE_SETTINGS;
    const nextFinance: Partial<FinanceSettings> = settings.finance_settings || {};
    const updated: AppSettings = {
      ...current,
      ...settings,
      enabled_modules: {
        ...current.enabled_modules,
        ...(settings.enabled_modules || {}),
      },
      ai_settings: {
        ...current.ai_settings,
        ...(settings.ai_settings || {}),
      },
      finance_settings: {
        ...currentFinance,
        ...nextFinance,
        rates_to_base: {
          ...currentFinance.rates_to_base,
          ...(nextFinance.rates_to_base || {}),
        },
      },
    };
    persistCollection('dali_settings', updated);
    return updated;
  }
}

export class LocalRecurrenceRepository implements IRecurrenceRepository {
  private getRules(): RecurrenceRule[] {
    try {
      const data = localStorage.getItem(STORAGE_KEYS.RECURRENCE);
      return data ? JSON.parse(data) : [];
    } catch {
      return [];
    }
  }

  private saveRules(rules: RecurrenceRule[]): void {
    persistCollection('dali_recurrence_rules', rules);
  }

  async findById(id: string): Promise<RecurrenceRule | null> {
    const rules = this.getRules();
    return rules.find((r) => r.id === id) || null;
  }

  async findAllActive(): Promise<RecurrenceRule[]> {
    const rules = this.getRules();
    return rules.filter((r) => r.is_active);
  }

  async create(
    ruleData: CreateRecurrenceRuleDTO & { id: string; created_at: string }
  ): Promise<RecurrenceRule> {
    const rules = this.getRules();
    const newRule: RecurrenceRule = {
      id: ruleData.id,
      title: ruleData.title,
      frequency: ruleData.frequency,
      interval: ruleData.interval || 1,
      weekdays: ruleData.weekdays || [],
      month_day: ruleData.month_day ?? null,
      start_date: ruleData.start_date,
      end_date: ruleData.end_date || null,
      is_active: true,
      reminder_at: ruleData.reminder_at || null,
      remind_before_minutes: ruleData.remind_before_minutes ?? null,
      project_id: ruleData.project_id ?? null,
      priority: ruleData.priority ?? null,
      icon: ruleData.icon ?? null,
      estimated_minutes: ruleData.estimated_minutes ?? null,
      created_at: ruleData.created_at,
    };
    rules.push(newRule);
    this.saveRules(rules);
    return newRule;
  }

  async update(id: string, updates: Partial<RecurrenceRule>): Promise<RecurrenceRule> {
    const rules = this.getRules();
    const index = rules.findIndex((r) => r.id === id);
    if (index === -1) {
      throw new Error(`Recurrence rule ${id} not found`);
    }

    const updated = { ...rules[index], ...updates };
    rules[index] = updated;
    this.saveRules(rules);
    return updated;
  }

  async delete(id: string): Promise<boolean> {
    const rules = this.getRules();
    const filtered = rules.filter((r) => r.id !== id);
    if (filtered.length === rules.length) return false;
    this.saveRules(filtered);
    return true;
  }
}
