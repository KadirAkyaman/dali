import React, { useCallback, useEffect, useState } from 'react';
import { Building2, Mail, Phone, Plus, Search, Trash2, UserRound } from 'lucide-react';
import { Client, getInstitutionColor } from '../../types/client';
import { localClientRepository } from '../../repositories/localClientRepository';
import { useDialog } from '../../app/providers/DialogProvider';
import { useTasks } from '../../app/providers/TaskProvider';
import { PageHeader } from '../../components/ui/PageHeader';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { EmptyState } from '../../components/ui/EmptyState';
import { ClientModal } from '../../components/clients/ClientModal';
import styles from './InstitutionsView.module.css';

export const InstitutionsView: React.FC = () => {
  const { confirm } = useDialog();
  const { setFeedback } = useTasks();
  const [clients, setClients] = useState<Client[]>([]);
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<Client | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const refresh = useCallback(() => setClients(localClientRepository.getClients()), []);
  useEffect(() => { refresh(); window.addEventListener('dali:collection-persisted', refresh); return () => window.removeEventListener('dali:collection-persisted', refresh); }, [refresh]);

  const save = (data: Omit<Client, 'id' | 'created_at' | 'records'>) => {
    if (editing) { localClientRepository.updateClient(editing.id, data); setFeedback('Kurum bilgileri güncellendi.'); }
    else { localClientRepository.createClient(data); setFeedback('Kurum eklendi.'); }
    setModalOpen(false); setEditing(null); refresh();
  };
  const remove = async (client: Client) => {
    const ok = await confirm({ title: 'Kurumu Sil', message: `${client.name} kurumu ve bu kurumun finans geçmişi silinecek. Devam etmek istiyor musunuz?`, confirmLabel: 'Sil', cancelLabel: 'Vazgeç', tone: 'danger' });
    if (!ok) return;
    localClientRepository.deleteClient(client.id); setFeedback('Kurum ve ilişkili tahsilat kayıtları silindi.'); refresh();
  };
  const filtered = clients.filter((client) => `${client.name} ${client.contact_person || ''} ${client.email || ''}`.toLocaleLowerCase('tr').includes(query.toLocaleLowerCase('tr')));

  return <main className={styles.page}>
    <PageHeader eyebrow="PORTFÖY YÖNETİMİ" title="Kurumlar" subtitle="Kurum profillerini ve hizmet ilişkilerini tek yerden yönetin." icon={<Building2 size={20} />} actions={<Button variant="primary" icon={<Plus size={16} />} onClick={() => { setEditing(null); setModalOpen(true); }}>Kurum ekle</Button>} />
    <section className={styles.toolbar}><div className={styles.count}><strong>{clients.length}</strong><span>toplam kurum</span><i /> <strong>{clients.filter((item) => item.status === 'active').length}</strong><span>aktif</span></div><label className={styles.search}><Search size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Kurum, yetkili veya e-posta ara" /></label></section>
    {filtered.length === 0 ? <EmptyState icon={<Building2 size={25} />} title={query ? 'Kurum bulunamadı' : 'Henüz kurum eklenmemiş'} description={query ? 'Arama ifadesini değiştirebilir veya temizleyebilirsin.' : 'İlk kurumunu ekleyerek portföyünü oluşturmaya başla.'} action={!query ? <Button variant="primary" icon={<Plus size={16} />} onClick={() => setModalOpen(true)}>İlk kurumu ekle</Button> : undefined} /> : <section className={styles.grid}>{filtered.map((client) => <article className={styles.card} key={client.id} style={{ '--institution-color': getInstitutionColor(client.id, client.color) } as React.CSSProperties}><header className={styles.cardHeader}><span className={styles.avatar}><Building2 size={18} /></span><Badge className={styles.statusBadge} tone={client.status === 'active' ? 'success' : client.status === 'paused' ? 'warning' : 'neutral'}>{client.status === 'active' ? 'Aktif' : client.status === 'paused' ? 'Duraklatıldı' : 'Arşiv'}</Badge></header><h2 title={client.name}>{client.name}</h2><p className={styles.model}>{client.billing_model === 'hourly' ? 'Saatlik çalışma' : client.is_variable_fee ? 'Değişken ücret' : 'Aylık hizmet'}</p><div className={styles.meta}>{client.contact_person && <span><UserRound size={13} />{client.contact_person}</span>}{client.email && <span><Mail size={13} />{client.email}</span>}{client.phone && <span><Phone size={13} />{client.phone}</span>}</div>{client.notes && <p className={styles.notes}>{client.notes}</p>}<footer><Button variant="secondary" size="sm" onClick={() => { setEditing(client); setModalOpen(true); }}>Düzenle</Button><Button variant="ghost" size="sm" icon={<Trash2 size={15} />} onClick={() => void remove(client)}>Sil</Button></footer></article>)}</section>}
    {modalOpen && <ClientModal client={editing} onClose={() => { setModalOpen(false); setEditing(null); }} onSave={save} />}
  </main>;
};
