import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Building2, CalendarDays, Check, ChevronDown, Copy, FileText, Pencil, Plus, Search, Trash2, Upload, Download } from 'lucide-react';
import { Client, getInstitutionColor } from '../../types/client';
import { InstitutionContent } from '../../types/institutionContent';
import { localClientRepository } from '../../repositories/localClientRepository';
import { localInstitutionContentRepository } from '../../repositories/localInstitutionContentRepository';
import { PageHeader } from '../../components/ui/PageHeader';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { useTasks } from '../../app/providers/TaskProvider';
import styles from './InstitutionContentView.module.css';

const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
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
function csvDate(value: string): string { const normalized = value.trim(); const iso = /^\d{4}-\d{2}-\d{2}$/.test(normalized) ? normalized : (() => { const match = normalized.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})$/); return match ? `${match[3]}-${match[2].padStart(2, '0')}-${match[1].padStart(2, '0')}` : ''; })(); if (!iso) return ''; const [year, month, day] = iso.split('-').map(Number); const check = new Date(Date.UTC(year, month - 1, day)); return check.getUTCFullYear() === year && check.getUTCMonth() === month - 1 && check.getUTCDate() === day ? iso : ''; }

export const InstitutionContentView: React.FC = () => {
  const { setFeedback } = useTasks();
  const [clients, setClients] = useState<Client[]>([]);
  const [items, setItems] = useState<InstitutionContent[]>([]);
  const [institutionId, setInstitutionId] = useState('');
  const [date, setDate] = useState(today());
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [filterInstitution, setFilterInstitution] = useState('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [csvMessage, setCsvMessage] = useState('');
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const refresh = useCallback(() => { const nextClients = localClientRepository.getClients(); setClients(nextClients); setItems(localInstitutionContentRepository.getAll()); setInstitutionId((prev) => nextClients.some((client) => client.id === prev) ? prev : nextClients[0]?.id || ''); }, []);
  useEffect(() => { refresh(); window.addEventListener('dali:collection-persisted', refresh); return () => window.removeEventListener('dali:collection-persisted', refresh); }, [refresh]);

  const filtered = useMemo(() => items.filter((item) => (filterInstitution === 'all' || item.institution_id === filterInstitution) && `${item.title} ${item.content} ${clients.find((c) => c.id === item.institution_id)?.name || ''}`.toLocaleLowerCase('tr').includes(query.toLocaleLowerCase('tr'))).sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title, 'tr')), [items, filterInstitution, query, clients]);
  const grouped = useMemo(() => filtered.reduce<Record<string, InstitutionContent[]>>((acc, item) => { (acc[item.date] ||= []).push(item); return acc; }, {}), [filtered]);

  const clearForm = () => { setEditingId(null); setDate(today()); setTitle(''); setContent(''); };
  const institutionCounts = useMemo(() => { const counts = new Map<string, number>(); for (const item of items) if (item.date >= today()) counts.set(item.institution_id, (counts.get(item.institution_id) || 0) + 1); return counts; }, [items]);
  const downloadCsvExample = () => { const blob = new Blob(['\uFEFFKurum,Tarih,Başlık,Prompt\r\n"Samsun Hasta Bakıcım",2026-12-01,"Samsun Hasta Bakıcım - Gönderi","Görsel üretim promptunuzu buraya yazın"\r\n'], { type: 'text/csv;charset=utf-8' }); const url = URL.createObjectURL(blob); const link = document.createElement('a'); link.href = url; link.download = 'dali-kurum-icerik-ornek.csv'; link.click(); URL.revokeObjectURL(url); };
  const importCsv = async (file?: File) => {
    if (!file) return;
    setCsvMessage('');
    try {
      const rows = parseCsv(await file.text());
      if (rows.length < 2) { setCsvMessage('CSV içinde başlık satırı ve en az bir içerik satırı olmalı.'); return; }
      const normalize = (value: string) => value.toLocaleLowerCase('tr').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');
      const headers = rows[0].map(normalize);
      const findIndex = (...names: string[]) => headers.findIndex((head) => names.some((name) => head === normalize(name)));
      const institutionIndex = findIndex('kurum', 'institution', 'client');
      const dateIndex = findIndex('tarih', 'date');
      const titleIndex = findIndex('başlık', 'baslik', 'title');
      const contentIndex = findIndex('prompt', 'içerik', 'icerik', 'content', 'metin', 'not');
      if (dateIndex < 0 || titleIndex < 0 || contentIndex < 0) { setCsvMessage('Başlık satırında Tarih, Başlık ve Prompt sütunları bulunmalı.'); return; }
      const valid: Array<Omit<InstitutionContent, 'id' | 'created_at' | 'updated_at'>> = [];
      let invalid = 0;
      for (const row of rows.slice(1)) {
        const dateValue = csvDate(row[dateIndex] || ''); const titleValue = row[titleIndex]?.trim(); const contentValue = row[contentIndex]?.trim();
        const institutionName = institutionIndex >= 0 ? row[institutionIndex]?.trim() : '';
        const institution = institutionName ? clients.find((client) => client.name.toLocaleLowerCase('tr') === institutionName.toLocaleLowerCase('tr')) : clients.find((client) => client.id === (filterInstitution !== 'all' ? filterInstitution : institutionId));
        if (!institution || !/^\d{4}-\d{2}-\d{2}$/.test(dateValue) || !titleValue || !contentValue) { invalid += 1; continue; }
        valid.push({ institution_id: institution.id, date: dateValue, title: titleValue, content: contentValue });
      }
      if (valid.length) { localInstitutionContentRepository.createMany(valid); refresh(); }
      setCsvMessage(`${valid.length} içerik eklendi${invalid ? ` · ${invalid} satır atlandı (kurum/tarih/alan kontrolü)` : ''}.`);
      setFeedback(`${valid.length} içerik CSV’den yüklendi.`);
    } catch { setCsvMessage('CSV dosyası okunamadı. UTF-8 CSV biçimini kontrol edin.'); }
    if (fileInputRef.current) fileInputRef.current.value = '';
  };
  const save = (event: React.FormEvent) => {
    event.preventDefault(); if (!institutionId || !date || !title.trim() || !content.trim()) return;
    const input = { institution_id: institutionId, date, title: title.trim(), content: content.trim() };
    if (editingId) { localInstitutionContentRepository.update(editingId, input); setFeedback('Kurum içeriği güncellendi.'); }
    else { localInstitutionContentRepository.create(input); setFeedback('Tarihli kurum içeriği eklendi.'); }
    clearForm(); refresh();
  };
  const edit = (item: InstitutionContent) => { setEditingId(item.id); setInstitutionId(item.institution_id); setDate(item.date); setTitle(item.title); setContent(item.content); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  const remove = (item: InstitutionContent) => { if (!window.confirm(`“${item.title}” içeriği silinsin mi?`)) return; localInstitutionContentRepository.delete(item.id); refresh(); setFeedback('İçerik silindi.'); };
  const copy = async (item: InstitutionContent) => { try { await navigator.clipboard.writeText(item.content); setCopiedId(item.id); setFeedback('Prompt/içerik panoya kopyalandı.'); window.setTimeout(() => setCopiedId(null), 1800); } catch { setFeedback('Panoya kopyalanamadı.'); } };

  return <main className={styles.page}>
    <PageHeader eyebrow="KURUM ÜRETİM PLANI" title="Kurum İçerikleri" subtitle="Her kurum için gün gün gönderi, video, tasarım notu ve üretim promptlarını planlayın." icon={<CalendarDays size={20} />} />
    {clients.length === 0 ? <EmptyState icon={<Building2 size={24} />} title="Önce kurum ekleyin" description="İçerik takvimi oluşturmak için Kurumlar bölümünden en az bir kurum ekleyin." /> : <>
      <section className={styles.institutionSection}><div className={styles.institutionHeading}><div><h2>Kurumlar</h2><p>Planlanan içerik yoğunluğuna göre renk kodlanır · karta tıklayarak kurum seç</p></div><span className={styles.legend}><i className={styles.greenDot}/>3+ <i className={styles.yellowDot}/>1–2 <i className={styles.redDot}/>0</span></div><div className={styles.institutionGrid}>{clients.map((client) => { const count = institutionCounts.get(client.id) || 0; const tone = count === 0 ? 'red' : count < 3 ? 'yellow' : 'green'; const selected = filterInstitution === client.id; return <button type="button" key={client.id} className={`${styles.institutionCard} ${styles[`institution${tone}`]} ${selected ? styles.institutionSelected : ''}`} style={{ '--institution-color': getInstitutionColor(client.id) } as React.CSSProperties} onClick={() => { setFilterInstitution(selected ? 'all' : client.id); setInstitutionId(client.id); }}><span className={styles.institutionGlyph}><Building2 size={16}/></span><span className={styles.institutionName}>{client.name}</span><span className={styles.contentCount}>{count}<small>{count === 1 ? 'içerik' : 'içerik'}</small></span></button>; })}</div></section>
      <section className={styles.csvPanel}><div><strong>Toplu içerik ekle</strong><small>CSV ile başlık, tarih ve promptları kuruma göre içe aktar.</small>{csvMessage && <span className={styles.csvMessage}>{csvMessage}</span>}</div><div className={styles.csvActions}><Button type="button" variant="secondary" size="sm" icon={<Download size={14}/>} onClick={downloadCsvExample}>CSV örneği</Button><input ref={fileInputRef} type="file" accept=".csv,text/csv" className={styles.fileInput} onChange={(e) => void importCsv(e.target.files?.[0])}/><Button type="button" variant="secondary" size="sm" icon={<Upload size={14}/>} onClick={() => fileInputRef.current?.click()}>CSV yükle</Button></div><details className={styles.csvFormat}><summary>CSV formatını gör</summary><code>Kurum,Tarih,Başlık,Prompt</code><span>Her satır bir içerik kaydıdır. Tarih: YYYY-AA-GG veya GG.AA.YYYY. Kurum sütunu boş bırakılırsa seçili kuruma eklenir.</span></details></section>
      <form className={styles.editor} onSubmit={save}><div className={styles.editorHeading}><span className={styles.editorIcon}><Plus size={17} /></span><div><h2>{editingId ? 'İçeriği düzenle' : 'Takvime içerik ekle'}</h2><p>Planlanan gün, başlık ve üretimde kullanacağınız tüm detaylar.</p></div></div><div className={styles.fields}><label>Kurum<select value={institutionId} onChange={(e) => setInstitutionId(e.target.value)} required>{clients.map((client) => <option key={client.id} value={client.id}>{client.name}</option>)}</select></label><label>Yayın / çalışma günü<input type="date" value={date} onChange={(e) => setDate(e.target.value)} required /></label><label className={styles.full}>Başlık<input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Örn. Samsun Hasta Bakıcım - Gönderi" required /></label><label className={styles.full}>Prompt veya çalışma notu<textarea rows={5} value={content} onChange={(e) => setContent(e.target.value)} placeholder="Görsel/video promptu, metin taslağı, çekim planı veya o gün yapılacak diğer işler…" required /></label></div><div className={styles.editorActions}>{editingId && <Button type="button" variant="ghost" onClick={clearForm}>Vazgeç</Button>}<Button type="submit" variant="primary" icon={<Plus size={15} />}>{editingId ? 'Değişiklikleri kaydet' : 'Takvime ekle'}</Button></div></form>
      <section className={styles.toolbar}><div><h2>Üretim takvimi</h2><p>{filtered.length} kayıt · Tarihe göre sıralı</p></div><div className={styles.filters}><label className={styles.search}><Search size={15} /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Başlık, prompt veya kurum ara" /></label><select value={filterInstitution} onChange={(e) => setFilterInstitution(e.target.value)}><option value="all">Tüm kurumlar</option>{clients.map((client) => <option key={client.id} value={client.id}>{client.name}</option>)}</select></div></section>
      {Object.keys(grouped).length === 0 ? <EmptyState icon={<FileText size={24} />} title="Henüz planlanmış içerik yok" description="Bir tarih seçip ilk gönderi, video veya üretim promptunu ekleyin." /> : <div className={styles.timeline}>{Object.entries(grouped).map(([day, dayItems]) => <section className={styles.day} key={day}><div className={styles.dateRail}><span className={styles.dateDot} /><time dateTime={day}>{dateLabel(day)}</time><span>{dayItems.length} içerik</span></div><div className={styles.dayItems}>{dayItems.map((item) => <article className={styles.item} key={item.id}><details><summary><span className={styles.documentIcon}><FileText size={17} /></span><span className={styles.itemTitle}><strong>{item.title}</strong><small>{clients.find((c) => c.id === item.institution_id)?.name || 'Silinmiş kurum'}</small></span><ChevronDown size={17} className={styles.chevron} /></summary><div className={styles.body}><pre>{item.content}</pre><footer><Button size="sm" variant="secondary" icon={copiedId === item.id ? <Check size={14} /> : <Copy size={14} />} onClick={() => void copy(item)}>{copiedId === item.id ? 'Kopyalandı' : 'Promptu kopyala'}</Button><Button size="sm" variant="ghost" icon={<Pencil size={14} />} onClick={() => edit(item)}>Düzenle</Button><Button size="sm" variant="ghost" icon={<Trash2 size={14} />} onClick={() => remove(item)}>Sil</Button></footer></div></details></article>)}</div></section>)}</div>}
    </>}
  </main>;
};
