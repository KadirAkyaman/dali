# Dali Phases 2–6 Master Execution Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement each phase sequentially with strict TDD and full verification gates between phases.

**Goal:** Deliver SQLite persistence + security/modularity (Phase 2), Planning 2.0 + Multi-window Tauri Desktop (Phase 3), Unified Focus/Projects/Notes 2.0 (Phase 4), Finance Suite 2.0 (Phase 5), and Rituals/Analytics/Local AI (Phase 6) with cohesive UI craft.

**Spec:** `docs/superpowers/specs/2026-11-28-dali-v1-overhaul-design.md`

---

## Phase 2: SQLite Engine, Rolling Snapshots, Encryption & Modular Onboarding (`E1, G1, G3, autostart`)

### Task 1: Rust `rusqlite` Engine & Migration Runner
- **Files:** `src-tauri/Cargo.toml`, `src-tauri/src/db.rs` (create), `src-tauri/src/lib.rs`, `src-tauri/capabilities/default.json`, `src/repositories/schema.sql`.
- Enable `rusqlite = { version = "0.32", features = ["bundled", "backup"] }` and `tauri-plugin-autostart = "2"`.
- Implement `DbState(Mutex<Connection>)` initialized in `app.path().app_data_dir()` with `WAL`, `foreign_keys = ON`, and `PRAGMA user_version` migrations covering all 12 tables.
- Expose typed Tauri commands: `db_get_state`, `db_save_collection`, `db_mutate_task`, `db_migrate_legacy_json`, `db_create_snapshot`, `db_list_snapshots`, `db_restore_snapshot`, `autostart_set`, `autostart_is_enabled`.
- Write Rust unit tests (`cargo test`) verifying schema creation, idempotent migration, and transaction rollback.

### Task 2: Dual Storage Bridge & One-Time `localStorage` → SQLite Migration
- **Files:** `src/services/storageBridge.ts` (create), `src/services/storageBridge.test.ts` (create), `src/repositories/*.ts`.
- Detect Tauri runtime: hydrate in-memory cache from SQLite on boot and persist writes asynchronously via Tauri commands (while keeping synchronous/async `localStorage` adapter for Web/Vitest).
- Implement idempotent one-time `migrateLocalStorageToSqlite()` checking `sqlite_migrated` flag.

### Task 3: Rolling Local Snapshots, Encrypted `.dalibackup` & Optional PIN Lock (`G3`)
- **Files:** `src/services/cryptoBackupService.ts` (create), `src/services/cryptoBackupService.test.ts` (create), `src/components/security/PinLockOverlay.tsx` (create), `src/features/settings/SettingsView.tsx`.
- Implement WebCrypto PBKDF2-SHA256 + AES-GCM encrypted `.dalibackup` export/import (TDD verified in Vitest).
- Add 7-day rolling SQLite snapshot creation in Rust on startup/daily change + Settings UI to restore snapshots.
- Add optional 4–6 digit PIN lock screen stored as salted SHA-256 hash.

### Task 4: First-Run Onboarding & Modular Workspace Toggles (`G1`)
- **Files:** `src/components/onboarding/OnboardingModal.tsx` (create), `src/app/App.tsx`, `src/components/layout/Sidebar.tsx`, `src/features/settings/SettingsView.tsx`.
- 3-step calm onboarding ("Kişisel Planlama", "Freelancer & Finans", "Tam Çalışma Alanı") setting `enabled_modules`.
- Settings toggles to hide/show optional tabs dynamically without deleting underlying data.

---

## Phase 3: Planning 2.0 & Multi-Window Tauri Native Desktop (`B1–B3, B5–B7, E2–E5`)

### Task 5: Task Model Extensions, Inbox/Backlog & Bulk Actions (`B2, B6, B7`)
- **Files:** `src/types/task.ts`, `src/domain/task/taskService.ts`, `src/app/providers/TaskProvider.tsx`, `src/features/backlog/BacklogView.tsx` (create), `src/features/today/TodayView.tsx`.
- Support `scheduled_date: string | null`, `estimated_minutes`, `actual_minutes`, `remind_before_minutes`, `board_stage`.
- Build `BacklogView` (triage unscheduled tasks to Today/Tomorrow/date/Project) and multi-select bulk toolbar on `TodayView` & `BacklogView`.
- Update `ReminderService` for `remind_before_minutes` (0/5/15/30m lead) and snooze support.

### Task 6: Timebox 2.0 & Weekly Planner View (`B1, B3`)
- **Files:** `src/features/today/TimeboxView.tsx`, `src/features/weekly/WeeklyPlannerView.tsx` (create), `src/domain/timebox/timeboxLayout.ts` (create + test).
- Proportional timeblocks with drag-to-schedule from unscheduled list, bottom-edge duration resize (15m steps), side-by-side overlap lane calculation, inline slot creation.
- 7-day `WeeklyPlannerView` with cross-day drag-and-drop and daily estimated minutes load gauge.

### Task 7: Advanced Recurrence Editor & Manager (`B5`)
- **Files:** `src/components/ui/ModernRepeatSelect.tsx`, `src/domain/recurrence/recurrenceService.ts`, `src/features/routines/RoutinesView.tsx`.
- Expose `interval`, `weekdays` multi-select, `month_day`, `end_date` in `ModernRepeatSelect` popover and active recurrence rule management list inside `RoutinesView`.

