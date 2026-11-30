# Dali AI Assistant Roadmap

## Product decisions

- Local-first inference through Ollama at `http://localhost:11434`.
- Default general chat/reasoning model: `qwen3.5:9b-q4_K_M`.
- Default quick-task / thinking-off chat model: `qwen3.5:4b`; embeddings: `bge-m3`.
- The RTX 5070 has 12 GB VRAM; keep context at 8K by default and let Ollama load/unload models as needed instead of requiring both chat models to remain resident.
- Local multilingual embeddings for semantic retrieval, with lexical search as a fallback.
- Application data stays on-device by default. External endpoints remain an explicit opt-in.
- The assistant may read app data according to enabled scopes. It must preview and ask before any write action.
- No unrestricted shell, filesystem, or database access is exposed to the model. All actions go through typed, allow-listed application tools.
- Short-term context is the current conversation. Long-term memories are inspectable, editable, and deletable by the user.

## Stages

### 0. Inventory and architecture

- [x] Map the existing AI integration, data storage, reminders, screenshots, clipboard, and project/finance models.
- [x] Select an initial local inference and embedding strategy for the user's GPU.
- [x] Record boundaries for privacy and safe application actions.

### 1. Local model foundation

- [x] Replace the old model default with Qwen3.5-9B Q4_K_M for general chat and add explicit reasoning/context settings.
- [x] Route short task/note operations and thinking-off chat to Qwen3.5-4B; use Qwen3.5-9B Q4_K_M when thinking mode is enabled; keep BGE-M3 for RAG embeddings.
- [x] Add local runtime/model health checks and actionable setup status in Settings.
- [x] Support streamed assistant output, cancellation, and clear model/network errors.
- [x] Keep the current task/note AI helpers working through the same provider layer.

### 2. Assistant workspace and conversation history

- [x] Add a dedicated assistant workspace with conversation list, new chat, search, rename, and delete.
- [x] Persist conversations and messages in the app database.
- [x] Include assistant conversations and durable memories in JSON/encrypted backup export and import.
- [x] Preserve AI conversations, memories, and indexes in SQLite snapshots through native database backup/restore.
- [x] Verify older snapshot migration/restore using real snapshots from the app data directory (restored into isolated copies; originals remain untouched).
- [x] Render Markdown safely and provide streamed progress states.
- [x] Add stream cancellation for local and OpenAI-compatible providers.
- [x] Show explicit progress stages for local retrieval, task matching, task proposal, and answer generation without exposing hidden chain-of-thought.
- [x] Add contextual entry points from Today, Calendar, Notes, Projects, Finance, Clipboard, and Captures.

### 3. Whole-app context and RAG

- [x] Create an index pipeline for tasks, calendar/special days, projects, notes, habits, routines, focus, finance, clipboard, and captures.
- [x] OCR saved screenshots locally and index extracted text plus searchable metadata.
- [x] Add local embeddings, semantic retrieval, lexical fallback, and answer citations.
- [x] Add opt-in, debounced local index refresh on tasks, projects, notes, finance, clipboard, and capture changes.
- [x] Add a clear-index control that removes embeddings while retaining chat and memory records.
- [x] Add scope controls and manual re-index controls.
- [x] Store the embedding model alongside every indexed document and rebuild stale vectors when the configured model changes; mismatched vectors fall back to lexical search.

### 4. Short-term and long-term memory

- [x] Use a bounded recent-message window for short-term continuity.
- [x] Summarize older conversation turns to preserve long conversations within the context limit.
- [x] Add explicit durable memories with source, timestamps, and user-managed edit/delete controls.
- [x] Retrieve relevant memories semantically; support “Bunu hatırla: …” and exact “Unut: …” requests.
- [x] Keep finance and clipboard out of durable memory unless the user explicitly saves that information.

### 5. Safe assistant actions

