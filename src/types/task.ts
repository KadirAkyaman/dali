import { RecurrenceFrequency } from './recurrence';

export type TaskStatus = 'open' | 'completed';

export type TaskPriority = 'low' | 'medium' | 'high';

export type TaskBoardStage = 'todo' | 'in_progress' | 'on_hold' | 'done';

export interface Subtask {
  id: string;
  title: string;
  completed: boolean;
}

export interface Task {
  id: string;
  title: string;
  notes: string | null;
  scheduled_date: string | null; // YYYY-MM-DD or null for Inbox / Backlog
  status: TaskStatus;
  sort_order: number;
  created_at: string;
  updated_at: string;
  completed_at: string | null;
  source_task_id: string | null;
  rollover_count: number;
  reminder_at: string | null;
  remind_before_minutes?: number | null; // 0, 5, 15, 30
  recurrence_rule_id: string | null;
  icon?: string | null;
  priority?: TaskPriority | null;
  project_id?: string | null;
  estimated_minutes?: number | null;
  actual_minutes?: number;
  board_stage?: TaskBoardStage;
  subtasks?: Subtask[];
  source_routine_id?: string | null;
}

export type TaskEventType =
  | 'created'
  | 'completed'
  | 'reopened'
  | 'moved'
  | 'rolled_over'
  | 'deleted';

export interface TaskEvent {
  id: string;
  task_id: string;
  event_type: TaskEventType;
  from_date: string | null;
  to_date: string | null;
  created_at: string;
  metadata: string | null;
}

export interface CreateTaskDTO {
  title: string;
  scheduled_date: string | null; // YYYY-MM-DD or null for Backlog
  notes?: string | null;
  reminder_at?: string | null;
  remind_before_minutes?: number | null;
  recurrence_rule_id?: string | null;
  recurrence_frequency?: RecurrenceFrequency | null;
  sort_order?: number;
  icon?: string | null;
  priority?: TaskPriority | null;
  project_id?: string | null;
  estimated_minutes?: number | null;
  board_stage?: TaskBoardStage;
  subtasks?: Subtask[];
  source_routine_id?: string | null;
}

export interface UpdateTaskDTO {
  title?: string;
  notes?: string | null;
  scheduled_date?: string | null;
  reminder_at?: string | null;
  remind_before_minutes?: number | null;
  recurrence_frequency?: RecurrenceFrequency | null;
  sort_order?: number;
  icon?: string | null;
  priority?: TaskPriority | null;
  project_id?: string | null;
  estimated_minutes?: number | null;
  actual_minutes?: number;
  board_stage?: TaskBoardStage;
  subtasks?: Subtask[];
}
