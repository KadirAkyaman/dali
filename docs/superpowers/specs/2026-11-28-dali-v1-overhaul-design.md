# Dali v1.0 Kapsam Genişletme ve UI/UX Yenileme Tasarım Dokümanı

**Tarih:** 2026-11-28  
**Hedef Dal:** `feat/dali-v1-overhaul`  
**Kapsam:** A1–A5, B1–B3, B5–B7, C1, C3–C4, D1–D5, D7, E1–E5, F1–F4, G1–G4 + Tüm Uygulama UI/UX Yenilemesi  
**Kapsam Dışı Tutulanlar:** B4 (Doğal dil parser), C2 (Çok kanallı ses mikseri), C5 (Ruh hali/enerji bileşenleri), C6 (Alışkanlıklar 2.0), D6 (PDF ekstre/fatura taslağı/hatırlatma şablonu), G5 (`.ics`/iCal entegrasyonu), G6 (Çoklu dil i18n & Playwright E2E)

---

## 1. Ürün ve Tasarım Felsefesi ("Atelier Quiet Craft")

Dali mevcut durumda 11 sekmeye ulaşmış olsa da farklı dönemlerde eklenen ekranlar tutarsız tipografi (`9px–10px` küçük etiketler, kırpılmış stiller), tekrarlanan `/* Refined ... */` CSS yamaları, native `alert()`/`confirm()` diyalogları ve düz kutucuklardan oluşuyor.

### UI/UX Yenileme İlkeleri
1. **Tek Tipografi ve Görsel Ölçek:**
   - Harici Google Fonts (`Inter` CDN, kullanılmayan `Bebas Neue`) kaldırılıp `@fontsource/inter` (400/500/600/700) ve `@fontsource/jetbrains-mono` (sayılar, saatler, odak sayaçları, finansal tutarlar) yerel olarak paketlenir (`%100` çevrimdışı, sıfır ağ gecikmesi).
   - Okunabilir minimum ölçek: `--text-2xs: 11px`, `--text-xs: 12px`, `--text-sm: 13px`, `--text-base: 14.5px`, `--text-md: 16px`, `--text-lg: 18px`, `--text-xl: 22px`, `--text-2xl: 28px`.
   - Sayısal hizalama için her yerde `font-variant-numeric: tabular-nums`.
2. **Derinlik, Yüzey Hiyerarşisi ve 12 Tema Kalibrasyonu:**
   - `--app-bg` → `--surface` → `--surface-elevated` → `--surface-subtle` → `--surface-hover` 5 kademeli yüzey mimarisi.
   - `1px` saç kılı kenarlıklar (`--border`, `--border-focus`), karanlık temalarda ince üst iç ışık (`--surface-highlight`), tutarlı odak halkası (`--focus-ring`).
   - 12 temanın tamamı (`light`, `dark`, `oled`, `midnight`, `forest`, `amethyst`, `espresso`, `sage`, `slate`, `peach`, `mocha` + `system`) WCAG AA kontrastı ve tekdüze gölge/kenarlık uyumuyla kalibre edilir.
3. **Ortak UI Primitifleri (`src/components/ui/`):**
   - `PageHeader`, `Card`, `Button`, `Badge`, `Modal`, `ConfirmDialog`, `EmptyState`, `SegmentedControl`, `ToastStack`, `ErrorBoundary`
   - Özel etkileşimli SVG grafik kütüphanesi (`src/components/charts/`): `CircularProgressRing`, `TrendBarChart`, `CashflowAreaChart`, `DonutBreakdownChart`, `ContributionHeatmap`.
4. **Yeniden Tasarlanan Uygulama Kabuğu (`Titlebar` + `Sidebar` + `AppLayout`):**
   - **Titlebar (`42px`):** `dali` marka rozeti, ortada tıklanabilir `Ctrl+K` Komut Paleti tetikleyicisi, sağda canlı **Aktif Odak Sayacı Hapı**, Hızlı Yakalama (`Ctrl+Space`), Mini Mod (`Ctrl+M`) ve pencere kontrolleri.
   - **Sidebar (`244px` / daraltılabilir `68px` ray):** 3 mantıksal grup (*Planlama*, *Çalışma Alanı*, *Takip & Finans*) + canlı sayaç rozetleri (bugün kalan görev, inbox sayısı, gecikmiş alacak). Modül görünürlük ayarlarına (`G1`) göre sekmeler dinamik gizlenir.

---

## 2. Mimari Kararlar