- [x] Define a typed task-creation proposal routed through the existing task service.
- [x] Add rescheduling proposals with task/date validation and explicit confirmation.
- [x] Add deterministic local calendar summaries for today, tomorrow, the next week, and upcoming special days.
- [x] Add exact local monthly finance summaries for received client payments, one-time income, expenses, outstanding amounts, and variable-fee unknowns.
- [x] Show an editable human-readable task preview and require confirmation before creating it.
- [x] Validate title, date, project ID, past-date restrictions, and duplicate tasks before creation.
- [x] Persist a clear success result in the conversation after task creation.
- [x] Support undo for assistant-created tasks and task rescheduling through the app feedback toast.

### 6. Proactive help and personal search

- [x] Send task and special-day reminders through the existing quiet-hours/deduplicated notification service.
- [x] Add opt-in overdue receivable notifications with amount-unknown wording, quiet hours, and per-client/month deduplication.
- [x] Search clipboard text and image OCR plus saved screenshot OCR through the assistant's local RAG index.
- [x] Make indexing scopes and receivable proactive behavior configurable.
- [x] Add user-configurable retention and automatic expiry for indexed personal data.

### 7. Quality, privacy, and delivery

- [x] Add focused tests for retrieval, memory, tool validation, and persistence.
- [x] Evaluate hybrid retrieval on a representative Turkish synthetic query/document set and calibrate blend and cutoff from measured relevance; do not read the user's personal index for this evaluation.
- [x] Center bounded prompt and citation excerpts around query-matching terms so a relevant sentence near the end of a retrieved chunk is not lost to prefix truncation.
- [x] Chunk long notes, OCR, and finance histories before embedding instead of truncating each source at 24,000 characters; preserve source-level citations and replace each source's chunks atomically.
- [x] Verify Ollama endpoint is loopback-only, remote providers require HTTPS, redirects are blocked, and raw credentials/HTTP error details are not exposed in AI errors/logs.
- [x] Exclude provider API keys and PIN hashes from plaintext JSON backups; retain them only in the password-encrypted `.dalibackup` export.
- [x] Measure cold start, response time, VRAM use, and the configured context size on the target machine.
- [x] Add a local index-size diagnostic that reports document count plus UTF-8 text and serialized embedding payload bytes without returning indexed content.
- [x] Record an actual target-machine index-size measurement using a synthetic corpus; do not inspect personal indexed content for this measurement.
- [x] Publish reviewable assistant increments (v1.7.0 published; continue delivery as remaining roadmap work is completed).

## Related repository plans still open

These are broader Dali workstreams, tracked separately from the AI assistant. Their unchecked items remain open; this roadmap does not mark them complete:

- [ ] Reconcile and execute the foundation, data-integrity, security hygiene, design-system, and app-shell checklist in [`2026-11-28-phase-1-foundation-and-ui-system.md`](superpowers/plans/2026-11-28-phase-1-foundation-and-ui-system.md). Its current unchecked items are grouped under Tasks 1–4; test-writing and test-running steps remain subject to the user's verification request.
- [ ] Reconcile the planning, multi-window, focus, projects, notes, finance, rituals, analytics, and local AI plan in [`2026-11-28-phases-2-to-6-master-plan.md`](superpowers/plans/2026-11-28-phases-2-to-6-master-plan.md). The plan has no completion checkboxes, so its tasks must be compared against the current implementation before being marked done.
- [ ] Reconcile the older feature plan in [`2026-11-16-dali-comprehensive-features.md`](superpowers/plans/2026-11-16-dali-comprehensive-features.md) against the current app; it is an unchecked historical plan and may overlap newer work.
- [ ] Review the acceptance questions and scope in [`Dali_Project_Specification.md`](../Dali_Project_Specification.md) and [`2026-11-28-dali-v1-overhaul-design.md`](superpowers/specs/2026-11-28-dali-v1-overhaul-design.md); these are specifications, not proof that implementation is complete.

## Progress log

