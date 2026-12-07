import { Task, TaskEvent } from '../../types/task';

interface OccurrenceMetadata {
  occurrence_identity?: string;
  occurrence_origin_date?: string;
  occurrence_action?: 'created' | 'moved' | 'deleted';
}

export function getOccurrenceIdentity(
  source: Pick<Task, 'recurrence_rule_id' | 'source_routine_id'>,
  originDate: string | null
): string | null {
  if (!originDate) return null;
  if (source.recurrence_rule_id) return `recurrence:${source.recurrence_rule_id}:${originDate}`;
  if (source.source_routine_id) return `routine:${source.source_routine_id}:${originDate}`;
  return null;
}

export function buildOccurrenceMetadata(
  identity: string | null,
  originDate: string | null,
  action: OccurrenceMetadata['occurrence_action']
): string | null {
  if (!identity || !originDate || !action) return null;
  return JSON.stringify({
    occurrence_identity: identity,
    occurrence_origin_date: originDate,
    occurrence_action: action,
  } satisfies OccurrenceMetadata);
}

export function readOccurrenceMetadata(metadata: string | null): OccurrenceMetadata | null {
  if (!metadata) return null;
  try {
    const value = JSON.parse(metadata) as OccurrenceMetadata;
    return value && typeof value === 'object' ? value : null;
  } catch {
    return null;
  }
}

export function findOccurrenceIdentity(
  task: Pick<Task, 'id' | 'recurrence_rule_id' | 'source_routine_id' | 'scheduled_date'>,
  events: TaskEvent[]
): { identity: string | null; originDate: string | null } {
  const existing = events
    .map((event) => readOccurrenceMetadata(event.metadata))
    .find((metadata) => metadata?.occurrence_identity && metadata.occurrence_origin_date);
  if (existing?.occurrence_identity && existing.occurrence_origin_date) {
    return { identity: existing.occurrence_identity, originDate: existing.occurrence_origin_date };
  }
  const originDate = task.scheduled_date;
  return { identity: getOccurrenceIdentity(task, originDate), originDate };
}

export function isOccurrenceSkipped(events: TaskEvent[], identity: string, occurrenceDate: string): boolean {
  let latest: TaskEvent | undefined;
  let latestIndex = -1;
  events.forEach((event, index) => {
    if (readOccurrenceMetadata(event.metadata)?.occurrence_identity !== identity) return;
    if (!latest || event.created_at > latest.created_at || (event.created_at === latest.created_at && index > latestIndex)) {
      latest = event;
      latestIndex = index;
    }
  });
  if (!latest) return false;
  if (latest.event_type === 'deleted') return true;
  if (latest.event_type === 'moved') return latest.to_date !== occurrenceDate;
  return false;
}
