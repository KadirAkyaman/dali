import React, { useEffect, useState } from 'react';
import { Loader2, Plus, Sparkles } from 'lucide-react';
import { useTasks } from '../../app/providers/TaskProvider';
import {
  breakdownTaskWithAi,
  extractTasksFromNoteWithAi,
} from '../../services/aiAssistantService';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import styles from './AiAssistantDrawer.module.css';

interface AiAssistantDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  mode: 'extract-note' | 'breakdown-task';
  sourceText: string;
}

export const AiAssistantDrawer: React.FC<AiAssistantDrawerProps> = ({
  isOpen,
  onClose,
  mode,
  sourceText,
}) => {
  const { settings, todayStr, addTask, setFeedback } = useTasks();
  const [inputText, setInputText] = useState(sourceText);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (isOpen) {
      setInputText(sourceText);
      setSuggestions([]);
      setError('');
    }
  }, [isOpen, sourceText]);

  const handleAnalyze = async () => {
    const trimmed = inputText.trim();
    if (!trimmed) return;
    setLoading(true);
    setError('');
    try {
      const items =
        mode === 'extract-note'
          ? await extractTasksFromNoteWithAi(trimmed, settings.ai_settings)
          : await breakdownTaskWithAi(trimmed, settings.ai_settings);
      if (items.length === 0) {
        setError('Model uygulanabilir madde üretemedi. Metni detaylandırıp tekrar deneyin.');
      }
      setSuggestions(items);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'AI bağlantısı kurulamadı.');
    } finally {
      setLoading(false);
    }
  };

  const handleAddSingle = async (title: string) => {
    await addTask({ title, scheduled_date: todayStr, estimated_minutes: 25 });
    setSuggestions((prev) => prev.filter((item) => item !== title));
    setFeedback(`"${title}" bugüne eklendi.`);
  };

  const handleAddAll = async () => {
    for (const title of suggestions) {
      await addTask({ title, scheduled_date: todayStr, estimated_minutes: 25 });
    }
    setFeedback(`${suggestions.length} önerilen görev bugüne eklendi.`);
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={mode === 'extract-note' ? 'AI ile Nottan Görev Çıkar' : 'AI ile Görevi Parçala'}
      subtitle={`Sağlayıcı: ${settings.ai_settings.provider === 'ollama' ? 'Yerel Ollama' : 'OpenAI Uyumlu'} (${settings.ai_settings.model})`}
      size="md"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Kapat
          </Button>
          {suggestions.length > 0 && (
            <Button variant="primary" icon={<Plus size={14} />} onClick={handleAddAll}>
              Tümünü Bugüne Ekle ({suggestions.length})
            </Button>
          )}
        </>
      }
    >
      <div className={styles.body}>
        <div className={styles.hintBox}>
          Gizlilik öncelikli mod: İstekler yalnızca Ayarlar&rsquo;da belirlediğiniz{' '}
          <code>{settings.ai_settings.endpoint}</code> uç noktasına gönderilir.
        </div>

        <textarea
          className={styles.promptInput}
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          placeholder="Analiz edilecek not veya görev açıklaması..."
        />

        <div className={styles.actionBar}>
          <Button
            variant="primary"
            size="sm"
            disabled={loading || !inputText.trim()}
            icon={loading ? <Loader2 size={14} /> : <Sparkles size={14} />}
            onClick={handleAnalyze}
          >
            {loading ? 'Analiz ediliyor...' : 'Önerileri Oluştur'}
          </Button>
        </div>

        {error && <div className={styles.errorBanner}>{error}</div>}

        {suggestions.length > 0 && (
          <div className={styles.resultsList}>
            {suggestions.map((item, idx) => (
              <div key={`${item}-${idx}`} className={styles.resultRow}>
                <span className={styles.resultText}>{item}</span>
                <Button
                  variant="secondary"
                  size="sm"
                  icon={<Plus size={12} />}
                  onClick={() => handleAddSingle(item)}
                >
                  Ekle
                </Button>
              </div>
            ))}
          </div>
        )}
      </div>
    </Modal>
  );
};
