import { Task } from '../../types/task';
import { AppSettings } from '../../types/settings';
import { getTodayDateString } from '../date/dateService';
import { NotificationService } from '../../services/notificationService';

function parseHourMinute(hhmm: string): { h: number; m: number } | null {
  const parts = hhmm.split(':');
  if (parts.length < 2) return null;
  const h = parseInt(parts[0], 10);
  const m = parseInt(parts[1], 10);
  if (Number.isNaN(h) || Number.isNaN(m)) return null;
  return { h, m };
}

export class ReminderService {
  private static sentNotificationIds: Set<string> = new Set();

  static isQuietHours(settings: AppSettings, now: Date = new Date()): boolean {
    if (!settings.quiet_hours_enabled) return false;

    const currentMinutes = now.getHours() * 60 + now.getMinutes();
    const [startH, startM] = settings.quiet_hours_start.split(':').map(Number);
    const [endH, endM] = settings.quiet_hours_end.split(':').map(Number);

    const startMinutes = startH * 60 + startM;
    const endMinutes = endH * 60 + endM;

    if (startMinutes <= endMinutes) {
      return currentMinutes >= startMinutes && currentMinutes <= endMinutes;
    }
    return currentMinutes >= startMinutes || currentMinutes <= endMinutes;
  }

  static getEffectiveTriggerTime(task: Pick<Task, 'reminder_at' | 'remind_before_minutes'>): string | null {
    if (!task.reminder_at) return null;
    const raw = task.reminder_at.includes('T')
      ? task.reminder_at.substring(11, 16)
      : task.reminder_at;
    const parsed = parseHourMinute(raw);
    if (!parsed) return raw;

    const lead = Math.max(0, task.remind_before_minutes || 0);
    const effectiveMinutes = Math.max(0, parsed.h * 60 + parsed.m - lead);
    const hh = String(Math.floor(effectiveMinutes / 60)).padStart(2, '0');
    const mm = String(effectiveMinutes % 60).padStart(2, '0');
    return `${hh}:${mm}`;
  }

  static computeSnoozedReminderTime(snoozeMinutes: number, now: Date = new Date()): string {
    const currentTotal = now.getHours() * 60 + now.getMinutes();
    const targetTotal = Math.min(23 * 60 + 59, Math.max(0, currentTotal + snoozeMinutes));
    const hh = String(Math.floor(targetTotal / 60)).padStart(2, '0');
    const mm = String(targetTotal % 60).padStart(2, '0');
    return `${hh}:${mm}`;
  }

  static clearTaskSentCache(taskId: string): void {
    for (const key of Array.from(this.sentNotificationIds)) {
      if (key.startsWith(`${taskId}_`)) {
        this.sentNotificationIds.delete(key);
      }
    }
  }

  static getDueTasks(
    tasks: Task[],
    settings: AppSettings,
    todayStr: string = getTodayDateString(),
    now: Date = new Date()
  ): Task[] {
    if (!settings.notifications_enabled) return [];
    if (this.isQuietHours(settings, now)) return [];

    const currentTotalMinutes = now.getHours() * 60 + now.getMinutes();

    return tasks.filter((task) => {
      if (task.status === 'completed') return false;
      if (task.scheduled_date !== todayStr) return false;

      const triggerTime = this.getEffectiveTriggerTime(task);
      if (!triggerTime) return false;

      const parsedTrigger = parseHourMinute(triggerTime);
      if (!parsedTrigger) return false;

      const notificationKey = `${task.id}_${todayStr}_${triggerTime}`;
      if (this.sentNotificationIds.has(notificationKey)) return false;

      const triggerTotalMinutes = parsedTrigger.h * 60 + parsedTrigger.m;
      const diff = currentTotalMinutes - triggerTotalMinutes;
      if (diff >= 0 && diff <= 1) {
        this.sentNotificationIds.add(notificationKey);
        return true;
      }
      return false;
    });
  }

  static async sendNotification(task: Task): Promise<void> {
    const priorityTag =
      task.priority === 'high'
        ? ' · Yüksek Öncelik'
        : task.priority === 'medium'
          ? ' · Orta Öncelik'
          : '';
    const timeLabel = task.reminder_at ? ` · Saat ${task.reminder_at}` : '';
    const title = `Dali${timeLabel}${priorityTag}`;

    const leadText =
      task.remind_before_minutes && task.remind_before_minutes > 0
        ? `${task.title} (${task.remind_before_minutes} dk kaldı)`
        : task.title;
    const notePreview = task.notes?.trim()
      ? `\n${task.notes.trim().slice(0, 90)}${task.notes.trim().length > 90 ? '…' : ''}`
      : '';

    await NotificationService.sendNotification(title, `${leadText}${notePreview}`);
  }
}