| Alan | Karar | Gerekçe |
| :--- | :--- | :--- |
| **Yerel Veritabanı (`E1`)** | Rust-native `rusqlite` (`bundled`, `WAL`, `foreign_keys = ON`, `PRAGMA user_version` migration) + Web/Vitest için `localStorage`/in-memory adaptörü | `Cargo.toml`'da zaten tanımlı; atomik transaction, arka plan zamanlayıcı ve çoklu pencere aynı SQLite dosyasına güvenli erişir; Vitest jsdom testleri de kırılmaz. |
| **Çoklu Pencere (`E2`)** | Tauri `WebviewWindow` (`widget` ve `quick-capture`) + Tauri event bus (`dali://data-changed`, `dali://focus-tick`) + `?mode=` URL routing | Ana pencere gizliyken widget açık kalır, `Ctrl+Space` ana pencereyi tam ekran yapmadan bağımsız Spotlight penceresi açar. |
| **Not Editörü (`C4`)** | `marked` + `dompurify` tabanlı tam GFM Markdown önizleme (kod bloğu, tablo, callout, interaktif checkbox senkronu) + gelişmiş Slash & blok editör | Hafif, güvenli (XSS korumalı), tüm 12 tema token'larıyla %100 uyumlu. |
| **Grafikler (`D7`, `F3`)** | CSS değişkenleriyle çalışan özel responsive SVG grafik bileşenleri | Sıfır ek ağır bundle, tema değişiminde anlık renk uyumu, hover tooltip desteği. |
| **Güvenlik (`G2`, `G3`)** | `release.ps1` içindeki hardcoded anahtarın `$env:TAURI_SIGNING_PRIVATE_KEY` olarak taşınması (mevcut `pubkey` korunarak canlı auto-updater bozulmaz), `tauri.conf.json` sıkı CSP, 7 günlük SQLite snapshot + WebCrypto PBKDF2/AES-GCM şifreli `.dalibackup` + opsiyonel PIN kilidi | Mevcut kurulumların güncelleme zinciri kopmaz, repo sırrı sızdırmaz, veri kaybı önlenir. |
| **Yerel / BYOK AI (`F4`)** | Varsayılan kapalı; Rust HTTP veya WebView fetch ile Ollama (`http://localhost:11434`) ve OpenAI-uyumlu BYOK endpoint desteği | Offline-first felsefeyi bozmaz; kullanıcı isterse hiç açmaz. |

**F4 kapsam güncellemesi (2026-11-30):** Bu tasarımdaki AI satırı yalnızca sağlayıcı seçimini tarif eder. Ürün kapsamı daha sonra tam bir yerel yardımcıya genişletildi: 4B/9B model yönlendirmesi, sohbet geçmişi, RAG, yönetilebilir kalıcı hafıza, kaynak atıfları, kullanıcı onaylı görev işlemleri, pano/ekran görüntüsü araması ve bildirimler. Güncel gereksinim ve kalan işler [`../../ai-assistant-roadmap.md`](../../ai-assistant-roadmap.md) dosyasındadır; ilk gözden geçirilebilir sürüm `v1.7.0` olarak yayımlandı. Bu not, aşağıdaki genel Faz 6 doğrulama ve teslimat işlerinin tamamlandığı anlamına gelmez.

---

## 3. Modül ve Veri Modeli Tasarımı

### 3.1. Genişletilmiş Domain Tipleri
- **Task (`src/types/task.ts`):**
  - Yeni alanlar: `estimated_minutes?: number | null`, `actual_minutes?: number`, `remind_before_minutes?: number | null`, `scheduled_date: string | null` (`null` veya `''` ise `Inbox/Backlog` görevi — geriye dönük uyum için `is_inbox?: boolean` + `scheduled_date` nullable veya `'backlog'` sentinel yerine açık `is_backlog?: boolean` + `scheduled_date: string | null`! *Not:* Mevcut `dateService` / `findByDate(YYYY-MM-DD)` uyumu için `scheduled_date: string` (`''` = backlog) veya `is_backlog?: boolean` kullanmak çok güvenli: `scheduled_date: string | null` seçilip `localRepository` ve `dateService` güncellenecek, geçmiş gün kontrolü `scheduled_date ? isPastDate(...) : false` olacak).
  - Mevcut `rollover_count`, `subtasks`, `project_id`, `priority`, `icon`, `recurrence_rule_id` korunur.
- **FocusSession (`src/types/focus.ts`):**
  - `{ id, task_id?, project_id?, client_id?, mode: 'focus'|'short_break'|'long_break', duration_minutes, started_at, completed_at, billable: boolean, billed_month?: string | null }`
  - `dali_pomodoro_sessions` ve `dali_focus_sessions` tek seferde migrate edilir.
- **Project (`src/types/project.ts`):**
  - Yeni alanlar: `client_id?: string | null`, `milestones?: ProjectMilestone[]` (`{ id, title, completed, due_date? }`), `status_columns?: ('todo'|'in_progress'|'done')`, `archived: boolean`, `icon?: string | null`.
  - Task üzerine opsiyonel `board_stage?: 'todo' | 'in_progress' | 'done'` (varsayılan `status === 'completed' ? 'done' : 'todo'`).
