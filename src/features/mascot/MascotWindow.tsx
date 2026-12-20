import React, { useCallback, useEffect, useRef, useState } from 'react';
import { invoke, isTauri } from '@tauri-apps/api/core';
import { sendMascotCommand, subscribeMascot, type MascotStatus, type MascotCommand } from '../../services/mascotBridge';
import { MascotMenu, formatTime, type MenuActivity } from './MascotMenu';
import {
  AutonomousActivity,
  clampMascotScale,
  getFloorY,
  isPointInMascotHitbox,
  MASCOT_WINDOW_WIDTH,
  MascotOutfit,
  MascotPhysicsState,
  pickNextActivity,
  pickNextRoamTarget,
  stepMascotPhysics,
  WorkAreaBounds,
} from './mascotEngine';
import { DaliMascotCharacter, MascotMood } from './DaliMascotCharacter';
import styles from './MascotWindow.module.css';

interface MascotEnvResponse {
  work_left: number;
  work_top: number;
  work_right: number;
  work_bottom: number;
  cursor_x: number;
  cursor_y: number;
  idle_ms: number;
  scale_factor: number;
  win_x: number;
  win_y: number;
}

interface MascotDragResult {
  moved: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
}

interface MascotEventPayload {
  type: string;
  payload?: string | null;
}

interface ClimbSession {
  targetY: number;
  phase: 'ascending' | 'summit' | 'descending';
  summitUntil: number;
  slipAtY: number | null; // occasional natural clumsy slip!
}

const SLEEP_IDLE_MS = 55_000;
const PAINT_IDLE_MS = 38_000;

const pick = <T,>(items: T[]): T => items[Math.floor(Math.random() * items.length)];

const PET_LINES = ['Bıyığım biraz yamuldu!', 'Biraz da sol yanağım?', 'Buna ihtiyacım vardı.'];
const EXCITED_CREATE_LINES = ['Sırada ne var?', 'Kalemim hazır.'];
const CREATED_LINES = ['Listeye ekledim.', 'Plan hazır.'];
const CELEBRATE_LINES = ['Bir iş daha tamam!', 'Bu işi de bitirdin.', 'Bir tik daha!'];
const THROW_LINES = ['Berem uçacak!', 'İnişe geçiyorum!'];
const DIZZY_LINES = ['Biraz hızlı indik.', 'Şu yıldızlar da ne?'];
const PAINT_LINES = ['Biraz renk katalım.', 'Son fırça darbesi…'];
const CLIMB_LINES = ['Yukarıda görüşürüz!', 'İpe dikkat!'];
const ROPE_CUT_LINES = ['İp gitti!', 'Tutunamadım!'];
const CLUMSY_SLIP_LINES = ['Elim kaydı!'];
const COFFEE_LINES = ['Kahve molası.', 'Bir yudum daha…'];
const MUSIC_LINES = ['Ritmi yakaladım.', 'Bu parça benim!'];
const READING_LINES = ['Bir sayfa daha…', 'Tam en güzel yerinde.'];
const JUGGLE_LINES = ['Bir, iki, üç!'];
const SLEEP_LINES = ['Biraz dinleneceğim.'];
const PRIVACY_LINES = ['Gözlerim kapalı.'];
const FOCUS_LINES = ['Odak zamanı.'];

