# Dali Phase 1 Implementation Plan: Foundation, Security Hygiene & UI System

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix all data integrity bugs and broken tests (A1–A5), enforce security/release hygiene (G2), clean up dead code and native alerts (G4), and overhaul Dali's entire CSS token system, 12 themes, reusable UI primitives, and application shell (Titlebar + Sidebar + AppLayout).

**Architecture:** Introduce an all-dates task cache and unified `FocusSession` repository in `TaskProvider`, expand backup export/import to cover every local storage domain, bundle `@fontsource/inter` and `@fontsource/jetbrains-mono` offline, replace native `alert()`/`confirm()` with accessible `ConfirmDialog`/`Toast`, and establish a cohesive "Atelier Quiet Craft" UI component kit applied uniformly across the shell and every existing view.

**Tech Stack:** React 18, TypeScript 5.7, Vite 6, CSS Modules + CSS Variables, Lucide React, Radix UI, `@fontsource/inter`, `@fontsource/jetbrains-mono`, Vitest.

**Spec:** `docs/superpowers/specs/2026-11-28-dali-v1-overhaul-design.md`

## Global Constraints
- Zero regressions to existing task rollover, past-date read-only lock, recurrence sync, or client billing logic.
- Full Turkish localization for all UI copy, labels, dialogs, and tooltips.
- Zero external font CDN calls; zero plaintext secrets in tracked files.
- Strict TypeScript (`tsc --noEmit` exits 0) and 100% passing Vitest suite (`npm test`) at the end of every task.

## Review Focus
- `TaskProvider` exposing `allTasks` without breaking date-scoped `tasks` filtering on `TodayView`.
- `exportData` / `importData` preserving backward compatibility with legacy v0.1.0 backups while restoring all new domain keys.
- Replacing `confirm()` / `alert()` with async `ConfirmDialog` without blocking keyboard Escape / backdrop click or losing confirmation semantics.
- All 12 themes maintaining legible contrast and clean border separation on cards, buttons, and modals.
- `SettingsView` dynamically displaying package version (`0.10.2` via `__APP_VERSION__` or Tauri `getVersion()`) and persisting all previously unexposed `AppSettings` fields.

---

### Task 1: Fix Broken Tests, Dead Files & Security/Release Hygiene (A5, G2, G4 partial)
**Files:**
- Modify: `.gitignore`
- Modify: `index.html`
- Modify: `src/styles/globals.css`
- Modify: `scripts/release.ps1`
- Modify: `src-tauri/tauri.conf.json`
- Modify: `vite.config.ts`
- Modify: `src/vite-env.d.ts`
- Modify: `src/app/App.test.tsx`
- Modify: `src/repositories/localClientRepository.test.ts`
- Delete empty directory: `src/showcase/`

- [ ] **Step 1: Verify current failing tests before touching code**
  Run: `npm test` -> confirms exact 4 failures in `App.test.tsx` and `localClientRepository.test.ts`.
- [ ] **Step 2: Update `.gitignore` for `.superpowers/`, `.worktrees/`, and `*.key` safety; strip plaintext signing key from `scripts/release.ps1` (require `$env:TAURI_SIGNING_PRIVATE_KEY` with clear instructions), set strict CSP in `src-tauri/tauri.conf.json`, inject `__APP_VERSION__` from `package.json` in `vite.config.ts`.**
- [ ] **Step 3: Install `@fontsource/inter`, `@fontsource/jetbrains-mono`, `marked`, `dompurify`, `@types/dompurify` and remove Google Fonts `<link>` / `@import` from `index.html` and `src/styles/globals.css`. Import bundled fonts in `src/main.tsx`.**
- [ ] **Step 4: Delete empty `src/showcase/` folder and unused orphaned mood components (`DailyMoodBanner.tsx`, `DailyMoodBanner.module.css`, `DailyPulseCard.tsx`, `DailyPulseCard.module.css`) since C5 is excluded.**
- [ ] **Step 5: Fix `App.test.tsx` text assertions to match current Turkish copy and fix `localClientRepository.test.ts` (assert empty default clients + pin `created_at` before `'2026-11-17'` in overdue alert test).**
- [ ] **Step 6: Run `npm test` and `npx tsc --noEmit` -> verify 100% pass.**

### Task 2: Centralized `allTasks`, Unified `FocusSession`, Full Backup & Complete `AppSettings` (A1–A4)
**Files:**
- Create: `src/types/focus.ts`
- Create: `src/repositories/localFocusRepository.ts`
- Create: `src/repositories/localFocusRepository.test.ts`
- Modify: `src/repositories/interfaces.ts`
- Modify: `src/repositories/localRepository.ts`
- Modify: `src/types/settings.ts`
- Modify: `src/app/providers/TaskProvider.tsx`
- Modify: `src/features/projects/ProjectsView.tsx`
- Modify: `src/features/analytics/AnalyticsView.tsx`
- Modify: `src/features/focus/FocusView.tsx`
- Modify: `src/components/focus/FocusTimerModal.tsx`
- Modify: `src/domain/reminder/reminderService.ts`
- Modify: `src/features/calendar/CalendarView.tsx`
- Modify: `src/features/today/TimeboxView.tsx`
- Modify: `src/features/today/TodayView.tsx`
- Modify: `src/features/widget/CompanionWidget.tsx`
- Modify: `src/features/settings/SettingsView.tsx`

