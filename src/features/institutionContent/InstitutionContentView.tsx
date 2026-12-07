import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Building2, CalendarDays, Check, CheckCircle2, ChevronDown, Circle, Copy, Download, FileText, Pencil, Plus, Search, Trash2, Upload } from 'lucide-react';
import { Client, getInstitutionColor } from '../../types/client';
import { InstitutionContent } from '../../types/institutionContent';
import { localClientRepository } from '../../repositories/localClientRepository';
import { localInstitutionContentRepository } from '../../repositories/localInstitutionContentRepository';
import { PageHeader } from '../../components/ui/PageHeader';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { useTasks } from '../../app/providers/TaskProvider';
import { useDialog } from '../../app/providers/DialogProvider';
import styles from './InstitutionContentView.module.css';

type StatusFilter = 'all' | 'open' | 'completed';
const currentDate = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const currentMonth = () => currentDate().slice(0, 7);
const dateLabel = (value: string) => new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', year: 'numeric', weekday: 'long' }).format(new Date(`${value}T12:00:00`));

function parseCsv(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, '');
  const header = clean.split(/\r?\n/, 1)[0] || '';
  const delimiter = [',', ';', '\t'].sort((a, b) => header.split(b).length - header.split(a).length)[0];
  const rows: string[][] = []; let row: string[] = []; let cell = ''; let quoted = false;
  for (let i = 0; i < clean.length; i += 1) {
    const char = clean[i];
    if (char === '"' && quoted && clean[i + 1] === '"') { cell += '"'; i += 1; }
    else if (char === '"') quoted = !quoted;
    else if (char === delimiter && !quoted) { row.push(cell.trim()); cell = ''; }
    else if ((char === '\n' || char === '\r') && !quoted) { if (char === '\r' && clean[i + 1] === '\n') i += 1; row.push(cell.trim()); if (row.some(Boolean)) rows.push(row); row = []; cell = ''; }
    else cell += char;
  }
  row.push(cell.trim()); if (row.some(Boolean)) rows.push(row);
  return rows;
}

function csvDate(value: string): string {
  const normalized = value.trim();
  const iso = /^\d{4}-\d{2}-\d{2}$/.test(normalized) ? normalized : (() => {
    const match = normalized.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})$/);
    return match ? `${match[3]}-${match[2].padStart(2, '0')}-${match[1].padStart(2, '0')}` : '';
  })();
  if (!iso) return '';
  const [year, month, day] = iso.split('-').map(Number);
  const check = new Date(Date.UTC(year, month - 1, day));
  return check.getUTCFullYear() === year && check.getUTCMonth() === month - 1 && check.getUTCDate() === day ? iso : '';
}

