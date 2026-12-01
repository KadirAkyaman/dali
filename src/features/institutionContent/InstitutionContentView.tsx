import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Building2, CalendarDays, Check, ChevronDown, Copy, FileText, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { Client } from '../../types/client';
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
  const refresh = useCallback(() => { const nextClients = localClientRepository.getClients(); setClients(nextClients); setItems(localInstitutionContentRepository.getAll()); setInstitutionId((prev) => nextClients.some((client) => client.id === prev) ? prev : nextClients[0]?.id || ''); }, []);
  useEffect(() => { refresh(); window.addEventListener('dali:collection-persisted', refresh); return () => window.removeEventListener('dali:collection-persisted', refresh); }, [refresh]);

  const filtered = useMemo(() => items.filter((item) => (filterInstitution === 'all' || item.institution_id === filterInstitution) && `${item.title} ${item.content} ${clients.find((c) => c.id === item.institution_id)?.name || ''}`.toLocaleLowerCase('tr').includes(query.toLocaleLowerCase('tr'))).sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title, 'tr')), [items, filterInstitution, query, clients]);
  const grouped = useMemo(() => filtered.reduce<Record<string, InstitutionContent[]>>((acc, item) => { (acc[item.date] ||= []).push(item); return acc; }, {}), [filtered]);

  const clearForm = () => { setEditingId(null); setDate(today()); setTitle(''); setContent(''); };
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
      <form className={styles.editor} onSubmit={save}><div className={styles.editorHeading}><span className={styles.editorIcon}><Plus size={17} /></span><div><h2>{editingId ? 'İçeriği düzenle' : 'Takvime içerik ekle'}</h2><p>Planlanan gün, başlık ve üretimde kullanacağınız tüm detaylar.</p></div></div><div className={styles.fields}><label>Kurum<select value={institutionId} onChange={(e) => setInstitutionId(e.target.value)} required>{clients.map((client) => <option key={client.id} value={client.id}>{client.name}</option>)}</select></label><label>Yayın / çalışma günü<input type="date" value={date} onChange={(e) => setDate(e.target.value)} required /></label><label className={styles.full}>Başlık<input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Örn. Samsun Hasta Bakıcım - Gönderi" required /></label><label className={styles.full}>Prompt veya çalışma notu<textarea rows={5} value={content} onChange={(e) => setContent(e.target.value)} placeholder="Görsel/video promptu, metin taslağı, çekim planı veya o gün yapılacak diğer işler…" required /></label></div><div className={styles.editorActions}>{editingId && <Button type="button" variant="ghost" onClick={clearForm}>Vazgeç</Button>}<Button type="submit" variant="primary" icon={<Plus size={15} />}>{editingId ? 'Değişiklikleri kaydet' : 'Takvime ekle'}</Button></div></form>
      <section className={styles.toolbar}><div><h2>Üretim takvimi</h2><p>{filtered.length} kayıt · Tarihe göre sıralı</p></div><div className={styles.filters}><label className={styles.search}><Search size={15} /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Başlık, prompt veya kurum ara" /></label><select value={filterInstitution} onChange={(e) => setFilterInstitution(e.target.value)}><option value="all">Tüm kurumlar</option>{clients.map((client) => <option key={client.id} value={client.id}>{client.name}</option>)}</select></div></section>
      {Object.keys(grouped).length === 0 ? <EmptyState icon={<FileText size={24} />} title="Henüz planlanmış içerik yok" description="Bir tarih seçip ilk gönderi, video veya üretim promptunu ekleyin." /> : <div className={styles.timeline}>{Object.entries(grouped).map(([day, dayItems]) => <section className={styles.day} key={day}><div className={styles.dateRail}><span className={styles.dateDot} /><time dateTime={day}>{dateLabel(day)}</time><span>{dayItems.length} içerik</span></div><div className={styles.dayItems}>{dayItems.map((item) => <article className={styles.item} key={item.id}><details><summary><span className={styles.documentIcon}><FileText size={17} /></span><span className={styles.itemTitle}><strong>{item.title}</strong><small>{clients.find((c) => c.id === item.institution_id)?.name || 'Silinmiş kurum'}</small></span><ChevronDown size={17} className={styles.chevron} /></summary><div className={styles.body}><pre>{item.content}</pre><footer><Button size="sm" variant="secondary" icon={copiedId === item.id ? <Check size={14} /> : <Copy size={14} />} onClick={() => void copy(item)}>{copiedId === item.id ? 'Kopyalandı' : 'Promptu kopyala'}</Button><Button size="sm" variant="ghost" icon={<Pencil size={14} />} onClick={() => edit(item)}>Düzenle</Button><Button size="sm" variant="ghost" icon={<Trash2 size={14} />} onClick={() => remove(item)}>Sil</Button></footer></div></details></article>)}</div></section>)}</div>}
    </>}
  </main>;
};