- [ ] **Step 1: Write TDD tests for `LocalFocusRepository` (migrating legacy `dali_pomodoro_sessions` & `dali_focus_sessions`), `ITaskRepository.findAll()`, and full-domain `exportData()`/`importData()`. Watch fail.**
- [ ] **Step 2: Implement `findAll()` in `LocalTaskRepository`, `LocalFocusRepository`, and `allTasks` + cached `projects` + full-domain `exportData`/`importData` in `TaskProvider`.**
- [ ] **Step 3: Update `ProjectsView` and `AnalyticsView` to read `allTasks` (instead of date-filtered `tasks`) and `LocalFocusRepository`.**
- [ ] **Step 4: Route `ReminderService.sendNotification` through `NotificationService.sendNotification`, honor `settings.move_completed_to_bottom` in `TodayView`, honor `week_starts_on` in `CalendarView`, honor `time_format` in `TimeboxView`/`TaskItem`, honor `widget_size`/`widget_show_routines`/`widget_only_pending` in `CompanionWidget`, and add UI controls in `SettingsView` for `rollover_time`, `move_completed_to_bottom`, `quiet_hours_start`, `quiet_hours_end`, `week_starts_on`, `time_format`, plus dynamic `__APP_VERSION__`.**
- [ ] **Step 5: Run `npm test` and `npx tsc --noEmit`.**

### Task 3: Atelier Design System (`tokens.css`, `themes.css`, Reusable UI Kit & Confirm Dialogs) (UI Overhaul + G4)
**Files:**
- Modify: `src/styles/tokens.css`
- Modify: `src/styles/themes.css`
- Modify: `src/styles/globals.css`
- Create: `src/components/ui/Button.tsx` & `Button.module.css`
- Create: `src/components/ui/Card.tsx` & `Card.module.css`
- Create: `src/components/ui/Badge.tsx` & `Badge.module.css`
- Create: `src/components/ui/PageHeader.tsx` & `PageHeader.module.css`
- Create: `src/components/ui/EmptyState.tsx` & `EmptyState.module.css`
- Create: `src/components/ui/SegmentedControl.tsx` & `SegmentedControl.module.css`
- Create: `src/components/ui/Modal.tsx` & `Modal.module.css`
- Create: `src/components/ui/ConfirmDialog.tsx` & `ConfirmDialog.module.css`
- Create: `src/app/providers/DialogProvider.tsx`
- Create: `src/components/ui/ErrorBoundary.tsx`
- Create: `src/components/ui/ui.test.tsx`

- [ ] **Step 1: Write component unit tests for `ConfirmDialog` (Escape, confirm callback, cancel), `Modal` (aria-modal, Escape close), and `ErrorBoundary`. Watch fail.**
- [ ] **Step 2: Overhaul `tokens.css`, `themes.css` (all 12 themes calibrated with 5 elevation surfaces, crisp hairlines, semantic colors, legible font scale), and `globals.css`.**
- [ ] **Step 3: Build `Button`, `Card`, `Badge`, `PageHeader`, `EmptyState`, `SegmentedControl`, `Modal`, `ConfirmDialog`, `DialogProvider`, and `ErrorBoundary`.**
- [ ] **Step 4: Replace ALL native `alert()` and `confirm()` calls across `ProjectsView`, `ClientsView`, `HabitsView`, `NotesView`, `RoutinesView`, `SettingsView`, `PaymentRecordModal` with `DialogProvider` / `Toast` feedback.**
- [ ] **Step 5: Run `npm test` and `npx tsc --noEmit`.**

### Task 4: Redesigned Application Shell & Complete Visual Overhaul of Core Views (UI Overhaul)
**Files:**
- Modify: `src/components/layout/Titlebar.tsx` & `Titlebar.module.css`
- Modify: `src/components/layout/Sidebar.tsx` & `Sidebar.module.css`
- Modify: `src/components/layout/AppLayout.tsx` & `AppLayout.module.css`
- Modify: `src/components/tasks/TaskItem.tsx` & `TaskItem.module.css`
- Modify: `src/components/tasks/TaskInput.tsx` & `TaskInput.module.css`
- Modify: `src/components/tasks/TaskFilterBar.tsx` & `TaskFilterBar.module.css`
- Modify: `src/components/stats/WeeklyStatsCard.tsx` & `WeeklyStatsCard.module.css`
- Modify: `src/features/today/TodayView.tsx` & `TodayView.module.css`
- Modify: `src/features/calendar/CalendarView.tsx` & `CalendarView.module.css`
- Modify: `src/features/habits/HabitsView.tsx` & `HabitsView.module.css`
- Modify: `src/features/routines/RoutinesView.tsx` & `RoutinesView.module.css`
- Modify: `src/features/completed/CompletedView.tsx` & `CompletedView.module.css`
- Modify: `src/features/settings/SettingsView.tsx` & `SettingsView.module.css`

- [ ] **Step 1: Redesign `Titlebar` (command palette button `Ctrl+K`, active status strip, crisp controls), `Sidebar` (grouped sections, collapsible icon-rail mode, live badge counts), and `AppLayout` (generous responsive spacing, refined toast stack).**
- [ ] **Step 2: Overhaul `TaskItem` (accept project lookup map instead of querying `projectRepo` inside every row!) and `TaskInput` / `TaskFilterBar` / `TodayView` CSS for balanced calm craftsmanship.**
- [ ] **Step 3: Harmonize `CalendarView`, `HabitsView`, `RoutinesView`, `CompletedView`, and `SettingsView` with `PageHeader`, `Card`, `EmptyState`, and unified typography/spacing across all 12 themes.**
- [ ] **Step 4: Run `npm test`, `npm run build`, and `npx tsc --noEmit` -> verify all pass.**