- 2026-11-30: Inventory complete. Existing AI only supports one-shot task breakdown, note extraction, and weekly summary; it has no chat history, RAG, or memory. App records are stored in SQLite with a localStorage mirror; clipboard and screenshot metadata are separate native stores.
- 2026-11-30: Started implementation planning. Ollama is the initial local runtime; Qwen3.5-4B is the chat model, with a separate multilingual embedding model for retrieval.
- 2026-11-30: Model setup updated for the RTX 5070 12 GB: Qwen3.5 9B Q4_K_M for thinking-on/general chat, Qwen3.5 4B for thinking-off/quick task operations, and BGE-M3 embeddings. Quick-model requests unload immediately; the main model remains available for two minutes; embeddings unload after use. Default context remains 8K. Settings' thinking-mode explanation reflects the model switch. Ollama 0.40.19 and the selected models were installed; short Turkish inference succeeded on Qwen 9B (52s initial cold load) and Qwen 4B (4.7s first check; 13.9s cold structured task parse). With 9B retained, 4B temporarily raised total GPU memory use to 11.5/12.2 GB; 4B then unloaded, leaving the 9B at 7.0/12.2 GB total. Qwen 2B Q4 was tried for memory headroom but produced an incorrect date/task draft on the same task prompt, so it was rejected for default routing.
- 2026-11-30: Hardened native RAG scope filtering to fail closed. An empty source allow-list now yields no retrieval results instead of implicitly searching all indexed data.
- 2026-11-30: Added streamed local Ollama/OpenAI chat transport, SQLite conversation/message persistence, local data indexing, BGE-M3 embeddings, hybrid semantic/lexical retrieval, OCR indexing for captures, and cited source records. Added Dali assistant workspace and per-source indexing controls. At this implementation point, automatic reindex and backup/restore coverage were still open; later progress entries record their completion.
- 2026-11-30: Added a separate SQLite-backed durable memory store, memory management UI, semantic indexing through the local embedding endpoint, automatic memory retrieval with chat context, and explicit remember/forget chat commands. Memory vectors survive a full application data re-index; stale vectors are removed before updating a memory.
- 2026-11-30: Added a stop-generation control wired to cancellation of in-flight local and OpenAI-compatible HTTP streams, including connection and first-token waits.
- 2026-11-30: Extended JSON/encrypted backups to include AI conversations, messages, citation metadata, and durable memories. AI restore is transactionally validated; memory embeddings are rebuilt locally when Ollama is available. Native SQLite snapshots already include all AI tables and now restore through the normal schema migration path.
- 2026-11-30: Added a structured task proposal flow for explicit “görev/iş/akış ekle” requests. The model only drafts one task; invalid/ambiguous or multi-task requests are declined, the user can edit title/date/project/notes, duplicate and past-date checks run, and the existing TaskProvider service writes only after confirmation. Confirmed actions are recorded in the conversation.
- 2026-11-30: Added opt-in overdue-receivable desktop alerts, including variable-fee “amount not yet known” cases. Alerts respect global notification/quiet-hour settings and deduplicate by client and billing period. Reminder checks now run from the main window to avoid duplicate notifications from the mini widget.
- 2026-11-30: Conversation search now searches message contents as well as titles. The assistant's indexed data search covers clipboard text and locally OCR'd saved captures.
- 2026-11-30: Added opt-in Dali Helper overdue-receivable notifications. They respect the global notification switch and quiet hours, show variable-fee cases without inventing an amount, deduplicate by client/month, and run only in the main window to avoid widget duplicates. Existing task and special-day notifications remain on their established flow.
- 2026-11-30: Added opt-in automatic RAG index refresh. Indexed local collections, clipboard history, and saved capture changes are coalesced before reindexing; work runs only in the main webview and can be toggled from the assistant header.
- 2026-11-30: Added persistent per-conversation summaries for older turns. The latest 12 messages remain in short-term context; older turns are summarized asynchronously into SQLite and included in later prompts. Summaries are included in backups and validated on restore; existing databases receive additive schema migration.
- 2026-11-30: Added a deterministic finance summary tool that reads local records and totals paid client installments, one-time income, and expenses by month and currency. It reports recorded outstanding amounts separately and asks for a month when the request is ambiguous, without inventing exchange rates.
- 2026-11-30: Added local calendar summaries from scheduled tasks and recurring special-day records. Added typed task rescheduling proposals that match against open task IDs, reject invalid/past dates and require an editable confirmation card before moving a task.
- 2026-11-30: Extended local RAG to OCR image entries in clipboard history as well as saved screenshots. OCR caches are pruned against current records during reindex so deleted images do not leave cached text behind.
- 2026-11-30: Added 30/90/365-day or unlimited index retention for clipboard, capture OCR, and activity records. Expired sources are excluded from the next successful reindex, with stale OCR cache text removed while original local source records remain.
- 2026-11-30: Added “Dali’ye bu bölüm hakkında sor” from Today, Calendar, Projects, Finance/Clients, Notes, Clipboard, and Captures. It switches to the assistant with a context-specific draft and leaves sending to the user.
- 2026-11-30: Added undo actions for assistant-created tasks and assistant rescheduling. Undo calls the existing task service, preserves the task event history, refreshes the task UI, and is available from the standard feedback toast.
- 2026-11-30: Tightened AI endpoint validation: Ollama is restricted to loopback HTTP, remote compatible providers require HTTPS, unsupported providers and URL credentials are rejected, and AI/embedding clients do not follow redirects.
- 2026-11-30: Added accessible, live assistant progress labels for RAG/memory retrieval, open-task/date matching, task proposal extraction, and response generation, with a subtle animated activity indicator.
- 2026-11-30: Added user setup and operation documentation in `docs/ai-assistant.md`, covering Ollama/model setup, local data scopes, RAG refresh, memory, confirmations/undo, backups, and known live-verification requirements.
- 2026-11-30: Optimized full-index refresh to reuse stored vectors for unchanged documents, embed only new or content-changed records, update metadata-only changes without a model call, and remove stale documents transactionally.
- 2026-11-30: Isolated retrieved RAG documents and prior chat summaries from the system policy. They are passed as a JSON-encoded untrusted context packet; the system prompt tells the model to ignore instructions inside that packet and answer only the user's latest request.
- 2026-11-30: Completed a privacy-focused transport review. Native and browser-development AI paths reject endpoint credentials/query strings/fragments, block redirects, restrict Ollama to loopback HTTP, and require HTTPS for remote compatible providers. HTTP and connection errors no longer expose raw reqwest details, and background summary failures no longer log raw errors. Installed Ollama 0.40.19 and confirmed local Turkish inference against the selected chat models and embedding endpoint on the RTX 5070 machine. No packet capture was performed; remote-compatible provider behavior remains opt-in and was not sent user data during this check.
- 2026-11-30: Verified legacy snapshot migration and restore against all four real `.db` files from `%APPDATA%/com.dali.desktop/snapshots`. Each source was inspected read-only, copied to an isolated temporary data directory, and restored through the production `dali-db::restore_snapshot` implementation. All four restores returned successfully with `integrity_check=ok`, schema version 1, and all four AI tables present; task/project/client/note records matched the respective snapshot state. Original app data and snapshots were not modified.
- 2026-11-30: Hardened RAG document timestamp normalization so malformed or missing legacy timestamps cannot abort an index refresh; unknown timestamps use a stable epoch value to avoid metadata churn. `npm run build` and `git diff --check` pass.
- 2026-11-30: Lazy-loaded the assistant workspace so its JavaScript and styles are fetched when opened instead of at app startup. Production build output splits the assistant into a 38.56 kB JS chunk (13.63 kB gzip) and 19.44 kB CSS chunk; the main JS bundle fell from 1,039.15 kB (312.29 kB gzip) to 1,000.92 kB (300.10 kB gzip). The overall main chunk still exceeds Vite's 500 kB advisory threshold.
- 2026-11-30: Also lazy-loaded RAG indexing and AI backup services from `TaskProvider`, which is mounted at app startup. The latest production build emits separate 8.78 kB RAG and 4.02 kB backup-service chunks, reducing the main JS to 988.65 kB (296.15 kB gzip). Automatic indexing and backup behavior retain their existing triggers.
- 2026-11-30: Bounded chat prompts against the configured context window: RAG source count scales from two to five with the selected context size, source/summary text is capped, older turns are dropped first, and oversized latest messages are clearly marked when truncated. This prevents long chats or OCR-heavy records from routinely overflowing the default 8K prompt window. Production build and diff checks pass.
- 2026-11-30: Added a local RAG index diagnostic. The assistant reports indexed document count and the UTF-8 size of stored titles/content plus serialized embedding vectors; it does not expose the indexed text. This is a logical payload size and excludes SQLite page/index overhead. A later progress entry records the target-machine synthetic-corpus measurement.
- 2026-11-30: Aligned rolling-summary compaction with the active context window (8 recent messages at 4K, 12 at 8K) and preserve any small unsummarized gap when a conversation's context setting changes, so older turns are not silently omitted.
- 2026-11-30: Persisted the embedding model identity for each RAG document. Existing databases migrate additively; when the configured embedding model differs, the next data-index refresh regenerates source vectors and reindexes saved memories, while search avoids comparing incompatible vectors and uses lexical scores until refresh succeeds.
- 2026-11-30: Made the chat thinking-mode control and Settings description reflect the configured main/quick model names instead of hardcoded 9B/4B labels. This keeps the UI accurate if the user chooses a different local model preset or enters a custom Ollama tag.
- 2026-11-30: Exposed the count of documents whose stored vectors do not match the selected embedding model. The assistant now marks the index as needing refresh (including after restoring an older snapshot) instead of presenting a lexical-only fallback as a fully current semantic index.
- 2026-11-30: Lazy-loaded secondary views and closed-until-open global dialogs/command palette. The production entry chunk fell from 992.25 kB (297.05 kB gzip) to 498.14 kB (157.78 kB gzip); the Vite >500 kB entry-chunk warning is gone. Daily Flow stays eager so the primary screen remains immediate.
- 2026-11-30: Kept RAG indexing/search on loopback Ollama even when chat uses an explicit OpenAI-compatible provider. The index controls and source-scope/privacy controls remain available in that mode, and the UI/docs state that retrieved source passages are sent to the selected remote chat endpoint.
- 2026-11-30: Made assistant citations actionable for local discovery: source chips identify the record type and expand a bounded plain-text preview, useful for checking clipboard text and screenshot OCR without leaving the conversation.
- 2026-11-30: Added direct archive navigation to clipboard and screenshot citations. “Arşivde aç” opens the matching saved record, resetting archive filters first; clipboard images open their full preview and text entries open the full-text dialog. Other cited record types remain preview-only.
- 2026-11-30: Annotated each retrieved citation with its actual retrieval mode. Sources using lexical fallback are labeled separately from vector-semantic hits, including older sources deserialized from saved conversations.
- 2026-11-30: Expanded deterministic finance replies to include per-client received and recorded outstanding amounts when the user asks which institution/client paid or requests a client breakdown. Variable-fee records without a known amount are explicitly labeled as unconfirmed instead of receiving an invented balance. `npm run build` and `git diff --check` pass.
- 2026-11-30: Improved lexical RAG fallback for Turkish: query and document text now use Turkish-aware case normalization (`I`/`İ`) and common conversational stop words are removed before scoring, reducing missed matches from casing and score dilution from query filler. `cargo check --locked` and diff checks pass; ranking quality still needs a real corpus evaluation.
- 2026-11-30: Hardened AI backup import validation: duplicate message/memory IDs, invalid timestamps/fields, oversized citations, and more than 256 MiB of AI text are rejected before the AI-table transaction begins. The UI rejects backup files over 100 MiB before reading them. `cargo check --locked`, `npm run build`, and `git diff --check` pass.
- 2026-11-30: Explicit chat “remember” requests now update an existing exact memory match after Unicode/Turkish case and whitespace normalization instead of creating duplicate semantic records. User-edited distinct memories remain separate. `npm run build` and `git diff --check` pass.
- 2026-11-30: Measured a 100-document synthetic corpus on the target RTX 5070 machine through the installed local BGE-M3 Ollama endpoint. The 1024-dimensional JSON embedding payload was 1,275,871 bytes; UTF-8 titles/content were 30,204 bytes; combined diagnostic payload was 1,306,075 bytes (about 1.25 MiB, 13.1 kB/document). A linear 1,000-document estimate is about 12.45 MiB. No personal index contents or live Dali database were read; SQLite page/index overhead is excluded by the diagnostic's definition.
- 2026-11-30: Moved RAG scope filtering into a parameterized SQLite `WHERE source_type IN (...)` query with a fixed allow-list of supported source types. Empty or unknown-only scopes return immediately, so disabled or invalid sources are not loaded into memory during retrieval. `cargo check --locked` passes.
- 2026-11-30: Run task creation/rescheduling logging independently from the app mutation: if the task write succeeds but saving the confirmation into chat history fails, keep the proposal closed and show that the task action succeeded. This prevents a misleading failure state and accidental duplicate retry. `npm run build` passes.
- 2026-11-30: Replaced assistant native browser confirmation popups for deleting chats/memories, clearing the search index, and creating duplicate tasks with the app's themed accessible confirmation dialog. `npm run build` passes.
- 2026-11-30: Moved the durable-memory manager onto the shared app Modal, replacing its hand-built overlay and enabling the common Escape/backdrop close behavior and styling. `npm run build` passes.
- 2026-11-30: Special-day reminders now enter the daily deduplication list only after the notification service confirms delivery; transient permission or OS notification failures can be retried by the existing reminder loop instead of suppressing the alert for that day. `npm run build` passes.
- 2026-11-30: Improved the shared Modal keyboard behavior used by the assistant memory manager and confirmations: initial focus moves into the topmost modal, Tab/Shift+Tab stay inside it, Escape closes it, and focus returns to the invoking element when it closes. Nested confirmation dialogs take focus priority. `npm run build` passes.
- 2026-11-30: Made conversation search Turkish-aware in the native and browser paths. `İ/ı` casing is normalized correctly, and multi-word searches can match terms across a conversation's title, summary, or separate messages while preserving recency order. `cargo check --locked`, `npm run build`, and `git diff --check` pass.
- 2026-11-30: Clarified BYOK privacy disclosures: remote assistant messages can include matching local RAG snippets and matching durable memory entries, not only the user's current message. Updated Settings, chat badge, and usage documentation.
- 2026-11-30: Audited the app backup paths: `exportData()` removes `ai_settings.api_key` and `pin_hash` for ordinary JSON, while the encrypted export explicitly includes secrets before AES-GCM encryption. The user guide already documents this distinction.
- 2026-11-30: Store only a 1,200-character preview plus a truncation marker for each RAG citation in chat history and backups; the full retrieved passages remain available to the live prompt, and source IDs still open clipboard/capture archives. This avoids duplicating long OCR and note bodies in every answer. `npm run build` passes.
- 2026-11-30: Added a synchronous in-flight lock around task creation and rescheduling proposals so rapid double clicks cannot start duplicate writes before the React busy state renders. Duplicate-task confirmation also holds the lock until the user decides. `npm run build` passes.
- 2026-11-30: Reject empty or mixed-dimension embedding responses before saving documents or memories, preventing apparently successful but unusable semantic indexes. `cargo check --locked` passes.
- 2026-11-30: Replaced per-record 24,000-character truncation with 2,400-character overlapping RAG chunks, preserved canonical source IDs for citations, deduplicated search hits by source, added additive SQLite columns for chunk metadata, and kept index replacement transactional. `npm run build` and `cargo check --locked` pass; a real v1-to-v2 database migration and retrieval quality evaluation remain unverified.
- 2026-11-30: Added an index-format migration warning based on legacy rows, so an existing v1.7.0 index is visibly marked for rebuild while remaining searchable until the new chunked index commits. Runtime migration validation remains open.
- 2026-11-30: Centered the bounded RAG context and persisted citation preview around Turkish-aware query-term matches instead of always taking the start of a chunk. `npm run build` passes; measured relevance still requires a representative corpus.
- 2026-11-30: `cargo check --locked`, `npm run build`, and `git diff --check` pass. Installed models are Qwen3.5 9B Q4_K_M, Qwen3.5 4B, and BGE-M3. The 9B request took 52 seconds on its initial cold load; a subsequent short answer returned in about 5 seconds, and structured 4B task parsing returned in about 14 seconds on a cold load. The 4B model unloads after the request; embeddings also unload after use. The Vite entry-chunk warning was later resolved by lazy-loading secondary views. Focused automated tests, retrieval ranking evaluation on a representative corpus, and reconciliation of the broader Markdown plans remain open.
- 2026-11-30: Published the first reviewable local-assistant increment as GitHub release [v1.7.0](https://github.com/KadirAkyaman/dali/releases/tag/v1.7.0). The signed NSIS installer, updater signature, and `latest.json` were uploaded; `main` points to commit `8bc9d5d` and tag `v1.7.0` resolves to that commit. The official release build completed successfully; user feedback on that release remains pending while local follow-up work proceeds.
- 2026-11-30: Reconciled the older F4 drawer description and the historical MVP exclusions with the current full local-assistant scope. The older Phase 6 release status now records v1.7.0 as shipped while leaving final tests, retrieval evaluation, and branch review open.
- 2026-11-30: Added focused Rust tests for Turkish lexical normalization and calibrated retrieval thresholds, durable-memory validation/upsert/delete and stale-vector cleanup, plus chat message/citation persistence and tool-role rejection. Added TypeScript tests for task proposal date/project allow-list validation and reschedule rejection, and a legacy-v1 AI-index migration test that verifies existing content is retained.
- 2026-11-30: Added `npm run eval:ai-retrieval`, a repeatable BGE-M3 benchmark over 36 synthetic Turkish Dali-like documents and 41 labeled queries (35 answerable, 6 no-answer). A deterministic 27-query calibration / 14-query holdout split selected 0.75 semantic / 0.25 lexical with a 0.47 hybrid cutoff. On the holdout, micro-F1@4 improved from 0.377 to 0.846; the composite objective improved from 0.657 to 0.840. Lexical-only fallback was calibrated separately to a 0.25 cutoff. Evaluation uses only generated benchmark records and never reads the user's personal index. Results are small-corpus directional evidence, not a guarantee for all personal queries.
- 2026-11-30: `npm run build`, AI tool-validation tests (5/5), and `cargo check --locked` passed; the database migration suite passed 5/5. The full Vitest suite has 3 existing unrelated UI failures (two stale app selectors and one `localStorage`-dependent backup test in a non-browser test environment). The Dali native Rust unit-test executable compiles with `cargo test --no-run`, but Windows exits before test discovery with `STATUS_ENTRYPOINT_NOT_FOUND`; the focused Rust tests are therefore committed but not runtime-verified on this host.
- 2026-11-30: Reviewed the Ollama streaming contract against the current transport: the native/local path forwards `message.content` and ignores the separate `message.thinking` field, so private reasoning is not rendered or saved as an assistant answer. The behavior is documented in the user guide; only static inspection was performed.
- 2026-11-30: Kept BGE-M3 resident while sequential 16-item document/memory embedding batches run, then sent `keep_alive: 0` on the final batch. Single-query embedding calls still unload immediately. `cargo check --locked` passes; runtime reindex timing and VRAM measurements remain open.
