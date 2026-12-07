import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Cake,
  CalendarHeart,
  Download,
  Edit2,
  FileSpreadsheet,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { MONTH_NAMES_TR } from '../../types/client';
import {
  SPECIAL_DAY_CATEGORIES,
  SpecialDay,
  SpecialDayCategory,
} from '../../types/specialDay';
import { localSpecialDayRepository } from '../../repositories/localSpecialDayRepository';
import {
  CsvColumnMapping,
  detectCsvStructure,
  evaluateSpecialDays,
  exportSpecialDaysToCsv,
  importSpecialDaysFromParsedCsv,
} from '../../domain/specialDays/specialDayService';
import { useTasks } from '../../app/providers/TaskProvider';
import { useDialog } from '../../app/providers/DialogProvider';
import { PageHeader } from '../../components/ui/PageHeader';
import { Card } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { EmptyState } from '../../components/ui/EmptyState';
import styles from './SpecialDaysView.module.css';
import { ModernSelect } from '../../components/ui/ModernSelect';

const COLOR_PALETTE = [
  '#ec4899',
  '#8b5cf6',
  '#6366f1',
  '#3b82f6',
  '#10b981',
  '#f59e0b',
  '#ef4444',
  '#14b8a6',
];

const SAMPLE_CSV = `Ad / Etkinlik;Tarih;Kategori;Kişi / Etiket;Not
Annemin Doğum Günü;14.05.1972;Doğum Günü;Aile;Çiçek ve kahvaltı planı
Evlilik Yıldönümü;22/09/2021;Yıldönümü;Özel;Akşam yemeği rezervasyonu
Cumhuriyet Bayramı;29 Ekim;Resmi / Tatil;Ulusal;Resmi tatil
Ürün Lansman Yıldönümü;2025-11-30;İş & Lansman;Dali;v1 kutlaması`;

