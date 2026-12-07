import { DEFAULT_FINANCE_SETTINGS, FinanceSettings } from './finance';
import type { MascotOutfit } from '../features/mascot/mascotEngine';

export type ThemeMode =
  | 'system'
  | 'light'
  | 'dark'
  | 'oled'
  | 'midnight'
  | 'forest'
  | 'amethyst'
  | 'espresso'
  | 'sage'
  | 'slate'
  | 'peach'
  | 'mocha';

export type OptionalModuleKey =
  | 'backlog'
  | 'weekly'
  | 'projects'
  | 'clients'
  | 'institutions'
  | 'institution_content'
  | 'focus'
  | 'habits'
  | 'notes'
  | 'routines'
  | 'analytics'
  | 'special_days'
  | 'media'
  | 'clipboard'
  | 'captures'
  | 'pdf_tools'
  | 'image_tools'
  | 'time_tracker';

export type EnabledModules = Record<OptionalModuleKey, boolean>;

export const DEFAULT_ENABLED_MODULES: EnabledModules = {
  backlog: true,
  weekly: true,
  projects: true,
  clients: true,
  institutions: true,
  institution_content: true,
  focus: true,
  habits: true,
  notes: true,
  routines: true,
  analytics: true,
  special_days: true,
  media: true,
  clipboard: true,
  captures: true,
  pdf_tools: true,
  image_tools: true,
  time_tracker: true,
};

export interface AiAssistantSettings {
  enabled: boolean;
  provider: 'ollama' | 'openai_compatible';
  endpoint: string;
  model: string;
  quick_model?: string;
  model_keep_alive?: string;
  api_key?: string;
  thinking_enabled?: boolean;
  context_window?: number;
  embedding_model?: string;
  index_scopes?: string[];
  memory_scope_configured?: boolean;
  auto_index_enabled?: boolean;
  index_retention_days?: 0 | 30 | 90 | 365;
  work_coach_enabled?: boolean;
  daily_focus_goal_minutes?: number;
  distraction_app_keywords?: string[];
  distraction_warning_minutes?: number;
  weekly_task_warning_threshold?: number;
}

export const DEFAULT_AI_SETTINGS: AiAssistantSettings = {
  enabled: false,
  provider: 'ollama',
  endpoint: 'http://localhost:11434',
  model: 'qwen3.5:9b-q4_K_M',
  quick_model: 'qwen3.5:4b',
  model_keep_alive: '2m',
  api_key: '',
  thinking_enabled: true,
  context_window: 8192,
  embedding_model: 'bge-m3',
  auto_index_enabled: true,
  index_retention_days: 0,
  index_scopes: ['tasks', 'projects', 'calendar', 'institution_content', 'notes', 'habits', 'routines', 'focus', 'finance', 'clipboard', 'captures', 'activity', 'memories'],
  memory_scope_configured: true,
  work_coach_enabled: true,
  daily_focus_goal_minutes: 120,
  distraction_app_keywords: [],
  distraction_warning_minutes: 45,
  weekly_task_warning_threshold: 20,
};

export interface AppSettings {
  theme: ThemeMode;
  auto_rollover_enabled: boolean;
  rollover_time: string; // e.g., "00:00"
  move_completed_to_bottom: boolean;
  notifications_enabled: boolean;
  ai_proactive_receivables_enabled: boolean;
  quiet_hours_enabled: boolean;
  quiet_hours_start: string; // "22:00"
  quiet_hours_end: string; // "08:00"
  week_starts_on: 0 | 1; // 0: Pazar, 1: Pazartesi
  time_format: '24h' | '12h';
  launch_on_startup: boolean;
  last_active_date: string; // YYYY-MM-DD

  // Masaüstü Mini Widget Ayarları
  widget_opacity: number; // 20 - 100
  widget_always_on_top: boolean;
  widget_size: 'compact' | 'standard' | 'large';
  widget_show_routines: boolean;
  widget_only_pending: boolean;

  // Masaüstü Maskotu Ayarları
  mascot_enabled?: boolean;
  mascot_roam?: boolean;
  mascot_bubbles?: boolean;
  mascot_scale?: number; // 0.55 - 1.15
  mascot_outfit?: MascotOutfit;

  // Faz 2–6 Ayarları
  global_capture_shortcut: string;
  sidebar_collapsed: boolean;
  enabled_modules: EnabledModules;
  onboarding_completed: boolean;
  pin_lock_enabled: boolean;
  pin_hash: string | null;
  daily_shutdown_enabled: boolean;
  daily_shutdown_time: string;
  ai_settings: AiAssistantSettings;
  finance_settings?: FinanceSettings;
}

export const DEFAULT_APP_SETTINGS: AppSettings = {
  theme: 'system',
  auto_rollover_enabled: true,
  rollover_time: '00:00',
  move_completed_to_bottom: true,
  notifications_enabled: true,
  ai_proactive_receivables_enabled: false,
  quiet_hours_enabled: false,
  quiet_hours_start: '22:00',
  quiet_hours_end: '08:00',
  week_starts_on: 1,
  time_format: '24h',
  launch_on_startup: false,
  last_active_date: '',

  // Varsayılan Widget Değerleri
  widget_opacity: 96,
  widget_always_on_top: true,
  widget_size: 'standard',
  widget_show_routines: true,
  widget_only_pending: false,

  // Masaüstü Maskotu Varsayılanları
  mascot_enabled: true,
  mascot_roam: true,
  mascot_bubbles: true,
  mascot_scale: 0.85,
  mascot_outfit: 'artist',

  global_capture_shortcut: 'Ctrl+Space',
  sidebar_collapsed: false,
  enabled_modules: { ...DEFAULT_ENABLED_MODULES },
  onboarding_completed: false,
  pin_lock_enabled: false,
  pin_hash: null,
  daily_shutdown_enabled: true,
  daily_shutdown_time: '18:00',
  ai_settings: { ...DEFAULT_AI_SETTINGS },
  finance_settings: { ...DEFAULT_FINANCE_SETTINGS },
};
