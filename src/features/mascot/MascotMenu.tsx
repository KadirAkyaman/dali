import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft, BookOpen, ChevronRight, Coffee, EyeOff, Footprints, Headphones, LockKeyhole,
  MessageCircle, MessageCircleOff, Mountain, Palette, Pause, Pin, Play, Plus, Sparkles,
  Timer, X, ArrowDownToLine, ArrowUp, Volleyball, Dices,
} from 'lucide-react';
import type { MascotCommand, MascotStatus } from '../../services/mascotBridge';
import type { AutonomousActivity } from './mascotEngine';
import styles from './MascotWindow.module.css';

export type MenuActivity = Exclude<AutonomousActivity, 'stroll'> | 'jump' | 'random' | 'reset';
const activities = [
  ['painting', 'Resim çiz', Palette], ['climbing', 'Tırman', Mountain],
  ['coffee', 'Kahve iç', Coffee], ['music', 'Dans et', Headphones],
  ['reading', 'Kitap oku', BookOpen], ['juggling', 'Jonglörlük', Volleyball],
  ['jump', 'Zıpla', ArrowUp], ['random', 'Sürpriz', Dices],
  ['reset', 'Görev çubuğuna dön', ArrowDownToLine],
] as const;

export function formatTime(seconds: number) {
  return [Math.floor(seconds / 60), seconds % 60].map(v => String(v).padStart(2, '0')).join(':');
}

interface Props {
  status: MascotStatus | null;
  onClose: () => void;
  onCommand: (action: MascotCommand | 'capture' | 'hide') => void;
  onActivity: (activity: MenuActivity) => void;
}

export function MascotMenu({status, onClose, onCommand, onActivity}: Props) {
  const [playing, setPlaying] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const timer = status?.timer;
  const locked = status?.locked;
  useEffect(() => {
    panel.current?.focus({ preventScroll: true });
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Escape') playing ? setPlaying(false) : onClose();
    };
    window.addEventListener('keydown', key);
    window.addEventListener('blur', onClose);
    return () => {
      window.removeEventListener('keydown', key);
      window.removeEventListener('blur', onClose);
    };
  }, [playing, onClose]);

  return <div className={styles.contextMenu} ref={panel} tabIndex={-1} role="dialog" aria-label="Dali menüsü">
    <header>
      {playing && <button aria-label="Geri" onClick={() => setPlaying(false)}><ArrowLeft/></button>}
      <strong>{playing ? 'Aktiviteler' : 'Dali'}</strong>
      {!playing && status && !locked && <button className={styles.progress} onClick={() => onCommand('today')} title="Günlük Akış’ı aç">
        Bugün · {status.completed}/{status.total}<ChevronRight/>
      </button>}
      <button aria-label="Menüyü kapat" onClick={onClose}><X/></button>
    </header>
    {playing ? <div className={styles.activities}>
      {activities.map(([id, label, Icon]) =>
        <button key={id} onClick={() => onActivity(id)}><Icon/>{label}</button>)}
    </div> : <>
      {locked ? <button onClick={() => onCommand('today')}><LockKeyhole/>Dali kilidini aç</button> : <>
        <button className={styles.primary} onClick={() => onCommand('capture')}><Plus/>Hızlı görev</button>
        {timer && <button onClick={() => onCommand('timer')}>
          {timer.running ? <Pause/> : <Play/>}
          {timer.running ? 'Duraklat' : timer.remaining > 0 && timer.remaining < timer.total ? 'Devam et' : timer.isBreak ? 'Mola başlat' : 'Odaklan'}
          <span className={styles.duration}><Timer/>{formatTime(timer.remaining || timer.total)}</span>
        </button>}
        <button onClick={() => onCommand('assistant')}><Sparkles/>Dali’ye sor</button>
      </>}
      <button onClick={() => setPlaying(true)}><Dices/>Aktiviteler<ChevronRight className={styles.end}/></button>
      <footer>
        {!locked && status && <>
          <button onClick={() => onCommand('roam')} title={status.roam ? 'Yerinde kal' : 'Gezinmeye başla'} aria-label="Otomatik gezinme" aria-pressed={status.roam}>
            {status.roam ? <Footprints/> : <Pin/>}
          </button>
          <button onClick={() => onCommand('bubbles')} title={status.bubbles ? 'Baloncukları kapat' : 'Baloncukları aç'} aria-label="Baloncuklar" aria-pressed={status.bubbles}>
            {status.bubbles ? <MessageCircle/> : <MessageCircleOff/>}
          </button>
        </>}
        <button className={styles.end} onClick={() => onCommand('hide')}><EyeOff/>Gizle</button>
      </footer>
    </>}
  </div>;
}