- **DaliNote (`src/types/note.ts`):**
  - Yeni alanlar: `tags: string[]`, `pinned: boolean`, `project_id?: string | null`, `client_id?: string | null`, `is_template?: boolean`.
- **Finance (`src/types/client.ts`, `src/types/expense.ts`, `src/types/income.ts`, `src/types/finance.ts`):**
  - `BaseCurrencySettings`: `{ base_currency: CurrencyCode, rates_to_base: Record<CurrencyCode, number>, default_vat_rate: number, default_withholding_rate: number }`
  - `Expense`: `is_recurring?: boolean`, `recurrence_cycle?: 'monthly' | 'yearly' | null`, `next_renewal_date?: string | null`, `vat_rate?: number`, `client_id?: string | null`, `project_id?: string | null`.
  - `Client`: mevcut yapıya ek `hourly_rate?: number | null`, `billing_model?: 'retainer' | 'variable' | 'hourly'`.
  - `PaymentInstallment`: tekil düzenleme/silme destekli `id`, `amount`, `paid_date`, `note`, `method`.
- **AppSettings (`src/types/settings.ts`):**
  - Mevcut kullanılmayan alanların tümü aktif edilir: `rollover_time`, `move_completed_to_bottom`, `quiet_hours_start`, `quiet_hours_end`, `week_starts_on`, `time_format`, `launch_on_startup`, `widget_opacity`, `widget_always_on_top`, `widget_size`, `widget_show_routines`, `widget_only_pending`.
  - Yeni alanlar:
    - `global_capture_shortcut: string` (varsayılan `'Ctrl+Space'`)
    - `sidebar_collapsed: boolean`
    - `enabled_modules: { projects: boolean; clients: boolean; focus: boolean; habits: boolean; notes: boolean; routines: boolean; analytics: boolean; backlog: boolean; weekly: boolean }`
    - `onboarding_completed: boolean`
    - `pin_lock_enabled: boolean`, `pin_hash?: string | null`
    - `daily_shutdown_time: string` (`'18:00'`), `daily_shutdown_enabled: boolean`
    - `ai_settings: { enabled: boolean; provider: 'ollama' | 'openai_compatible'; endpoint: string; model: string; api_key?: string }`

### 3.2. SQLite Şeması (`src-tauri/src/db.rs` + `src/repositories/schema.sql`)
Tablolar (`user_version = 1`):
1. `tasks` (backlog desteği için `scheduled_date TEXT NULL`, `estimated_minutes INTEGER`, `actual_minutes INTEGER DEFAULT 0`, `remind_before_minutes INTEGER DEFAULT 0`, `board_stage TEXT DEFAULT 'todo'`, `icon TEXT`, `priority TEXT`, `project_id TEXT`, `subtasks_json TEXT`)
2. `task_events`
3. `recurrence_rules`
4. `projects` (`milestones_json`, `client_id`, `icon`, `archived`)
5. `clients` + `client_billing_records` + `payment_installments` (veya JSON + ilişkisel; ilişkisel `client_billing_records` ve `payment_installments` ile tekil taksit update/delete atomik olur!)
6. `expenses` (tekrarlayan gider alanları dahil)
7. `one_time_incomes`
8. `notes` (`tags_json`, `pinned`, `project_id`, `client_id`)
9. `habits` (`completed_dates_json`)
10. `weekly_routines`
11. `focus_sessions`
12. `app_settings` (JSON key-value)
13. `fx_rates` / finans ayarları `app_settings` içinde saklanır.

---

## 4. 6 Fazlı Yol Haritası

1. **Faz 1 — Temel Sağlamlaştırma, Veri Bütünlüğü, Güvenlik Hijyeni ve Yeni UI Tasarım Sistemi (`A1–A5, G2, G4`)**
2. **Faz 2 — Rust SQLite Motoru, Otomatik Snapshot/Şifreleme, Autostart ve Modüler Onboarding (`E1, A4-autostart, G1, G3`)**
3. **Faz 3 — Planlama 2.0 (Timebox 2.0, Backlog, Weekly, Recurrence 2.0, Bulk, Snooze) ve Çoklu Pencere/Tray/Command Palette (`B1–B3, B5–B7, E2–E5`)**
4. **Faz 4 — Bütünleşik Çalışma Alanı: Kalıcı Odak, Projeler 2.0, Notlar 2.0 (`C1, C3, C4`)**
5. **Faz 5 — Finans & Kurum Suite 2.0 (`D1–D5, D7`)**
6. **Faz 6 — Gün Sonu/Haftalık Ritüel, Erteleme İçgörüsü, 365g Çapraz Analitik, Opsiyonel Yerel AI ve Tam Doğrulama (`F1–F4`)**
