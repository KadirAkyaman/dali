export interface DaliNote {
  id: string;
  title: string;
  content: string;
  dateStr: string; // 'YYYY-MM-DD'
  updatedAt: number;
  tags?: string[];
  pinned?: boolean;
  project_id?: string | null;
  client_id?: string | null;
  is_template?: boolean;
}

export interface NoteTemplate {
  id: string;
  label: string;
  title: string;
  tags: string[];
  content: string;
}

export const NOTE_TEMPLATES: NoteTemplate[] = [
  {
    id: 'tpl-meeting',
    label: 'Toplantı Notu',
    title: 'Toplantı Notları',
    tags: ['toplantı'],
    content: `# Toplantı Notları

- **Katılımcılar:** 
- **Tarih:** 

## Gündem & Kararlar
- 

## Aksiyon Adımları
- [ ] Takip e-postası gönder
- [ ] Sonraki adım tarihini belirle`,
  },
  {
    id: 'tpl-brief',
    label: 'Proje Özeti',
    title: 'Proje Başlangıç Özeti',
    tags: ['proje', 'plan'],
    content: `# Proje Kapsamı

> Amaç: Bu doküman teslimat kapsamını ve kilometre taşlarını özetler.

| Faz | Teslimat | Durum |
| :--- | :--- | :--- |
| Faz 1 | Tasarım & Mimari | Açık |
| Faz 2 | Geliştirme | Bekliyor |

## Açık Sorular
- [ ] Kapsam onayı al`,
  },
  {
    id: 'tpl-daily',
    label: 'Günlük Yansıma',
    title: 'Günlük Yansıma',
    tags: ['günlük'],
    content: `# Günün Özeti

## Bugün Ne Başardım?
- 

## Yarın İçin Tek Odak
- [ ] `,
  },
];

export interface SlashCommand {
  id: string;
  command: string;
  label: string;
  description: string;
  iconName: string;
  snippet: string;
}

export const SLASH_COMMANDS: SlashCommand[] = [
  {
    id: 'h1',
    command: '/h1',
    label: 'Büyük Başlık (H1)',
    description: 'En belirgin ana bölüm başlığı',
    iconName: 'heading',
    snippet: '# ',
  },
  {
    id: 'h2',
    command: '/h2',
    label: 'Orta Başlık (H2)',
    description: 'Alt bölüm başlığı',
    iconName: 'heading',
    snippet: '## ',
  },
  {
    id: 'h3',
    command: '/h3',
    label: 'Küçük Başlık (H3)',
    description: 'Küçük alt başlık',
    iconName: 'heading',
    snippet: '### ',
  },
  {
    id: 'bullet',
    command: '/b',
    label: 'Madde Listesi',
    description: 'Noktalı liste oluştur',
    iconName: 'list',
    snippet: '- ',
  },
  {
    id: 'number',
    command: '/n',
    label: 'Numaralı Liste',
    description: 'Sıralı 1, 2, 3 listesi',
    iconName: 'list-ordered',
    snippet: '1. ',
  },
  {
    id: 'todo',
    command: '/t',
    label: 'Yapılacak Kutusu',
    description: 'İşaretlenebilir görev maddesi',
    iconName: 'check-square',
    snippet: '[ ] ',
  },
  {
    id: 'quote',
    command: '/q',
    label: 'Alıntı Bloğu',
    description: 'Vurgulu alıntı veya düşünce',
    iconName: 'quote',
    snippet: '> ',
  },
  {
    id: 'code',
    command: '/c',
    label: 'Kod / Blok',
    description: 'Teknik veya biçimlendirilmiş metin',
    iconName: 'code',
    snippet: '```\n\n```',
  },
  {
    id: 'divider',
    command: '/div',
    label: 'Ayraç Çizgisi',
    description: 'Bölümleri ayıran yatay çizgi',
    iconName: 'minus',
    snippet: '\n---\n',
  },
  {
    id: 'time',
    command: '/d',
    label: 'Tarih & Saat Damgası',
    description: 'Şu anki zamanı ekle',
    iconName: 'clock',
    snippet: '', // dynamically calculated
  },
];