export const InstitutionContentView: React.FC = () => {
  const { setFeedback } = useTasks();
  const { confirm } = useDialog();
  const [clients, setClients] = useState<Client[]>([]);
  const [items, setItems] = useState<InstitutionContent[]>([]);
  const [selectedInstitutionId, setSelectedInstitutionId] = useState('');
  const [date, setDate] = useState(currentDate());
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [monthFilter, setMonthFilter] = useState(currentMonth());
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [csvMessage, setCsvMessage] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const refresh = useCallback(() => {
    const nextClients = localClientRepository.getClients();
    setClients(nextClients);
    setItems(localInstitutionContentRepository.getAll());
    setSelectedInstitutionId((prev) => nextClients.some((client) => client.id === prev) ? prev : '');
  }, []);
  useEffect(() => { refresh(); window.addEventListener('dali:collection-persisted', refresh); return () => window.removeEventListener('dali:collection-persisted', refresh); }, [refresh]);

  const selectedClient = clients.find((client) => client.id === selectedInstitutionId) ?? null;
  const counts = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of items) if (!item.completed && item.date >= currentDate()) map.set(item.institution_id, (map.get(item.institution_id) || 0) + 1);
    return map;
  }, [items]);
  const filtered = useMemo(() => items.filter((item) => {
    if (item.institution_id !== selectedInstitutionId) return false;
    if (monthFilter && !item.date.startsWith(monthFilter)) return false;
    if (statusFilter === 'open' && item.completed) return false;
    if (statusFilter === 'completed' && !item.completed) return false;
    const clientName = clients.find((client) => client.id === item.institution_id)?.name || '';
    return `${item.title} ${item.content} ${clientName}`.toLocaleLowerCase('tr').includes(query.toLocaleLowerCase('tr'));
  }).sort((a, b) => a.date.localeCompare(b.date) || Number(Boolean(a.completed)) - Number(Boolean(b.completed)) || a.title.localeCompare(b.title, 'tr')), [items, selectedInstitutionId, monthFilter, statusFilter, query, clients]);
  const grouped = useMemo(() => filtered.reduce<Record<string, InstitutionContent[]>>((acc, item) => { (acc[item.date] ||= []).push(item); return acc; }, {}), [filtered]);

  const clearForm = () => { setEditingId(null); setDate(currentDate()); setTitle(''); setContent(''); };
  const save = (event: React.FormEvent) => {
    event.preventDefault(); if (!selectedInstitutionId || !date || !title.trim() || !content.trim()) return;
    const input = { institution_id: selectedInstitutionId, date, title: title.trim(), content: content.trim() };
    if (editingId) { localInstitutionContentRepository.update(editingId, input); setFeedback('Kurum içeriği güncellendi.'); }
    else { localInstitutionContentRepository.create({ ...input, completed: false }); setFeedback('Tarihli kurum içeriği eklendi.'); }
    clearForm(); refresh();
  };
  const edit = (item: InstitutionContent) => { setEditingId(item.id); setDate(item.date); setTitle(item.title); setContent(item.content); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  const toggleCompleted = (item: InstitutionContent) => { localInstitutionContentRepository.toggleCompleted(item.id); refresh(); setFeedback(item.completed ? 'İçerik yapılacaklara alındı.' : 'İçerik tamamlandı olarak işaretlendi.'); };
  const remove = async (item: InstitutionContent) => {
    const ok = await confirm({
      title: 'İçeriği Sil',
      message: `“${item.title}” içeriği kalıcı olarak silinecek. Devam etmek istiyor musunuz?`,
      confirmLabel: 'Sil',
      cancelLabel: 'Vazgeç',
      tone: 'danger',
    });
    if (!ok) return;
    localInstitutionContentRepository.delete(item.id);
    refresh();
    setFeedback('İçerik silindi.');
  };
  const copy = async (item: InstitutionContent) => { try { await navigator.clipboard.writeText(item.content); setCopiedId(item.id); setFeedback('Prompt/içerik panoya kopyalandı.'); window.setTimeout(() => setCopiedId(null), 1800); } catch { setFeedback('Panoya kopyalanamadı.'); } };

  const downloadCsvExample = () => {
    const blob = new Blob(['\uFEFFTarih,Başlık,Prompt,Durum\r\n2026-12-01,"Samsun Hasta Bakıcım - Gönderi","Görsel üretim promptunuzu buraya yazın",Yapılacak\r\n'], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob); const link = document.createElement('a'); link.href = url; link.download = 'dali-kurum-icerik-ornek.csv'; link.click(); URL.revokeObjectURL(url);
  };
  const importCsv = async (file?: File) => {
    if (!file) return;
    setCsvMessage('');
    try {
      const rows = parseCsv(await file.text());
      if (rows.length < 2) { setCsvMessage('CSV içinde başlık satırı ve en az bir içerik satırı olmalı.'); return; }
      const normalize = (value: string) => value.toLocaleLowerCase('tr').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');
      const headers = rows[0].map(normalize);
      const findIndex = (...names: string[]) => headers.findIndex((head) => names.some((name) => head === normalize(name)));
      const dateIndex = findIndex('tarih', 'date');
      const titleIndex = findIndex('başlık', 'baslik', 'title'); const contentIndex = findIndex('prompt', 'içerik', 'icerik', 'content', 'metin', 'not');
      const statusIndex = findIndex('durum', 'status', 'yapıldı', 'yapildi');
      if (dateIndex < 0 || titleIndex < 0 || contentIndex < 0) { setCsvMessage('Başlık satırında Tarih, Başlık ve Prompt sütunları bulunmalı.'); return; }
      const valid: Array<Omit<InstitutionContent, 'id' | 'created_at' | 'updated_at'>> = []; let invalid = 0;
      for (const row of rows.slice(1)) {
        const dateValue = csvDate(row[dateIndex] || ''); const titleValue = row[titleIndex]?.trim(); const contentValue = row[contentIndex]?.trim();
        const status = normalize(row[statusIndex] || ''); const completed = ['yapildi', 'tamamlandi', 'completed', 'done', 'evet', 'true', '1'].includes(status);
        if (!selectedClient || !dateValue || !titleValue || !contentValue) { invalid += 1; continue; }
        valid.push({ institution_id: selectedClient.id, date: dateValue, title: titleValue, content: contentValue, completed });
      }
      if (valid.length) { localInstitutionContentRepository.createMany(valid); refresh(); }
      setCsvMessage(`${valid.length} içerik eklendi${invalid ? ` · ${invalid} satır atlandı (kurum/tarih/alan kontrolü)` : ''}.`);
      setFeedback(`${valid.length} içerik CSV’den yüklendi.`);
    } catch { setCsvMessage('CSV dosyası okunamadı. UTF-8 CSV biçimini kontrol edin.'); }
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  return <main className={styles.page}>
    <PageHeader eyebrow="KURUM ÜRETİM PLANI" title="Kurum İçerikleri" subtitle="Her kurumun içerik üretimini gün gün planlayın ve takibini yapın." icon={<CalendarDays size={20} />} />
    {clients.length === 0 ? <EmptyState icon={<Building2 size={24} />} title="Önce kurum ekleyin" description="İçerik takvimi oluşturmak için Kurumlar bölümünden en az bir kurum ekleyin." /> : <>
      <section className={styles.institutionSection}>
        <div className={styles.institutionHeading}><div><h2>Kurum seç</h2><p>Planı açmak ve içerik eklemek için kuruma tıkla.</p></div><span className={styles.legend}><i className={styles.greenDot}/>3+ kalan <i className={styles.yellowDot}/>1–2 kalan <i className={styles.redDot}/>İçerik yok</span></div>
        <div className={styles.institutionGrid}>{clients.map((client) => { const count = counts.get(client.id) || 0; const tone = count === 0 ? 'red' : count < 3 ? 'yellow' : 'green'; const selected = selectedInstitutionId === client.id; return <button type="button" key={client.id} className={`${styles.institutionCard} ${styles[`institution${tone}`]} ${selected ? styles.institutionSelected : ''}`} style={{ '--institution-color': getInstitutionColor(client.id, client.color) } as React.CSSProperties} onClick={() => { setSelectedInstitutionId(client.id); clearForm(); setCsvMessage(''); }}><span className={styles.institutionGlyph}><Building2 size={16}/></span><span className={styles.institutionName}>{client.name}</span><span className={styles.contentCount}>{count}<small>kalan</small></span></button>; })}</div>
      </section>
      {!selectedClient ? <div className={styles.selectPrompt}><Building2 size={17}/>İçerik planını görüntülemek için bir kurum seç.</div> : <>
        <section className={styles.workspaceHeader} style={{ '--institution-color': getInstitutionColor(selectedClient.id, selectedClient.color) } as React.CSSProperties}><span className={styles.workspaceIcon}><Building2 size={18}/></span><div><small>SEÇİLİ KURUM</small><h2>{selectedClient.name}</h2></div><span className={styles.workspaceCount}>{counts.get(selectedClient.id) || 0} içerik kaldı</span></section>
        <section className={styles.csvPanel}><div><strong>İçerikleri CSV ile yükle · {selectedClient.name}</strong><small>Dosyadaki tüm satırlar doğrudan seçili kuruma eklenir.</small>{csvMessage && <span className={styles.csvMessage}>{csvMessage}</span>}</div><div className={styles.csvActions}><Button type="button" variant="secondary" size="sm" icon={<Download size={14}/>} onClick={downloadCsvExample}>Örnek CSV</Button><input ref={fileInputRef} type="file" accept=".csv,text/csv" className={styles.fileInput} onChange={(e) => void importCsv(e.target.files?.[0])}/><Button type="button" variant="secondary" size="sm" icon={<Upload size={14}/>} onClick={() => fileInputRef.current?.click()}>CSV yükle</Button></div><details className={styles.csvFormat}><summary>CSV sütun formatı</summary><code>Tarih,Başlık,Prompt,Durum</code><span>Durum sütunu isteğe bağlıdır. Tarih YYYY-AA-GG veya GG.AA.YYYY biçiminde olmalıdır; kurum seçili kuruma göre belirlenir.</span></details></section>
        <form className={styles.editor} onSubmit={save}><div className={styles.editorHeading}><span className={styles.editorIcon}><Plus size={17} /></span><div><h2>{editingId ? 'İçeriği düzenle' : 'İçerik planına ekle'}</h2><p>{selectedClient.name} için tarihli gönderi, video, prompt veya çalışma notu.</p></div></div><div className={styles.fields}><label>Yayın / çalışma günü<input type="date" value={date} onChange={(e) => setDate(e.target.value)} required /></label><label className={styles.full}>Başlık<input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Örn. Samsun Hasta Bakıcım - Gönderi" required /></label><label className={styles.full}>Prompt veya çalışma notu<textarea rows={5} value={content} onChange={(e) => setContent(e.target.value)} placeholder="Görsel/video promptu, metin taslağı, çekim planı veya o gün yapılacak işler…" required /></label></div><div className={styles.editorActions}>{editingId && <Button type="button" variant="ghost" onClick={clearForm}>Vazgeç</Button>}<Button type="submit" variant="primary" icon={<Plus size={15} />}>{editingId ? 'Değişiklikleri kaydet' : 'İçerik ekle'}</Button></div></form>
        <section className={styles.productionSection}>
          <div className={styles.productionToolbar}><div><h2>Üretim takvimi</h2><p>{filtered.length} içerik · {monthFilter || 'Tüm aylar'}</p></div><div className={styles.filters}><label className={styles.search}><Search size={15}/><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Başlık veya prompt ara"/></label><label className={styles.monthFilter}><CalendarDays size={14}/><input type="month" value={monthFilter} onChange={(e) => setMonthFilter(e.target.value)}/></label><Button size="sm" variant={monthFilter ? 'ghost' : 'secondary'} onClick={() => setMonthFilter('')}>Tüm aylar</Button></div></div>
          <div className={styles.statusFilters} aria-label="İçerik durumu filtresi">{([['all','Hepsi'],['open','Yapılacak'],['completed','Yapıldı']] as Array<[StatusFilter,string]>).map(([value,label]) => <button type="button" key={value} className={`${styles.statusFilter} ${statusFilter === value ? styles.statusFilterActive : ''}`} onClick={() => setStatusFilter(value)}>{label}<span>{value === 'all' ? items.filter((item) => item.institution_id === selectedInstitutionId && (!monthFilter || item.date.startsWith(monthFilter))).length : items.filter((item) => item.institution_id === selectedInstitutionId && Boolean(item.completed) === (value === 'completed') && (!monthFilter || item.date.startsWith(monthFilter))).length}</span></button>)}</div>
          {Object.keys(grouped).length === 0 ? <EmptyState icon={<FileText size={24}/>} title="Bu filtrede içerik yok" description="Tarihli içerik ekleyebilir veya filtreleri değiştirebilirsin."/> : <div className={styles.timeline}>{Object.entries(grouped).map(([day, dayItems]) => <section className={styles.day} key={day}><div className={styles.dateRail}><time dateTime={day}>{dateLabel(day)}</time><span>{dayItems.length} içerik</span></div><div className={styles.dayItems}>{dayItems.map((item) => <article className={`${styles.item} ${item.completed ? styles.itemCompleted : styles.itemOpen}`} key={item.id}><details><summary><button type="button" className={styles.doneToggle} onClick={(e) => { e.preventDefault(); e.stopPropagation(); toggleCompleted(item); }} aria-label={item.completed ? 'Yapılmadı işaretle' : 'Yapıldı işaretle'}>{item.completed ? <CheckCircle2 size={19}/> : <Circle size={19}/>}</button><span className={styles.itemTitle}><strong>{item.title}</strong><small>{item.completed ? 'Yapıldı' : 'Yapılacak'}</small></span><ChevronDown size={17} className={styles.chevron}/></summary><div className={styles.body}><pre>{item.content}</pre><footer><Button size="sm" variant="secondary" icon={copiedId === item.id ? <Check size={14}/> : <Copy size={14}/>} onClick={() => void copy(item)}>{copiedId === item.id ? 'Kopyalandı' : 'Promptu kopyala'}</Button><Button size="sm" variant="ghost" icon={<Pencil size={14}/>} onClick={() => edit(item)}>Düzenle</Button><Button size="sm" variant="ghost" icon={<Trash2 size={14}/>} onClick={() => remove(item)}>Sil</Button></footer></div></details></article>)}</div></section>)}</div>}
        </section>
      </>}
    </>}
  </main>;
};
