export type SpecialDayCategory =
  | 'birthday'
  | 'anniversary'
  | 'holiday'
  | 'memorial'
  | 'work'
  | 'other';

export interface SpecialDay {
  id: string;
  title: string;
  date: string; // 'YYYY-MM-DD' (or '2000-MM-DD' when imported without year)
  recurring_yearly: boolean;
  category: SpecialDayCategory;
  person_or_tag?: string | null;
  notes?: string | null;
  color?: string | null;
  created_at: string;
}

export interface SpecialDayCategoryMeta {
  label: string;
  color: string;
}

export const SPECIAL_DAY_CATEGORIES: Record<SpecialDayCategory, SpecialDayCategoryMeta> = {
  birthday: { label: 'Doğum Günü', color: '#ec4899' },
  anniversary: { label: 'Yıldönümü', color: '#8b5cf6' },
  holiday: { label: 'Resmi / Tatil', color: '#10b981' },
  memorial: { label: 'Anma Günü', color: '#f59e0b' },
  work: { label: 'İş & Lansman', color: '#3b82f6' },
  other: { label: 'Diğer', color: '#6366f1' },
};