export const SpecialDaysView: React.FC = () => {
  const { todayStr, setFeedback } = useTasks();
  const { confirm } = useDialog();

  const [days, setDays] = useState<SpecialDay[]>([]);
  const [viewMode, setViewMode] = useState<'cards' | 'calendar'>('cards');
  const [categoryFilter, setCategoryFilter] = useState<SpecialDayCategory | 'all'>('all');
  const [query, setQuery] = useState('');

  // Manuel modal
  const [formOpen, setFormOpen] = useState(false);
  const [editingDay, setEditingDay] = useState<SpecialDay | null>(null);
  const [formTitle, setFormTitle] = useState('');
  const [formDate, setFormDate] = useState(todayStr);
  const [formCategory, setFormCategory] = useState<SpecialDayCategory>('birthday');
  const [formRecurring, setFormRecurring] = useState(true);
  const [formPerson, setFormPerson] = useState('');
  const [formNotes, setFormNotes] = useState('');
  const [formColor, setFormColor] = useState(SPECIAL_DAY_CATEGORIES.birthday.color);

  // CSV Import Studio modal
  const [csvOpen, setCsvOpen] = useState(false);
  const [csvRawText, setCsvRawText] = useState('');
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [deduplicateImport, setDeduplicateImport] = useState(true);
  const [mapping, setMapping] = useState<CsvColumnMapping>({
    titleCol: 0,
    dateCol: 1,
    categoryCol: null,
    personCol: null,
    notesCol: null,
    recurringDefault: true,
  });
  const fileInputRef = useRef<HTMLInputElement>(null);

  const refresh = useCallback(() => {
    setDays(localSpecialDayRepository.getSpecialDays());
  }, []);

  const notifyChanged = () => {
    window.dispatchEvent(new CustomEvent('dali:special-days-changed'));
  };

  useEffect(() => {
    refresh();
    window.addEventListener('dali:storage-synced', refresh);
    return () => window.removeEventListener('dali:storage-synced', refresh);
  }, [refresh]);

  const evaluated = useMemo(() => evaluateSpecialDays(days, todayStr), [days, todayStr]);

  const heroEntry = useMemo(
    () => evaluated.find((e) => e.daysUntil >= 0) || evaluated[0] || null,
    [evaluated]
  );

  const stats = useMemo(() => {
    const currentMonth = todayStr.slice(5, 7);
    const alertCount = evaluated.filter((e) => e.isWithinAlertWindow).length;
    const thisMonthCount = evaluated.filter(
      (e) => e.nextOccurrence.slice(5, 7) === currentMonth
    ).length;
    const recurringCount = days.filter((d) => d.recurring_yearly).length;
    return {
      total: days.length,
      alertCount,
      thisMonthCount,
      recurringCount,
    };
  }, [days, evaluated, todayStr]);

  const filtered = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('tr-TR');
    return evaluated.filter(({ item }) => {
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        item.title.toLocaleLowerCase('tr-TR').includes(q) ||
        (item.person_or_tag || '').toLocaleLowerCase('tr-TR').includes(q) ||
        (item.notes || '').toLocaleLowerCase('tr-TR').includes(q)
      );
    });
  }, [evaluated, categoryFilter, query]);

  const detectedCsv = useMemo(() => detectCsvStructure(csvRawText), [csvRawText]);

  useEffect(() => {
    if (csvRawText.trim()) {
      setMapping(detectedCsv.suggestedMapping);
    }
  }, [csvRawText, detectedCsv.suggestedMapping]);

  const csvPreview = useMemo(
    () => importSpecialDaysFromParsedCsv(detectedCsv.rows, mapping),
    [detectedCsv.rows, mapping]
  );

  const openCreateModal = () => {
    setEditingDay(null);
    setFormTitle('');
    setFormDate(todayStr);
    setFormCategory('birthday');
    setFormRecurring(true);
    setFormPerson('');
    setFormNotes('');
    setFormColor(SPECIAL_DAY_CATEGORIES.birthday.color);
    setFormOpen(true);
  };

  const openEditModal = (day: SpecialDay) => {
    setEditingDay(day);
    setFormTitle(day.title);
    setFormDate(day.date);
    setFormCategory(day.category);
    setFormRecurring(day.recurring_yearly);
    setFormPerson(day.person_or_tag || '');
    setFormNotes(day.notes || '');
    setFormColor(day.color || SPECIAL_DAY_CATEGORIES[day.category].color);
    setFormOpen(true);
  };

  const handleSaveDay = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTitle.trim() || !formDate) return;

    const payload = {
      title: formTitle.trim(),
      date: formDate,
      recurring_yearly: formRecurring,
      category: formCategory,
      person_or_tag: formPerson.trim() || null,
      notes: formNotes.trim() || null,
      color: formColor,
    };

    if (editingDay) {
      localSpecialDayRepository.updateSpecialDay(editingDay.id, payload);
      setFeedback('Özel gün güncellendi.');
    } else {
      localSpecialDayRepository.createSpecialDay(payload);
      setFeedback('Özel gün eklendi.');
    }
    setFormOpen(false);
    refresh();
    notifyChanged();
  };

  const handleDeleteDay = async (day: SpecialDay) => {
    const ok = await confirm({
      title: 'Özel Günü Sil',
      message: `"${day.title}" kaydını silmek istiyor musunuz?`,
      confirmLabel: 'Sil',
      cancelLabel: 'Vazgeç',
      tone: 'danger',
    });
    if (!ok) return;
    localSpecialDayRepository.deleteSpecialDay(day.id);
    setFeedback('Özel gün silindi.');
    refresh();
    notifyChanged();
  };

  const handleCsvFileSelected = async (file: File) => {
    const text = await file.text();
    setCsvRawText(text);
  };

  const handleConfirmCsvImport = () => {
    if (csvPreview.valid.length === 0) return;
    const res = localSpecialDayRepository.importMany(csvPreview.valid, deduplicateImport);
    setFeedback(
      `${res.addedCount} özel gün içe aktarıldı${
        res.skippedCount > 0 ? ` (${res.skippedCount} mükerrer atlandı)` : ''
      }.`
    );
    setCsvOpen(false);
    setCsvRawText('');
    refresh();
    notifyChanged();
  };

  const handleDownloadSampleCsv = () => {
    const blob = new Blob([`\uFEFF${SAMPLE_CSV}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Ornek_Ozel_Gunler.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportCsv = () => {
    const csv = exportSpecialDaysToCsv(days);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Dali_Ozel_Gunler_${todayStr}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className={styles.container}>
      <PageHeader
        eyebrow="KUTLAMALAR & HATIRLATICILAR"
        title="Özel Günler"
        subtitle="Doğum günleri, yıldönümleri ve önemli tarihler için esnek CSV aktarımı ve kalıcı geri sayım uyarıları."
        icon={<CalendarHeart size={20} />}
        actions={
          <div className={styles.headerActions}>
            {days.length > 0 && (
              <Button
                variant="ghost"
                size="sm"
                icon={<Download size={14} />}
                onClick={handleExportCsv}
              >
                CSV Dışa Aktar
              </Button>
            )}
            <Button
              variant="secondary"
              size="sm"
              icon={<FileSpreadsheet size={15} />}
              onClick={() => setCsvOpen(true)}
            >
              CSV İçe Aktar
            </Button>
            <Button
              variant="primary"
              size="sm"
              icon={<Plus size={15} />}
              onClick={openCreateModal}
            >
              Özel Gün Ekle
            </Button>
          </div>
        }
      />

      {heroEntry && (
        <div
          className={styles.heroCard}
          style={{
            ['--hero-color' as string]:
              heroEntry.item.color ||
              SPECIAL_DAY_CATEGORIES[heroEntry.item.category].color,
          }}
        >
          <div className={styles.heroCopy}>
            <span className={styles.heroEyebrow}>
              <Sparkles size={13} />{' '}
              {heroEntry.isToday ? 'BUGÜN KUTLAMA GÜNÜ' : 'SIRADAKİ EN YAKIN ÖZEL GÜN'}
            </span>
            <h2 className={styles.heroTitle}>
              {heroEntry.item.title}
              {heroEntry.yearsCount ? ` · ${heroEntry.yearsCount}. Yıl` : ''}
            </h2>
            <span className={styles.heroSub}>
              {heroEntry.displayDateLabel} ·{' '}
              {SPECIAL_DAY_CATEGORIES[heroEntry.item.category].label}
              {heroEntry.item.notes ? ` — ${heroEntry.item.notes}` : ''}
            </span>
          </div>

          <div className={styles.heroCountdownBox}>
            <span className={styles.heroDaysNum}>
              {heroEntry.isToday ? 'BUGÜN' : heroEntry.daysUntil}
            </span>
            <span className={styles.heroDaysLabel}>
              {heroEntry.isToday
                ? 'Kutlama Günü'
                : heroEntry.daysUntil === 1
                  ? 'Gün Kaldı'
                  : 'Gün Kaldı'}
            </span>
          </div>
        </div>
      )}

      <div className={styles.kpiGrid}>
        <Card className={styles.kpiCard}>
          <span className={styles.kpiLabel}>Toplam Özel Gün</span>
          <span className={styles.kpiValue}>{stats.total}</span>
        </Card>
        <Card className={styles.kpiCard}>
          <span className={styles.kpiLabel}>Aktif Uyarı (0–2 Gün)</span>
          <span className={styles.kpiValue} style={{ color: 'var(--accent)' }}>
            {stats.alertCount}
          </span>
        </Card>
        <Card className={styles.kpiCard}>
          <span className={styles.kpiLabel}>Bu Ay</span>
          <span className={styles.kpiValue}>{stats.thisMonthCount}</span>
        </Card>
        <Card className={styles.kpiCard}>
          <span className={styles.kpiLabel}>Yıllık Tekrarlı</span>
          <span className={styles.kpiValue}>{stats.recurringCount}</span>
        </Card>
      </div>

      <div className={styles.toolbar}>
        <div className={styles.filterPills}>
          <button
            type="button"
            className={`${styles.filterPill} ${
              categoryFilter === 'all' ? styles.filterPillActive : ''
            }`}
            onClick={() => setCategoryFilter('all')}
          >
            Tümü ({days.length})
          </button>
          {(Object.entries(SPECIAL_DAY_CATEGORIES) as [SpecialDayCategory, { label: string; color: string }][]).map(
            ([key, meta]) => (
              <button
                key={key}
                type="button"
                className={`${styles.filterPill} ${
                  categoryFilter === key ? styles.filterPillActive : ''
                }`}
                onClick={() => setCategoryFilter(key)}
              >
                <span
                  style={{
                    width: 7,
                    height: 7,
                    borderRadius: '50%',
                    backgroundColor: meta.color,
                  }}
                />
                {meta.label}
              </button>
            )
          )}
        </div>

        <div className={styles.toolbarRight}>
          <div className={styles.searchWrap}>
            <Search size={14} className={styles.searchIcon} />
            <input
              type="text"
              className={styles.searchInput}
              placeholder="Özel gün veya kişi ara..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <SegmentedControl
            value={viewMode}
            onChange={setViewMode}
            options={[
              { value: 'cards', label: 'Kartlar' },
              { value: 'calendar', label: '12 Ay' },
            ]}
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Cake size={26} />}
          title={days.length === 0 ? 'Henüz özel gün eklenmemiş' : 'Filtreyle eşleşen gün bulunamadı'}
          description="İstediğin formattaki CSV dosyasını yükle veya manuel özel gün ekleyerek 2 gün önceden tüm sayfalarda canlı bildirim almaya başla."
          action={
            days.length === 0 ? (
              <div style={{ display: 'flex', gap: 8 }}>
                <Button variant="secondary" icon={<Upload size={14} />} onClick={() => setCsvOpen(true)}>
                  CSV Yükle
                </Button>
                <Button variant="primary" icon={<Plus size={14} />} onClick={openCreateModal}>
                  İlk Özel Günü Ekle
                </Button>
              </div>
            ) : undefined
          }
        />
      ) : viewMode === 'cards' ? (
        <div className={styles.cardsGrid}>
          {filtered.map((entry) => {
            const { item, daysUntil, isToday, isWithinAlertWindow, displayDateLabel, yearsCount } =
              entry;
            const catMeta = SPECIAL_DAY_CATEGORIES[item.category];
            const cardColor = item.color || catMeta.color;

            return (
              <Card
                key={item.id}
                className={`${styles.dayCard} ${isToday ? styles.dayCardToday : ''}`}
                style={{ ['--card-accent' as string]: cardColor }}
              >
                <div className={styles.dayCardTop}>
                  <div className={styles.dayTitleBlock}>
                    <span className={styles.dayTitle}>{item.title}</span>
                    <span className={styles.dayDateMeta}>
                      {displayDateLabel}
                      {yearsCount ? ` · ${yearsCount}. yıl` : ''}
                      {item.person_or_tag ? ` · ${item.person_or_tag}` : ''}
                    </span>
                  </div>

                  <span
                    className={`${styles.daysChip} ${
                      isToday
                        ? styles.daysChipToday
                        : isWithinAlertWindow
                          ? styles.daysChipSoon
                          : ''
                    }`}
                  >
                    {isToday
                      ? 'BUGÜN!'
                      : daysUntil === 1
                        ? 'Yarın'
                        : daysUntil > 0
                          ? `${daysUntil} gün`
                          : 'Geçti'}
                  </span>
                </div>

                {item.notes && <p className={styles.dayNotes}>{item.notes}</p>}

                <div className={styles.dayCardFooter}>
                  <div className={styles.dayTagsRow}>
                    <Badge>{catMeta.label}</Badge>
                    {item.recurring_yearly && <Badge tone="accent">Her Yıl</Badge>}
                  </div>
                  <div className={styles.cardActions}>
                    <button
                      type="button"
                      className={styles.iconBtn}
                      aria-label="Düzenle"
                      onClick={() => openEditModal(item)}
                    >
                      <Edit2 size={13} />
                    </button>
                    <button
                      type="button"
                      className={styles.iconBtnDanger}
                      aria-label="Sil"
                      onClick={() => handleDeleteDay(item)}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      ) : (
        <div className={styles.monthsGrid}>
          {MONTH_NAMES_TR.map((mName, mIdx) => {
            const monthNum = String(mIdx + 1).padStart(2, '0');
            const monthEntries = filtered.filter(
              (e) => e.nextOccurrence.slice(5, 7) === monthNum
            );
            return (
              <Card key={mName} className={styles.monthBox}>
                <div className={styles.monthHeader}>
                  <span>{mName}</span>
                  <Badge>{monthEntries.length}</Badge>
                </div>
                {monthEntries.length === 0 ? (
                  <span style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>Kayıt yok</span>
                ) : (
                  <div className={styles.monthItems}>
                    {monthEntries.map((entry) => {
                      const c =
                        entry.item.color ||
                        SPECIAL_DAY_CATEGORIES[entry.item.category].color;
                      return (
                        <div key={entry.item.id} className={styles.monthRow}>
                          <span className={styles.monthRowLeft}>
                            <span className={styles.monthDot} style={{ backgroundColor: c }} />
                            <span>{entry.item.title}</span>
                          </span>
                          <span style={{ color: 'var(--text-secondary)', fontVariantNumeric: 'tabular-nums' }}>
                            {entry.nextOccurrence.slice(8, 10)}.{monthNum}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      {/* Profesyonel CSV İçe Aktarma Stüdyosu */}
      <Modal
        isOpen={csvOpen}
        onClose={() => setCsvOpen(false)}
        title="Akıllı CSV İçe Aktarma Stüdyosu"
        subtitle="Virgül (,), noktalı virgül (;) veya sekme ayrılmış tüm CSV/TSV formatlarını ve Türkçe/İngilizce tarih biçimlerini otomatik tanır."
        size="xl"
        footer={
          <>
            <Button variant="ghost" icon={<Download size={14} />} onClick={handleDownloadSampleCsv}>
              Örnek CSV İndir
            </Button>
            <Button variant="secondary" onClick={() => setCsvOpen(false)}>
              Vazgeç
            </Button>
            <Button
              variant="primary"
              disabled={csvPreview.valid.length === 0}
              onClick={handleConfirmCsvImport}
            >
              {csvPreview.valid.length} Özel Günü İçe Aktar
            </Button>
          </>
        }
      >
        <div className={styles.csvStudio}>
          <div
            className={`${styles.dropZone} ${isDraggingFile ? styles.dropZoneActive : ''}`}
            onClick={() => fileInputRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              setIsDraggingFile(true);
            }}
            onDragLeave={() => setIsDraggingFile(false)}
            onDrop={async (e) => {
              e.preventDefault();
              setIsDraggingFile(false);
              const f = e.dataTransfer.files?.[0];
              if (f) await handleCsvFileSelected(f);
            }}
          >
            <Upload size={22} color="var(--accent)" />
            <strong>CSV dosyasını buraya sürükle veya seçmek için tıkla</strong>
            <span>
              Desteklenen tarihler: 14.05.1995, 29/11/2026, 2026-11-30, 14.05, 29 Ekim, 14 Mayıs 1998
            </span>
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,.tsv,.txt"
              style={{ display: 'none' }}
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (f) await handleCsvFileSelected(f);
              }}
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)' }}>
              Veya CSV içeriğini doğrudan yapıştır:
            </span>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setCsvRawText(SAMPLE_CSV)}
            >
              Örnek Veri Yükle
            </Button>
          </div>

          <textarea
            className={styles.csvPaste}
            value={csvRawText}
            onChange={(e) => setCsvRawText(e.target.value)}
            placeholder="Ad;Tarih;Kategori;Not&#10;Annemin Doğum Günü;14.05.1972;Doğum Günü;Çiçek al"
          />

          {detectedCsv.headers.length > 0 && (
            <>
              <div className={styles.mapperGrid}>
                <div className={styles.mapperField}>
                  <label>Başlık / İsim Sütunu</label>
                  <ModernSelect
                    fullWidth
                    size="sm"
                    ariaLabel="Başlık veya İsim Sütunu"
                    value={String(mapping.titleCol)}
                    onChange={(val) => setMapping((m) => ({ ...m, titleCol: Number(val) }))}
                    options={detectedCsv.headers.map((h, i) => ({ value: String(i), label: h }))}
                  />
                </div>

                <div className={styles.mapperField}>
                  <label>Tarih Sütunu</label>
                  <ModernSelect
                    fullWidth
                    size="sm"
                    ariaLabel="Tarih Sütunu"
                    value={String(mapping.dateCol)}
                    onChange={(val) => setMapping((m) => ({ ...m, dateCol: Number(val) }))}
                    options={detectedCsv.headers.map((h, i) => ({ value: String(i), label: h }))}
                  />
                </div>

                <div className={styles.mapperField}>
                  <label>Kategori Sütunu</label>
                  <ModernSelect
                    fullWidth
                    size="sm"
                    ariaLabel="Kategori Sütunu"
                    value={mapping.categoryCol === null ? '' : String(mapping.categoryCol)}
                    onChange={(val) =>
                      setMapping((m) => ({
                        ...m,
                        categoryCol: val === '' ? null : Number(val),
                      }))
                    }
                    options={[
                      { value: '', label: 'Otomatik Tahmin' },
                      ...detectedCsv.headers.map((h, i) => ({ value: String(i), label: h })),
                    ]}
                  />
                </div>

                <div className={styles.mapperField}>
                  <label>Kişi / Etiket Sütunu</label>
                  <ModernSelect
                    fullWidth
                    size="sm"
                    ariaLabel="Kişi veya Etiket Sütunu"
                    value={mapping.personCol === null ? '' : String(mapping.personCol)}
                    onChange={(val) =>
                      setMapping((m) => ({
                        ...m,
                        personCol: val === '' ? null : Number(val),
                      }))
                    }
                    options={[
                      { value: '', label: 'Yok' },
                      ...detectedCsv.headers.map((h, i) => ({ value: String(i), label: h })),
                    ]}
                  />
                </div>

                <div className={styles.mapperField}>
                  <label>Not Sütunu</label>
                  <ModernSelect
                    fullWidth
                    size="sm"
                    ariaLabel="Not Sütunu"
                    value={mapping.notesCol === null ? '' : String(mapping.notesCol)}
                    onChange={(val) =>
                      setMapping((m) => ({
                        ...m,
                        notesCol: val === '' ? null : Number(val),
                      }))
                    }
                    options={[
                      { value: '', label: 'Yok' },
                      ...detectedCsv.headers.map((h, i) => ({ value: String(i), label: h })),
                    ]}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap' }}>
                <label className={styles.checkboxRow}>
                  <input
                    type="checkbox"
                    checked={mapping.recurringDefault}
                    onChange={(e) =>
                      setMapping((m) => ({ ...m, recurringDefault: e.target.checked }))
                    }
                  />
                  <span>Her yıl otomatik tekrarla</span>
                </label>

                <label className={styles.checkboxRow}>
                  <input
                    type="checkbox"
                    checked={deduplicateImport}
                    onChange={(e) => setDeduplicateImport(e.target.checked)}
                  />
                  <span>Aynı isim ve tarihteki mükerrer kayıtları atla</span>
                </label>
              </div>

              <div className={styles.previewTableWrap}>
                <table className={styles.previewTable}>
                  <thead>
                    <tr>
                      <th>Başlık</th>
                      <th>Çözümlenen Tarih</th>
                      <th>Kategori</th>
                      <th>Durum</th>
                    </tr>
                  </thead>
                  <tbody>
                    {csvPreview.valid.slice(0, 30).map((item, idx) => (
                      <tr key={idx}>
                        <td>{item.title}</td>
                        <td style={{ fontVariantNumeric: 'tabular-nums' }}>{item.date}</td>
                        <td>{SPECIAL_DAY_CATEGORIES[item.category].label}</td>
                        <td>
                          <Badge tone="success">Hazır</Badge>
                        </td>
                      </tr>
                    ))}
                    {csvPreview.errors.slice(0, 15).map((err) => (
                      <tr key={`err-${err.rowNumber}`}>
                        <td>{err.rawTitle || `Satır ${err.rowNumber}`}</td>
                        <td>{err.rawDate}</td>
                        <td>—</td>
                        <td>
                          <Badge tone="danger">{err.reason}</Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </Modal>

      {/* Manuel Ekleme / Düzenleme Modalı */}
      <Modal
        isOpen={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingDay ? 'Özel Günü Düzenle' : 'Yeni Özel Gün Ekle'}
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setFormOpen(false)}>
              Vazgeç
            </Button>
            <Button variant="primary" type="submit" form="special-day-form">
              {editingDay ? 'Değişiklikleri Kaydet' : 'Kaydet'}
            </Button>
          </>
        }
      >
        <form id="special-day-form" className={styles.formGrid} onSubmit={handleSaveDay}>
          <div className={styles.formField}>
            <label>Başlık *</label>
            <input
              type="text"
              value={formTitle}
              onChange={(e) => setFormTitle(e.target.value)}
              placeholder="Örn: Annemin Doğum Günü"
              required
              autoFocus
            />
          </div>

          <div className={styles.formRow}>
            <div className={styles.formField}>
              <label>Tarih *</label>
              <input
                type="date"
                value={formDate}
                onChange={(e) => setFormDate(e.target.value)}
                required
              />
            </div>

            <div className={styles.formField}>
              <label>Kategori</label>
              <ModernSelect
                fullWidth
                ariaLabel="Kategori"
                value={formCategory}
                onChange={(val) => {
                  const next = val as SpecialDayCategory;
                  setFormCategory(next);
                  setFormColor(SPECIAL_DAY_CATEGORIES[next].color);
                }}
                options={(Object.entries(SPECIAL_DAY_CATEGORIES) as [SpecialDayCategory, { label: string }][]).map(
                  ([key, meta]) => ({
                    value: key,
                    label: meta.label,
                  })
                )}
              />
            </div>
          </div>

          <div className={styles.formRow}>
            <div className={styles.formField}>
              <label>Kişi / Etiket</label>
              <input
                type="text"
                value={formPerson}
                onChange={(e) => setFormPerson(e.target.value)}
                placeholder="Örn: Aile, İş, Arkadaş"
              />
            </div>

            <div className={styles.formField}>
              <label>Vurgu Rengi</label>
              <div className={styles.colorSwatches}>
                {COLOR_PALETTE.map((c) => (
                  <button
                    key={c}
                    type="button"
                    className={`${styles.colorBtn} ${
                      formColor === c ? styles.colorBtnActive : ''
                    }`}
                    style={{ backgroundColor: c }}
                    onClick={() => setFormColor(c)}
                    aria-label={`Renk ${c}`}
                  />
                ))}
              </div>
            </div>
          </div>

          <label className={styles.checkboxRow}>
            <input
              type="checkbox"
              checked={formRecurring}
              onChange={(e) => setFormRecurring(e.target.checked)}
            />
            <span>Her yıl aynı tarihte tekrarla</span>
          </label>

          <div className={styles.formField}>
            <label>Not</label>
            <textarea
              value={formNotes}
              onChange={(e) => setFormNotes(e.target.value)}
              placeholder="Hediye fikri, kutlama planı veya özel not..."
            />
          </div>
        </form>
      </Modal>
    </div>
  );
};