export const MascotWindow: React.FC = () => {
  const [mood, setMood] = useState<MascotMood>('idle');
  const [facing, setFacing] = useState<1 | -1>(1);
  const [squash, setSquash] = useState({ sx: 1, sy: 1 });
  const [tiltDeg, setTiltDeg] = useState(0);
  const [isBlinking, setIsBlinking] = useState(false);
  const [isAirborne, setIsAirborne] = useState(false);
  const [artworkIndex, setArtworkIndex] = useState(0);
  const [status, setStatus] = useState<MascotStatus | null>(null);
  const stage = useRef<HTMLDivElement>(null);
  const scale = clampMascotScale(status?.scale ?? .85);
  const outfit = status?.outfit ?? 'artist';
  const focused = useRef(false);
  const enabled = useRef(true);
  const reduced = useRef(false);
  const [ropeSnapped, setRopeSnapped] = useState(false);
  const [bubble, setBubble] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const closeMenu = useCallback(() => setMenuOpen(false), []);
  const visible = status?.enabled !== false;

  const configRef = useRef<{ roam: boolean; bubbles: boolean; scale: number; outfit: MascotOutfit }>({
    roam: true,
    bubbles: true,
    scale: 0.85,
    outfit: 'artist',
  });
  const boundsRef = useRef<WorkAreaBounds>({
    workLeft: 0,
    workTop: 0,
    workRight: 1920,
    workBottom: 1040,
  });
  const physRef = useRef<MascotPhysicsState>({
    x: 1650,
    y: 794,
    vx: 0,
    vy: 0,
    grounded: true,
    facing: 1,
  });
  const cursorRef = useRef({ x: 960, y: 540, idleMs: 0 });
  const squashRef = useRef({ sx: 1, sy: 1 });
  const committedSquashRef = useRef({ sx: 1, sy: 1 });
  const tiltRef = useRef(0);
  const committedTiltRef = useRef(0);
  const facingRef = useRef<1 | -1>(1);
  const airborneRef = useRef(false);
  const moodRef = useRef<MascotMood>('idle');
  const moodLockUntilRef = useRef<number>(0);
  const privacyActiveRef = useRef(false);
  const manualActivityUntilRef = useRef<number>(0);
  const wasIdleActivityRef = useRef(false);
  const lastActivityRef = useRef<AutonomousActivity | null>(null);
  const nextActivityAtRef = useRef<number>(Date.now() + 20000);
  const roamTargetRef = useRef<number | null>(null);
  const postStrollActivityRef = useRef<AutonomousActivity | null>(null);
  const climbRef = useRef<ClimbSession | null>(null);
  const lastSentPosRef = useRef({ x: -9999, y: -9999 });
  const posInFlightRef = useRef(false);
  const queuedPosRef = useRef<{ x: number; y: number } | null>(null);
  const lastIgnoreCursorRef = useRef<boolean | null>(null);
  const menuOpenRef = useRef(false);
  const isDraggingRef = useRef(false);

  // Hover rub petting refs
  const hoverPetRef = useRef({ lastX: 0, lastY: 0, distance: 0, windowStart: 0, cooldownUntil: 0 });
  const bubbleTimerRef = useRef<number | null>(null);
  const ropeSnapTimerRef = useRef<number | null>(null);

  const setMoodSync = useCallback((next: MascotMood) => {
    if (moodRef.current === next) return;
    moodRef.current = next;
    setMood(next);
  }, []);

  const setFacingSync = useCallback((next: 1 | -1) => {
    if (facingRef.current === next) return;
    facingRef.current = next;
    setFacing(next);
  }, []);

  const setAirborneSync = useCallback((next: boolean) => {
    if (airborneRef.current === next) return;
    airborneRef.current = next;
    setIsAirborne(next);
  }, []);

  const showBubble = useCallback((text: string | null, durationMs = 3200) => {
    if (bubbleTimerRef.current) {
      window.clearTimeout(bubbleTimerRef.current);
      bubbleTimerRef.current = null;
    }
    if (!text || !configRef.current.bubbles) {
      setBubble(null);
      return;
    }
    setBubble(text);
    if (durationMs > 0) {
      bubbleTimerRef.current = window.setTimeout(() => {
        setBubble(null);
        bubbleTimerRef.current = null;
      }, durationMs);
    }
  }, []);

  const pushWindowPosition = useCallback((x: number, y: number, force = false) => {
    if (isDraggingRef.current && !force) return;
    if (
      !force &&
      Math.abs(x - lastSentPosRef.current.x) < 0.25 &&
      Math.abs(y - lastSentPosRef.current.y) < 0.25
    ) {
      return;
    }
    lastSentPosRef.current = { x, y };
    if (!isTauri()) return;
    if (posInFlightRef.current) {
      queuedPosRef.current = { x, y };
      return;
    }
    const send = (tx: number, ty: number) => {
      posInFlightRef.current = true;
      void invoke('set_mascot_position', { x: tx, y: ty })
        .catch(() => {})
        .finally(() => {
          const next = queuedPosRef.current;
          queuedPosRef.current = null;
          if (next && !isDraggingRef.current) {
            send(next.x, next.y);
          } else {
            posInFlightRef.current = false;
          }
        });
    };
    send(x, y);
  }, []);

  const setClickThrough = useCallback((ignore: boolean) => {
    if (lastIgnoreCursorRef.current === ignore) return;
    lastIgnoreCursorRef.current = ignore;
    if (isTauri()) {
      void invoke('set_mascot_ignore_cursor', { ignore }).catch(() => {
        lastIgnoreCursorRef.current = null;
      });
    }
  }, []);

  const cancelClimbAndFall = useCallback(
    (cutByUser: boolean) => {
      if (!climbRef.current && moodRef.current !== 'climbing') return;
      climbRef.current = null;
      manualActivityUntilRef.current = 0;
      moodLockUntilRef.current = 0;

      if (cutByUser) {
        setRopeSnapped(true);
        if (ropeSnapTimerRef.current) window.clearTimeout(ropeSnapTimerRef.current);
        ropeSnapTimerRef.current = window.setTimeout(() => {
          setRopeSnapped(false);
          ropeSnapTimerRef.current = null;
        }, 320);
      }

      physRef.current.grounded = false;
      physRef.current.vx = (Math.random() - 0.5) * 280;
      physRef.current.vy = cutByUser ? 140 : 60;
      squashRef.current = { sx: 0.88, sy: 1.15 };
      setMoodSync('falling');
      setAirborneSync(true);
      showBubble(cutByUser ? pick(ROPE_CUT_LINES) : pick(CLUMSY_SLIP_LINES), 2800);
    },
    [setAirborneSync, setMoodSync, showBubble]
  );

  const startClimbing = useCallback(
    (manual = false) => {
      setMenuOpen(false);
      roamTargetRef.current = null;
      postStrollActivityRef.current = null;
      wasIdleActivityRef.current = false;
      setRopeSnapped(false);

      const bounds = boundsRef.current;
      const floorY = getFloorY(bounds);
      const climbHeight = Math.max(220, Math.min(480, (floorY - bounds.workTop) * 0.68));
      const targetY = Math.max(bounds.workTop + 26, floorY - climbHeight);

      // ~35% chance to clumsily slip partway up on autonomous climbs!
      const willSlip = !manual && Math.random() < 0.35;
      const slipAtY = willSlip ? floorY - climbHeight * (0.45 + Math.random() * 0.38) : null;

      climbRef.current = {
        targetY,
        phase: 'ascending',
        summitUntil: 0,
        slipAtY,
      };
      physRef.current.vx = 0;
      physRef.current.vy = 0;
      physRef.current.grounded = false;
      manualActivityUntilRef.current = Date.now() + 26_000;
      moodLockUntilRef.current = manualActivityUntilRef.current;
      lastActivityRef.current = 'climbing';
      setMoodSync('climbing');
      setAirborneSync(true);
      showBubble(pick(CLIMB_LINES), 3800);
    },
    [setAirborneSync, setMoodSync, showBubble]
  );

  const startGroundedActivity = useCallback(
    (activity: Exclude<AutonomousActivity, 'stroll' | 'climbing'>, durationMs = 11_000) => {
      setMenuOpen(false);
      climbRef.current = null;
      roamTargetRef.current = null;
      const floorY = getFloorY(boundsRef.current);
      physRef.current.vx = 0;
      physRef.current.vy = 0;
      physRef.current.y = floorY;
      physRef.current.grounded = true;
      pushWindowPosition(physRef.current.x, floorY);

      lastActivityRef.current = activity;
      manualActivityUntilRef.current = Date.now() + durationMs;
      moodLockUntilRef.current = manualActivityUntilRef.current;
      setAirborneSync(false);

      if (activity === 'painting') {
        setArtworkIndex((prev) => (prev + 1) % 4);
        setMoodSync('painting');
        showBubble(pick(PAINT_LINES), 4000);
      } else if (activity === 'coffee') {
        setMoodSync('coffee');
        showBubble(pick(COFFEE_LINES), 3400);
      } else if (activity === 'music') {
        setMoodSync('music');
        showBubble(pick(MUSIC_LINES), 3400);
      } else if (activity === 'reading') {
        setMoodSync('reading');
        showBubble(pick(READING_LINES), 3400);
      } else if (activity === 'juggling') {
        setMoodSync('juggling');
        showBubble(pick(JUGGLE_LINES), 3400);
      }
    },
    [pushWindowPosition, setAirborneSync, setMoodSync, showBubble]
  );

  const triggerJump = useCallback(
    (text = 'Hoop! 🍊') => {
      setMenuOpen(false);
      climbRef.current = null;
      manualActivityUntilRef.current = 0;
      wasIdleActivityRef.current = false;
      roamTargetRef.current = null;
      physRef.current.grounded = false;
      physRef.current.vy = -790;
      physRef.current.vx = (Math.random() - 0.5) * 340;
      squashRef.current = { sx: 0.84, sy: 1.22 };
      moodLockUntilRef.current = 0;
      setMoodSync('falling');
      setAirborneSync(true);
      showBubble(text, 2200);
    },
    [setAirborneSync, setMoodSync, showBubble]
  );

  const triggerPet = useCallback(() => {
    if (privacyActiveRef.current) {
      showBubble('Şifrene bakmıyorum, söz! 🙈', 2200);
      return;
    }
    climbRef.current = null;
    manualActivityUntilRef.current = 0;
    wasIdleActivityRef.current = false;
    roamTargetRef.current = null;
    squashRef.current = { sx: 1.16, sy: 0.86 };
    moodLockUntilRef.current = Date.now() + 2400;
    setMoodSync('petted');
    showBubble(pick(PET_LINES), 2400);
  }, [setMoodSync, showBubble]);

  const resetToTaskbar = useCallback(() => {
    setMenuOpen(false);
    climbRef.current = null;
    manualActivityUntilRef.current = 0;
    wasIdleActivityRef.current = false;
    roamTargetRef.current = null;
    const bounds = boundsRef.current;
    const targetX = Math.max(bounds.workLeft + 24, bounds.workRight - MASCOT_WINDOW_WIDTH - 42);
    const targetY = getFloorY(bounds);
    physRef.current = {
      x: targetX,
      y: targetY,
      vx: 0,
      vy: 0,
      grounded: true,
      facing: -1,
    };
    setFacingSync(-1);
    setAirborneSync(false);
    squashRef.current = { sx: 1.18, sy: 0.84 };
    moodLockUntilRef.current = Date.now() + 1200;
    setMoodSync('idle');
    pushWindowPosition(targetX, targetY, true);
    showBubble('Görev çubuğundayım! 🍊', 2200);
  }, [pushWindowPosition, setAirborneSync, setFacingSync, setMoodSync, showBubble]);

  // Transparent background setup for Tauri frameless window
  useEffect(() => {
    const html = document.documentElement;
    const body = document.body;
    const root = document.getElementById('root');
    html.style.background = 'transparent';
    html.style.overflow = 'hidden';
    body.style.background = 'transparent';
    body.style.overflow = 'hidden';
    body.style.margin = '0';
    body.style.padding = '0';
    if (root) {
      root.style.background = 'transparent';
      root.style.overflow = 'hidden';
    }
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const updateMotion = () => { reduced.current = preference.matches; };
    updateMotion();
    preference.addEventListener('change', updateMotion);
    return () => {
      preference.removeEventListener('change', updateMotion);
      if (bubbleTimerRef.current) window.clearTimeout(bubbleTimerRef.current);
      if (ropeSnapTimerRef.current) window.clearTimeout(ropeSnapTimerRef.current);
    };
  }, []);

  useEffect(() => {
    menuOpenRef.current = menuOpen;
    if (menuOpen) {
      setClickThrough(false);
    }
  }, [menuOpen, setClickThrough]);

  // Periodic natural blinking
  useEffect(() => {
    if (!visible) return;
    let blinkTimeout: number | null = null;
    const scheduleBlink = () => {
      const wait = 2600 + Math.random() * 2600;
      blinkTimeout = window.setTimeout(() => {
        setIsBlinking(true);
        blinkTimeout = window.setTimeout(() => {
          setIsBlinking(false);
          scheduleBlink();
        }, 145);
      }, wait);
    };
    scheduleBlink();
    return () => {
      if (blinkTimeout) window.clearTimeout(blinkTimeout);
    };
  }, [visible]);

  // Rotate canvas artwork periodically while painting
  useEffect(() => {
    if (mood !== 'painting') return;
    const timer = window.setInterval(() => {
      setArtworkIndex((prev) => (prev + 1) % 4);
    }, 12_000);
    return () => window.clearInterval(timer);
  }, [mood]);

  // Listen to Tauri mascot events, config & native drag-start signal
  useEffect(() => {
    if (!isTauri()) return;
    const unlistenEvent = subscribeMascot<MascotEventPayload>('dali://mascot-event', ({ type }) => {
      if (!type || (!enabled.current && type !== 'password_blur')) return;

      if (type === 'password_focus') {
        privacyActiveRef.current = true;
        setMenuOpen(false);
        climbRef.current = null;
        roamTargetRef.current = null;
        const floorY = getFloorY(boundsRef.current);
        if (!physRef.current.grounded) {
          physRef.current.y = floorY;
          physRef.current.grounded = true;
          physRef.current.vx = 0;
          physRef.current.vy = 0;
          pushWindowPosition(physRef.current.x, floorY);
        }
        manualActivityUntilRef.current = Date.now() + 45_000;
        moodLockUntilRef.current = manualActivityUntilRef.current;
        setAirborneSync(false);
        setMoodSync('privacy');
        showBubble(pick(PRIVACY_LINES), 3400);
        return;
      }

      if (type === 'password_blur') {
        if (privacyActiveRef.current) {
          privacyActiveRef.current = false;
          manualActivityUntilRef.current = 0;
          moodLockUntilRef.current = Date.now() + 1400;
          setMoodSync('idle');
          showBubble('Tamamdır, bakmadım bile! 🔒', 2000);
        }
        return;
      }

      // If privacy is active, don't interrupt hiding eyes unless explicit test button
      if (privacyActiveRef.current && !type.startsWith('test_')) {
        return;
      }
      privacyActiveRef.current = false;

      if (type === 'test_pet') {
        triggerPet();
      } else if (type === 'task_creating' || type === 'test_excited') {
        climbRef.current = null;
        manualActivityUntilRef.current = 0;
        wasIdleActivityRef.current = false;
        roamTargetRef.current = null;
        squashRef.current = { sx: 0.9, sy: 1.14 };
        moodLockUntilRef.current = Date.now() + 3600;
        setMoodSync('excited');
        showBubble(pick(EXCITED_CREATE_LINES), 3400);
      } else if (type === 'task_created') {
        climbRef.current = null;
        manualActivityUntilRef.current = 0;
        wasIdleActivityRef.current = false;
        roamTargetRef.current = null;
        squashRef.current = { sx: 0.88, sy: 1.16 };
        moodLockUntilRef.current = Date.now() + 2800;
        setMoodSync('excited');
        showBubble(pick(CREATED_LINES), 2800);
      } else if (type === 'task_completed' || type === 'focus_completed' || type === 'test_celebrate') {
        climbRef.current = null;
        manualActivityUntilRef.current = 0;
        wasIdleActivityRef.current = false;
        roamTargetRef.current = null;
        squashRef.current = { sx: 0.86, sy: 1.18 };
        moodLockUntilRef.current = Date.now() + 4200;
        setMoodSync('celebrating');
        showBubble(type === 'focus_completed' ? 'Odak seansın tamamlandı.' : pick(CELEBRATE_LINES), 3000);
      } else if (type === 'focus_started' || type === 'test_focus') {
        climbRef.current = null;
        manualActivityUntilRef.current = 0;
        roamTargetRef.current = null;
        squashRef.current = { sx: 0.9, sy: 1.14 };
        moodLockUntilRef.current = Date.now() + 5000;
        setMoodSync('focus_cheer');
        showBubble(pick(FOCUS_LINES), 4200);
      } else if (type === 'test_paint') {
        startGroundedActivity('painting', 18_000);
      } else if (type === 'test_climb') {
        startClimbing(true);
      } else if (type === 'test_coffee') {
        startGroundedActivity('coffee', 10_000);
      } else if (type === 'test_music') {
        startGroundedActivity('music', 10_000);
      } else if (type === 'test_reading') {
        startGroundedActivity('reading', 10_000);
      } else if (type === 'test_juggling') {
        startGroundedActivity('juggling', 9_000);
      } else if (type === 'test_sleep') {
        climbRef.current = null;
        manualActivityUntilRef.current = Date.now() + 10_000;
        moodLockUntilRef.current = manualActivityUntilRef.current;
        setMoodSync('sleeping');
        showBubble(pick(SLEEP_LINES), 3400);
      } else if (type === 'test_privacy') {
        privacyActiveRef.current = false;
        climbRef.current = null;
        manualActivityUntilRef.current = Date.now() + 4500;
        moodLockUntilRef.current = manualActivityUntilRef.current;
        setMoodSync('privacy');
        showBubble(pick(PRIVACY_LINES), 3800);
      } else if (type === 'test_jump') {
        triggerJump('Hoop! Zıpladım! 🍊');
      } else if (type === 'reset_position') {
        resetToTaskbar();
      }
    });

    const unlistenConfig = subscribeMascot<MascotStatus>('dali://mascot-status', next => {
      const startingFocus = !focused.current && next.timer?.running;
      const pinning = configRef.current.roam && !next.roam;
      enabled.current = next.enabled;
      focused.current = !!next.timer?.running;
      configRef.current = { ...next, scale: clampMascotScale(next.scale) };
      setStatus(next);
      if (!next.bubbles || next.locked || !next.enabled) showBubble(null);
      if (next.locked || !next.enabled) setMenuOpen(false);
      if (startingFocus || pinning || !next.enabled) {
        roamTargetRef.current = null;
        postStrollActivityRef.current = null;
        if (climbRef.current) {
          climbRef.current = null;
          physRef.current.grounded = false;
        }
        if (!privacyActiveRef.current && moodRef.current !== 'focus_cheer') {
          manualActivityUntilRef.current = 0;
          moodLockUntilRef.current = 0;
          setMoodSync('idle');
        }
      }
    }, () => { void sendMascotCommand('ready').catch(() => {}); });

    const unlistenDragStart = subscribeMascot('dali://mascot-drag-start', () => {
      if (isDraggingRef.current) {
        climbRef.current = null;
        setMoodSync('grabbed');
        setAirborneSync(true);
      }
    });

    return () => {
      unlistenEvent?.();
      unlistenConfig?.();
      unlistenDragStart?.();
    };
  }, [
    pushWindowPosition,
    resetToTaskbar,
    setAirborneSync,
    setMoodSync,
    showBubble,
    startClimbing,
    startGroundedActivity,
    triggerJump,
    triggerPet,
  ]);

  // Poll less often while the pointer is far away. Native drag still runs independently.
  useEffect(() => {
    if (!isTauri() || !visible) return;
    let alive = true;
    let initialized = false;
    let timer = 0;

    const pollEnv = async () => {
      let interval = 36;
      try {
        const env = await invoke<MascotEnvResponse>('get_mascot_env');
        if (!alive) return;

        boundsRef.current = {
          workLeft: env.work_left,
          workTop: env.work_top,
          workRight: env.work_right,
          workBottom: env.work_bottom,
        };
        cursorRef.current = {
          x: env.cursor_x,
          y: env.cursor_y,
          idleMs: env.idle_ms,
        };

        if (!initialized) {
          initialized = true;
          const floorY = getFloorY(boundsRef.current);
          physRef.current.x = env.win_x;
          physRef.current.y = floorY;
          physRef.current.grounded = true;
          pushWindowPosition(env.win_x, floorY, true);
        }

        if (isDraggingRef.current) {
          physRef.current.x = env.win_x;
          physRef.current.y = env.win_y;
          setClickThrough(false);
        } else if (menuOpenRef.current) {
          setClickThrough(false);
        } else {
          const relX = env.cursor_x - env.win_x;
          const relY = env.cursor_y - env.win_y;
          const size = configRef.current.scale;
          if (Math.abs(relX - 110) > 380 || Math.abs(relY - 180) > 380) interval = 90;
          const inside = isPointInMascotHitbox(relX, relY, size, moodRef.current);
          setClickThrough(!inside);
          if (stage.current && moodRef.current === 'idle' && !reduced.current) {
            const dx = relX - 110;
            const dy = relY - (246 - 66 * size);
            const distance = Math.max(100, Math.hypot(dx, dy));
            stage.current.style.setProperty('--look-x', Math.round(4 * dx / distance) + 'px');
            stage.current.style.setProperty('--look-y', Math.round(3 * dy / distance) + 'px');
          }
        }
      } catch {
        // ignore transient IPC error
      } finally {
        if (alive) timer = window.setTimeout(pollEnv, interval);
      }
    };

    void pollEnv();
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [pushWindowPosition, setClickThrough, visible]);

  // 60fps Animation, Climbing, Physics & Purposeful Behavior Director Loop
  useEffect(() => {
    if (!visible || menuOpen) return;
    let rafId = 0;
    let lastTime = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      const wallNow = Date.now();
      const phys = physRef.current;
      const bounds = boundsRef.current;
      const floorY = getFloorY(bounds);

      // Squash & stretch spring return
      const sqLerp = Math.min(1, dt * 11);
      squashRef.current.sx += (1 - squashRef.current.sx) * sqLerp;
      squashRef.current.sy += (1 - squashRef.current.sy) * sqLerp;

      if (isDraggingRef.current) {
        tiltRef.current *= Math.pow(0.84, dt * 60);
      } else if (climbRef.current) {
        // === ACTIVE ROPE CLIMBING SIMULATION ===
        const climb = climbRef.current;
        tiltRef.current *= Math.pow(0.85, dt * 60);
        setMoodSync('climbing');
        setAirborneSync(true);

        if (climb.phase === 'ascending') {
          // Each grip pulls the body up, then eases off as the other hand reaches.
          phys.y -= (56 + 25 * Math.sin(now * Math.PI / 200)) * dt;
          pushWindowPosition(phys.x, phys.y);

          if (climb.slipAtY !== null && phys.y <= climb.slipAtY) {
            cancelClimbAndFall(false);
          } else if (phys.y <= climb.targetY) {
            phys.y = climb.targetY;
            pushWindowPosition(phys.x, phys.y);
            climb.phase = 'summit';
            climb.summitUntil = wallNow + 2600;
            showBubble('Zirveye ulaştım!', 2400);
          }
        } else if (climb.phase === 'summit') {
          if (wallNow >= climb.summitUntil) {
            climb.phase = 'descending';
            showBubble('İnişe geçiyorum 🧗', 1800);
          }
        } else {
          phys.y += 88 * dt;
          if (phys.y >= floorY) {
            phys.y = floorY;
            phys.grounded = true;
            climbRef.current = null;
            manualActivityUntilRef.current = 0;
            moodLockUntilRef.current = 0;
            squashRef.current = { sx: 1.16, sy: 0.86 };
            setAirborneSync(false);
            setMoodSync('idle');
            nextActivityAtRef.current = wallNow + 7000 + Math.random() * 6000;
            pushWindowPosition(phys.x, floorY);
          } else {
            pushWindowPosition(phys.x, phys.y);
          }
        }
      } else if (!phys.grounded || Math.abs(phys.vx) > 8 || Math.abs(phys.vy) > 8) {
        // === GRAVITY / BOUNCE PHYSICS ===
        const step = stepMascotPhysics(phys, bounds, dt);
        physRef.current = step.state;
        pushWindowPosition(step.state.x, step.state.y);

        if (step.bouncedFloor || step.bouncedWall) {
          const impact = step.impactStrength;
          squashRef.current = {
            sx: step.bouncedFloor ? 1 + impact * 0.34 : 1 - impact * 0.22,
            sy: step.bouncedFloor ? 1 - impact * 0.28 : 1 + impact * 0.22,
          };
          if (step.bouncedFloor && impact > 0.52) {
            moodLockUntilRef.current = wallNow + 2200;
            setMoodSync('dizzy');
            showBubble(pick(DIZZY_LINES), 2200);
          }
        }

        if (!step.state.grounded) {
          setAirborneSync(true);
          const targetTilt = Math.max(-22, Math.min(22, step.state.vx * 0.025));
          tiltRef.current += (targetTilt - tiltRef.current) * Math.min(1, dt * 10);
          if (moodRef.current !== 'falling' && moodRef.current !== 'dizzy') {
            setMoodSync('falling');
          }
        } else {
          setAirborneSync(false);
          tiltRef.current *= Math.pow(0.8, dt * 60);
          if (moodRef.current === 'falling' && wallNow >= moodLockUntilRef.current) {
            setMoodSync('idle');
            nextActivityAtRef.current = wallNow + 5500 + Math.random() * 5000;
          }
        }

        setFacingSync(step.state.facing);
      } else {
        // === GROUNDED PURPOSEFUL BEHAVIOR DIRECTOR ===
        setAirborneSync(false);
        tiltRef.current *= Math.pow(0.82, dt * 60);

        if (Math.abs(phys.y - floorY) > 1.5) {
          phys.y = floorY;
          pushWindowPosition(phys.x, floorY);
        }

        const locked = wallNow < moodLockUntilRef.current;
        const manualActive = wallNow < manualActivityUntilRef.current;

        if (privacyActiveRef.current) {
          setMoodSync('privacy');
        } else if (!manualActive && !locked && (focused.current || reduced.current)) {
          roamTargetRef.current = null;
          postStrollActivityRef.current = null;
          setMoodSync('idle');
        } else if (!manualActive && !locked) {
          const idleMs = cursorRef.current.idleMs;

          if (idleMs >= SLEEP_IDLE_MS && !menuOpenRef.current) {
            if (moodRef.current !== 'sleeping') {
              roamTargetRef.current = null;
              wasIdleActivityRef.current = true;
              setMoodSync('sleeping');
              showBubble(pick(SLEEP_LINES), 3800);
            }
          } else if (idleMs >= PAINT_IDLE_MS && !menuOpenRef.current) {
            if (moodRef.current !== 'painting' && moodRef.current !== 'sleeping') {
              roamTargetRef.current = null;
              wasIdleActivityRef.current = true;
              setArtworkIndex((prev) => (prev + 1) % 4);
              setMoodSync('painting');
              showBubble(pick(PAINT_LINES), 4000);
            }
          } else {
            // User is active!
            if (wasIdleActivityRef.current && idleMs < 2500) {
              wasIdleActivityRef.current = false;
              setMoodSync('idle');
              showBubble('Geri döndün! Neler yapıyoruz? 🍊', 2400);
              nextActivityAtRef.current = wallNow + 6500;
            } else if (moodRef.current !== 'idle' && moodRef.current !== 'walking') {
              // Timed activity just finished cleanly
              setMoodSync('idle');
              nextActivityAtRef.current = wallNow + 18000 + Math.random() * 22000;
            }

            // Walking to a purposeful spot for an activity
            if (roamTargetRef.current !== null && !menuOpenRef.current) {
              const dx = roamTargetRef.current - phys.x;
              if (Math.abs(dx) <= 3) {
                phys.x = roamTargetRef.current;
                roamTargetRef.current = null;
                pushWindowPosition(phys.x, floorY);

                const followUp = postStrollActivityRef.current;
                postStrollActivityRef.current = null;
                if (followUp && followUp !== 'stroll') {
                  if (followUp === 'climbing') {
                    startClimbing(false);
                  } else {
                    startGroundedActivity(followUp, 9500 + Math.random() * 3500);
                  }
                } else {
                  setMoodSync('idle');
                  nextActivityAtRef.current = wallNow + 5500 + Math.random() * 5000;
                }
              } else {
                const speed = Math.min(72 * configRef.current.scale, 14 + Math.abs(dx) * 3);
                const dir: 1 | -1 = dx > 0 ? 1 : -1;
                phys.x += dir * Math.min(Math.abs(dx), speed * dt);
                phys.facing = dir;
                setFacingSync(dir);
                setMoodSync('walking');
                pushWindowPosition(phys.x, floorY);
              }
            } else if (!menuOpenRef.current && wallNow >= nextActivityAtRef.current) {
              // Choose next purposeful life episode!
              const nextAct = pickNextActivity(lastActivityRef.current, configRef.current.roam);
              if (nextAct === 'stroll' && configRef.current.roam) {
                roamTargetRef.current = pickNextRoamTarget(phys.x, bounds);
                // After reaching the new spot, do something fun (coffee / reading / music / juggling / climbing)!
                const after = pickNextActivity('stroll', true);
                postStrollActivityRef.current = after;
              } else if (nextAct === 'climbing') {
                startClimbing(false);
              } else if (nextAct !== 'stroll') {
                startGroundedActivity(nextAct, 9500 + Math.random() * 3500);
              } else {
                nextActivityAtRef.current = wallNow + 6000;
              }
            }
          }
        }
      }

      // Commit React visual transforms only when changed
      if (
        Math.abs(squashRef.current.sx - committedSquashRef.current.sx) > 0.004 ||
        Math.abs(squashRef.current.sy - committedSquashRef.current.sy) > 0.004
      ) {
        committedSquashRef.current = { sx: squashRef.current.sx, sy: squashRef.current.sy };
        setSquash(committedSquashRef.current);
      }

      if (Math.abs(tiltRef.current - committedTiltRef.current) > 0.08) {
        committedTiltRef.current = tiltRef.current;
        setTiltDeg(tiltRef.current);
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [
    visible,
    menuOpen,
    cancelClimbAndFall,
    pushWindowPosition,
    setAirborneSync,
    setFacingSync,
    setMoodSync,
    showBubble,
    startClimbing,
    startGroundedActivity,
  ]);

  // Native 125Hz Win32 Drag & Throw + Short Click Petting
  const handlePointerDown = async (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || isDraggingRef.current || privacyActiveRef.current) return;
    if (menuOpen) {
      setMenuOpen(false);
      return;
    }

    if (!isTauri()) {
      triggerPet();
      return;
    }

    isDraggingRef.current = true;
    queuedPosRef.current = null;
    roamTargetRef.current = null;
    postStrollActivityRef.current = null;
    climbRef.current = null;
    manualActivityUntilRef.current = 0;
    wasIdleActivityRef.current = false;
    setClickThrough(false);

    try {
      const result = await invoke<MascotDragResult>('start_mascot_drag');
      isDraggingRef.current = false;
      lastSentPosRef.current = { x: result.x, y: result.y };

      if (!result.moved) {
        if (Date.now() >= quickCaptureUntil.current) triggerPet();
        return;
      }

      const floorY = getFloorY(boundsRef.current);
      physRef.current.x = result.x;
      physRef.current.y = result.y;
      physRef.current.vx = result.vx;
      physRef.current.vy = result.vy;
      physRef.current.grounded = result.y >= floorY - 2 && result.vy >= 0;

      const speed = Math.hypot(result.vx, result.vy);
      if (speed > 560) {
        showBubble(pick(THROW_LINES), 2100);
      }

      if (!physRef.current.grounded) {
        setMoodSync('falling');
        setAirborneSync(true);
      } else {
        setMoodSync('idle');
        setAirborneSync(false);
      }
    } catch {
      isDraggingRef.current = false;
      setMoodSync('idle');
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    // Allow slicing the rope by swiping across it while holding left mouse button!
    if (moodRef.current === 'climbing' && e.buttons === 1 && e.clientY < 146 && Math.abs(e.clientX - 110) < 28) {
      cancelClimbAndFall(true);
      return;
    }

    if (isDraggingRef.current || menuOpen || moodRef.current === 'climbing') return;
    const now = Date.now();
    const pet = hoverPetRef.current;
    if (now < pet.cooldownUntil) return;

    // Gentle rubbing over the tangerine head area
    if (!isPointInMascotHitbox(e.clientX, e.clientY, scale, moodRef.current)) {
      pet.distance = 0;
      return;
    }

    if (now - pet.windowStart > 850) {
      pet.windowStart = now;
      pet.distance = 0;
      pet.lastX = e.clientX;
      pet.lastY = e.clientY;
      return;
    }

    const stepDist = Math.hypot(e.clientX - pet.lastX, e.clientY - pet.lastY);
    pet.lastX = e.clientX;
    pet.lastY = e.clientY;
    pet.distance += stepDist;

    if (pet.distance > 190 && physRef.current.grounded) {
      pet.distance = 0;
      pet.cooldownUntil = now + 3500;
      triggerPet();
    }
  };

  const quickCaptureUntil = useRef(0);
  const handleDoubleClick = () => {
    if (!isTauri() || moodRef.current === 'climbing') return;
    if (status?.locked || privacyActiveRef.current) return;
    quickCaptureUntil.current = Date.now() + 600;
    moodLockUntilRef.current = Date.now() + 2600;
    setMoodSync('excited');
    showBubble('Hızlı görev açılıyor! ✨', 2200);
    void invoke('open_quick_capture_window').catch(() => {});
  };

  const handleContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    if (isDraggingRef.current) return;
    setMenuOpen((prev) => !prev);
  };

  const runCommand = async (action: MascotCommand | 'capture' | 'hide') => {
    if (action !== 'roam' && action !== 'bubbles') closeMenu();
    if (!isTauri()) return;
    try {
      if (action === 'capture') await invoke('open_quick_capture_window');
      else if (action === 'hide') await invoke('notify_mascot_hidden_by_user');
      else await sendMascotCommand(action);
    } catch {
      showBubble('Dali’ye ulaşılamadı.');
    }
  };

  const runActivity = (choice: MenuActivity) => {
    if (privacyActiveRef.current) return;
    if (choice === 'reset') return resetToTaskbar();
    if (choice === 'jump') return triggerJump();
    if (choice === 'climbing') return startClimbing(true);
    const fun = ['coffee', 'music', 'reading', 'juggling', 'painting'] as const;
    const activity = choice === 'random' ? pick(fun.filter(item => item !== lastActivityRef.current)) : choice;
    startGroundedActivity(activity, activity === 'painting' ? 18_000 : 11_000);
  };

  const timer = status?.timer;
  const bubbleBottom = Math.min(202, 24 + (mood === 'juggling' ? 184 : 156) * scale);
  return (
    <div ref={stage} className={styles.stage} onContextMenu={handleContextMenu}>
      {!menuOpen && bubble && !status?.locked && (
        <div className={styles.speechBubble} role="status" key={bubble} style={{ bottom: bubbleBottom }}>
          {bubble}
        </div>
      )}
      {!menuOpen && !bubble && timer?.running && (
        <div className={styles.timer} style={{ bottom: bubbleBottom }}>
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none" strokeWidth="2">
            <circle cx="8" cy="8" r="6" stroke="#ffffff38"/>
            <circle cx="8" cy="8" r="6" stroke="currentColor" pathLength="1"
              strokeDasharray="1" strokeDashoffset={timer.remaining / timer.total}/>
          </svg>
          {timer.isBreak ? 'Mola' : 'Odak'} · {formatTime(timer.remaining)}
        </div>
      )}
      {menuOpen && <MascotMenu status={status} onClose={closeMenu} onCommand={runCommand} onActivity={runActivity}/>}

      <div
        className={`${styles.interactiveArea} ${mood === 'grabbed' ? styles.interactiveAreaGrabbed : ''}`}
        onPointerDown={(e) => {
          void handlePointerDown(e);
        }}
        onPointerMove={handlePointerMove}
        onDoubleClick={handleDoubleClick}
        title={mood === 'climbing' ? 'İpi kesmek için tıkla' : 'Sağ tık · Menü   Çift tık · Hızlı görev'}
      >
        <DaliMascotCharacter
          mood={mood}
          facing={facing}
          squash={squash}
          tiltDeg={tiltDeg}
          isBlinking={isBlinking}
          isAirborne={isAirborne}
          artworkIndex={artworkIndex}
          scale={scale}
          outfit={outfit}
          ropeSnapped={ropeSnapped}
          onRopeCut={() => cancelClimbAndFall(true)}
        />
      </div>
    </div>
  );
};
