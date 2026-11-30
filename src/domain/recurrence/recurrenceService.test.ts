import { describe, it, expect, beforeEach } from 'vitest';
import { RecurrenceService } from './recurrenceService';
import {
  LocalTaskRepository,
  LocalRecurrenceRepository,
  LocalTaskEventRepository,
} from '../../repositories/localRepository';

describe('RecurrenceService (Tekrarlanan Görevler Motoru)', () => {
  let taskRepo: LocalTaskRepository;
  let recurrenceRepo: LocalRecurrenceRepository;
  let eventRepo: LocalTaskEventRepository;
  let recurrenceService: RecurrenceService;

  const today = '2026-11-13'; // Friday
  const saturday = '2026-11-14';
  const sunday = '2026-11-15';
  const monday = '2026-11-16';

  beforeEach(() => {
    localStorage.clear();
    taskRepo = new LocalTaskRepository();
    recurrenceRepo = new LocalRecurrenceRepository();
    eventRepo = new LocalTaskEventRepository();
    recurrenceService = new RecurrenceService(recurrenceRepo, taskRepo, eventRepo);
  });

  it('hafta içi kuralı (weekdays) Cuma ve Pazartesi tetiklenir, hafta sonu tetiklenmez', async () => {
    const { rule } = await recurrenceService.createRule(
      {
        title: 'Sabah bülteni oku',
        frequency: 'weekdays',
        start_date: today,
      },
      today
    );

    expect(recurrenceService.isRuleApplicableOnDate(rule, today)).toBe(true); // Cuma
    expect(recurrenceService.isRuleApplicableOnDate(rule, saturday)).toBe(false); // Cumartesi
    expect(recurrenceService.isRuleApplicableOnDate(rule, sunday)).toBe(false); // Pazar
    expect(recurrenceService.isRuleApplicableOnDate(rule, monday)).toBe(true); // Pazartesi
  });

  it('günlük kural (daily) her gün tetiklenir ve senkronizasyonda yeni görev oluşturur', async () => {
    await recurrenceService.createRule(
      {
        title: 'Günlük egzersiz',
        frequency: 'daily',
        start_date: today,
      },
      today
    );

    // Senkronize et (bugün için ilk görev zaten oluştu)
    const todayTasks = await taskRepo.findByDate(today);
    expect(todayTasks).toHaveLength(1);
    expect(todayTasks[0].title).toBe('Günlük egzersiz');

    // Cumartesi gününe senkronizasyon yap
    const spawnedSaturday = await recurrenceService.syncRecurringTasksForDate(saturday, today);
    expect(spawnedSaturday).toHaveLength(1);
    expect(spawnedSaturday[0].scheduled_date).toBe(saturday);

    // Pazar gününe senkronizasyon yap
    const spawnedSunday = await recurrenceService.syncRecurringTasksForDate(sunday, today);
    expect(spawnedSunday).toHaveLength(1);
    expect(spawnedSunday[0].scheduled_date).toBe(sunday);
  });

  it('idempotency: aynı gün için tekrar çağrıldığında mükerrer görev oluşturmaz', async () => {
    await recurrenceService.createRule(
      {
        title: 'Kitap oku',
        frequency: 'daily',
        start_date: today,
      },
      today
    );

    // İkinci kez sync çağrıldığında
    const spawned = await recurrenceService.syncRecurringTasksForDate(today, today);
    expect(spawned).toHaveLength(0); // Zaten ilk oluşturmada yapıldı

    const tasks = await taskRepo.findByDate(today);
    expect(tasks).toHaveLength(1);
  });

  it('geçmiş günler salt okunurdur, geçmiş gün için otomatik tekrar görevi oluşturulmaz', async () => {
    const yesterday = '2026-11-12';
    await recurrenceService.createRule(
      {
        title: 'Geçmişe yazma',
        frequency: 'daily',
        start_date: '2026-11-01',
      },
      today
    );

    const spawned = await recurrenceService.syncRecurringTasksForDate(yesterday, today);
    expect(spawned).toHaveLength(0);

    const pastTasks = await taskRepo.findByDate(yesterday);
    expect(pastTasks).toHaveLength(0);
  });

  it('gelişmiş aralık (interval), çoklu hafta günü, ayın günü ve bitiş tarihini uygular', async () => {
    const { rule: multiWeek } = await recurrenceService.createRule(
      {
        title: 'İki haftada bir Pzt-Çar-Cum',
        frequency: 'weekly',
        interval: 2,
        weekdays: [1, 3, 5],
        start_date: '2026-11-09', // Pazartesi
        end_date: '2026-11-23',
      },
      '2026-11-09'
    );

    expect(recurrenceService.isRuleApplicableOnDate(multiWeek, '2026-11-11')).toBe(true); // aynı hafta Çar
    expect(recurrenceService.isRuleApplicableOnDate(multiWeek, '2026-11-16')).toBe(false); // 1. hafta atlanır (interval 2)
    expect(recurrenceService.isRuleApplicableOnDate(multiWeek, '2026-11-23')).toBe(true); // 2. hafta Pzt
    expect(recurrenceService.isRuleApplicableOnDate(multiWeek, '2026-11-25')).toBe(false); // end_date sonrası

    const { rule: monthlyFixed } = await recurrenceService.createRule(
      {
        title: 'Fatura kesimi',
        frequency: 'monthly',
        interval: 1,
        month_day: 28,
        start_date: '2026-11-10',
      },
      '2026-11-10'
    );
    expect(recurrenceService.isRuleApplicableOnDate(monthlyFixed, '2026-11-28')).toBe(true);
    expect(recurrenceService.isRuleApplicableOnDate(monthlyFixed, '2026-11-10')).toBe(false);

    const { rule: everyOtherMonth } = await recurrenceService.createRule({
      title: 'İki ayda bir rapor', frequency: 'monthly', interval: 2, month_day: 10, start_date: '2026-11-10',
    }, '2026-11-10');
    expect(recurrenceService.isRuleApplicableOnDate(everyOtherMonth, '2026-12-10')).toBe(false);
    expect(recurrenceService.isRuleApplicableOnDate(everyOtherMonth, '2027-01-10')).toBe(true);
  });

  it('preserves project, priority, icon, estimate and lead time metadata on spawned recurring tasks', async () => {
    const { initialTask } = await recurrenceService.createRule(
      {
        title: 'Haftalık Senkronizasyon',
        frequency: 'daily',
        start_date: today,
        reminder_at: '10:00',
        remind_before_minutes: 15,
        project_id: 'proj-42',
        priority: 'high',
        icon: 'calendar',
        estimated_minutes: 45,
      },
      today
    );

    expect(initialTask).not.toBeNull();
    expect(initialTask?.project_id).toBe('proj-42');
    expect(initialTask?.priority).toBe('high');
    expect(initialTask?.icon).toBe('calendar');
    expect(initialTask?.estimated_minutes).toBe(45);
    expect(initialTask?.remind_before_minutes).toBe(15);

    const nextDay = '2026-11-14';
    const [nextSpawned] = await recurrenceService.syncRecurringTasksForDate(nextDay, today);
    expect(nextSpawned.project_id).toBe('proj-42');
    expect(nextSpawned.priority).toBe('high');
    expect(nextSpawned.estimated_minutes).toBe(45);
    expect(nextSpawned.remind_before_minutes).toBe(15);
  });
});