### Task 8: Multi-Window Widget/Quick Capture, `Ctrl+K` Command Palette, Tray & Shortcuts (`E2–E5`)
- **Files:** `src-tauri/src/lib.rs`, `src-tauri/capabilities/default.json`, `src/components/command/CommandPalette.tsx` (create), `src/features/widget/CompanionWidget.tsx`, `src/components/capture/QuickCaptureModal.tsx`, `src/features/settings/SettingsView.tsx`.
- Rust `WebviewWindowBuilder` for standalone `widget` and `quick-capture` windows, Tauri event sync (`dali://state-changed`), Rust background reminder ticker + tray dynamic task menu & completion handler, customizable global capture shortcut in Settings.
- Built-in `Ctrl+K` Command Palette searching views, tasks, projects, clients, notes, and quick actions.

---

## Phase 4: Unified Workspace — Persistent Focus, Projects 2.0 & Notes 2.0 (`C1, C3, C4`)

### Task 9: Global `FocusProvider` & Redesigned `FocusView` (`C1`)
- **Files:** `src/app/providers/FocusProvider.tsx` (create), `src/features/focus/FocusView.tsx`, `src/components/focus/FocusTimerModal.tsx`, `src/components/layout/Titlebar.tsx`, `src/features/widget/CompanionWidget.tsx`.
- Persistent timer across navigation/widget windows, SVG `CircularProgressRing`, custom durations (`15/25/45/60`), billable toggle, session history list, live Titlebar & Widget countdown sync.

### Task 10: Projects 2.0 (`C3`)
- **Files:** `src/types/project.ts`, `src/repositories/localProjectRepository.ts`, `src/features/projects/ProjectsView.tsx` + `.module.css`.
- List + Kanban (`todo` / `in_progress` / `done`) board with drag-and-drop stage move, Milestones checklist, archive/active filter, icon + color, Client linkage, linked focus hours & notes panel.

### Task 11: Notes 2.0 (`C4`)
- **Files:** `src/types/note.ts`, `src/features/notes/markdownEngine.ts` (create + test), `src/features/notes/NotesView.tsx` + `.module.css`.
- GFM block Markdown rendering via `marked` + `dompurify` (code blocks, tables, callouts, interactive checkbox toggle syncing back to markdown), tags, pinning, Project/Client/Date links, ready templates, `.md` download & styled print-to-PDF export.

---

## Phase 5: Finance & Client Suite 2.0 (`D1–D5, D7`)

### Task 12: FX Conversion, Tax/VAT Reserve & Editable Installments/Entries (`D1–D3`)
- **Files:** `src/domain/finance/financeService.ts` (create + test), `src/types/finance.ts` (create), `src/components/clients/PaymentRecordModal.tsx`, `src/components/clients/ExpenseModal.tsx`, `src/components/clients/OneTimeIncomeModal.tsx`.
- Base currency + FX conversion rates, KDV & tax reserve deduction summary, edit/delete individual installments, edit mode on expenses and one-time incomes.

### Task 13: Recurring Expenses, Billable Time Import & Financial SVG Charts (`D4, D5, D7`)
- **Files:** `src/features/clients/ClientsView.tsx` + `.module.css`, `src/components/charts/` (create SVG charts), `src/components/clients/OverdueAlertBanner.tsx`.
- Recurring SaaS expense templates + upcoming renewal banner, importing billable `FocusSession` / `Task` hours into variable-fee client billing, 12-month Cashflow & Category Donut charts, executive 4-KPI dashboard overhaul, integrated overdue alerts.

---

## Phase 6: Rituals, Cross-Module Analytics & Optional Local/BYOK AI (`F1–F4`)

### Task 14: Daily Shutdown & Weekly Review Rituals + Procrastination Insights (`F1, F2`)
- **Files:** `src/components/rituals/DailyShutdownModal.tsx` (create), `src/components/rituals/WeeklyReviewModal.tsx` (create), `src/domain/insights/insightService.ts` (create + test).
- Guided end-of-day wrap-up & weekly review wizard, gentle suggestion banner for `rollover_count >= 3` tasks to split into subtasks or reschedule.

### Task 15: Analytics 2.0 (`F3`)
- **Files:** `src/features/analytics/AnalyticsView.tsx` + `.module.css`, `src/components/charts/ContributionHeatmap.tsx` (create).
- 365-day contribution heatmap, peak productive hours chart, project focus time allocation, weekly rhythm & finance snapshot (without mood coupling since C5 is excluded).

### Task 16: Optional Privacy-First Local/BYOK AI Assistant (`F4`)
- **Files:** `src/services/aiAssistantService.ts` (create + test), `src-tauri/src/lib.rs`, `src/components/ai/AiAssistantDrawer.tsx` (create), `src/features/settings/SettingsView.tsx`.
- Disabled by default; supports local Ollama or OpenAI-compatible BYOK endpoints to extract tasks from notes, split a large task into subtasks, and draft weekly executive summaries.

**Reconciliation (2026-11-30):** The original drawer-sized F4 scope has been superseded by the full assistant workspace in [`../../ai-assistant-roadmap.md`](../../ai-assistant-roadmap.md): local Ollama and explicit BYOK, conversation history, whole-app RAG, short- and long-term memory, citations, task actions with confirmation, and model settings are implemented. AI remains disabled by default. The first reviewable increment shipped as GitHub release `v1.7.0`. Current local work adds chunked retrieval and a legacy-index rebuild warning; it has not been released. `npm run build` and `cargo check --locked` pass for the working tree. Task 17 remains open: focused tests, representative-corpus retrieval evaluation, and whole-branch review. Automated tests and runtime migration validation remain unverified.

### Task 17: Final Whole-Branch Verification & Code Review
- Run `npx tsc --noEmit`, `npm test`, `npm run build`, `cargo test`, `cargo check`.
- Dispatch whole-branch code review and fix any Critical/Important findings via TDD.
