export type AppFocusCategory = 'productive' | 'neutral' | 'distracting';

export const APP_CATEGORY_LABELS: Record<AppFocusCategory, string> = {
  productive: 'Verimli',
  neutral: 'Nötr',
  distracting: 'Dikkat Dağıtıcı',
};

const STORAGE_KEY = 'dali_activity_app_categories';

const PRODUCTIVE_KEYWORDS = [
  'code',
  'cursor',
  'idea',
  'webstorm',
  'pycharm',
  'devenv',
  'excel',
  'winword',
  'powerpnt',
  'figma',
  'photoshop',
  'illustrator',
  'indesign',
  'premiere',
  'afterfx',
  'davinci',
  'blender',
  'acrobat',
  'acrord32',
  'dali',
  'notion',
  'obsidian',
  'postman',
  'insomnia',
  'windowsterminal',
  'powershell',
  'pwsh',
  'cmd',
  'git',
  'docker',
  'dbeaver',
  'datagrip',
  'notepad++',
  'sublime_text',
  'antigravity',
];

const DISTRACTING_KEYWORDS = [
  'steam',
  'epicgames',
  'riotclient',
  'league of legends',
  'leagueclient',
  'valorant',
  'discord',
  'spotify',
  'netflix',
  'twitch',
  'tiktok',
  'instagram',
  'battle.net',
  'origin',
  'eaapp',
  'ubisoft',
];

export interface ActivityAppInput {
  app_name: string;
  display_name: string;
  seconds: number;
}

export interface DailyFocusScore {
  score: number;
  grade: string;
  tone: 'excellent' | 'good' | 'balanced' | 'low';
  totalSeconds: number;
  productiveSeconds: number;
  neutralSeconds: number;
  distractingSeconds: number;
  productivePercent: number;
  neutralPercent: number;
  distractingPercent: number;
  topProductive: ActivityAppInput | null;
  topDistraction: ActivityAppInput | null;
}

export function normalizeAppKey(appName: string): string {
  return appName.trim().toLowerCase().replace(/\.exe$/i, '');
}

export function getDefaultAppCategory(appName: string, displayName = ''): AppFocusCategory {
  const haystack = `${normalizeAppKey(appName)} ${displayName.toLowerCase()}`;
  if (DISTRACTING_KEYWORDS.some((kw) => haystack.includes(kw))) {
    return 'distracting';
  }
  if (PRODUCTIVE_KEYWORDS.some((kw) => haystack.includes(kw))) {
    return 'productive';
  }
  return 'neutral';
}

export function loadAppCategoryOverrides(): Record<string, AppFocusCategory> {
  if (typeof localStorage === 'undefined') return {};
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveAppCategoryOverrides(overrides: Record<string, AppFocusCategory>): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(overrides));
  } catch {
    // ignore
  }
}

export function resolveAppCategory(
  appName: string,
  displayName: string,
  overrides: Record<string, AppFocusCategory>
): AppFocusCategory {
  const key = normalizeAppKey(appName);
  if (overrides[key]) return overrides[key];
  return getDefaultAppCategory(appName, displayName);
}

export function computeDailyFocusScore(
  apps: ActivityAppInput[],
  overrides: Record<string, AppFocusCategory> = {}
): DailyFocusScore {
  let productiveSeconds = 0;
  let neutralSeconds = 0;
  let distractingSeconds = 0;
  let topProductive: ActivityAppInput | null = null;
  let topDistraction: ActivityAppInput | null = null;

  for (const app of apps) {
    if (!app.seconds || app.seconds <= 0) continue;
    const cat = resolveAppCategory(app.app_name, app.display_name, overrides);
    if (cat === 'productive') {
      productiveSeconds += app.seconds;
      if (!topProductive || app.seconds > topProductive.seconds) {
        topProductive = app;
      }
    } else if (cat === 'distracting') {
      distractingSeconds += app.seconds;
      if (!topDistraction || app.seconds > topDistraction.seconds) {
        topDistraction = app;
      }
    } else {
      neutralSeconds += app.seconds;
    }
  }

  const totalSeconds = productiveSeconds + neutralSeconds + distractingSeconds;
  if (totalSeconds === 0) {
    return {
      score: 0,
      grade: 'Veri Bekleniyor',
      tone: 'balanced',
      totalSeconds: 0,
      productiveSeconds: 0,
      neutralSeconds: 0,
      distractingSeconds: 0,
      productivePercent: 0,
      neutralPercent: 0,
      distractingPercent: 0,
      topProductive: null,
      topDistraction: null,
    };
  }

  const weighted = productiveSeconds * 1.0 + neutralSeconds * 0.5;
  const score = Math.max(0, Math.min(100, Math.round((weighted / totalSeconds) * 100)));

  const productivePercent = Math.round((productiveSeconds / totalSeconds) * 100);
  const distractingPercent = Math.round((distractingSeconds / totalSeconds) * 100);
  const neutralPercent = Math.max(0, 100 - productivePercent - distractingPercent);

  let grade = 'Dağınık Odak';
  let tone: DailyFocusScore['tone'] = 'low';
  if (score >= 80) {
    grade = 'Mükemmel Odak';
    tone = 'excellent';
  } else if (score >= 65) {
    grade = 'Güçlü Odak';
    tone = 'good';
  } else if (score >= 45) {
    grade = 'Dengeli Gün';
    tone = 'balanced';
  }

  return {
    score,
    grade,
    tone,
    totalSeconds,
    productiveSeconds,
    neutralSeconds,
    distractingSeconds,
    productivePercent,
    neutralPercent,
    distractingPercent,
    topProductive,
    topDistraction,
  };
}
