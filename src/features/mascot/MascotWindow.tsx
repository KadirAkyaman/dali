import React, { useCallback, useEffect, useRef, useState } from 'react';
import { invoke, isTauri } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import {
  computeEyeOffset,
  computeThrowVelocity,
  DragSample,
  getFloorY,
  MASCOT_WINDOW_SIZE,
  MascotPhysicsState,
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

interface MascotEventPayload {
  type: string;
  payload?: string | null;
}

interface MascotConfigPayload {
  roam: boolean;
  bubbles: boolean;
}

const BORED_IDLE_MS = 35_000;
const PAINT_IDLE_MS = 55_000;

const pick = <T,>(items: T[]): T => items[Math.floor(Math.random() * items.length)];

const PET_LINES = [
  'Hehe, gıdıklandım! 🧡',
  'Oh mis gibi sevildim ♥',
  'Bıyıklarıma dikkat hehe',
  'Çok tatlısın ya! 🍊',
  'Mırıldanıyorum... ♥',
];

const EXCITED_CREATE_LINES = [
  'Oo yeni görev mi geliyor? ✨',
  'Yaz bakalım, harika olacak!',
  'Heyecanlandım! 🍊',
  'Yeni fikir kokusu alıyorum ✨',
];

const CREATED_LINES = [
  'Listeye eklendi, hallederiz! 💪',
  'Harika plan! Yanındayım 🍊',
  'Süper görev, başlasın! ✨',
];

const CELEBRATE_LINES = [
  'Süpersin! Bir görev daha bitti! 🎉',
  'Efsane gidiyorsun! 🌟',
  'Şaheser gibi tamamladın! 🎨',
  'Alkışlıyorum! Bravo! 👏',
];

const THROW_LINES = [
  'Vuuuuhuuu! 🍊',
  'Berem düşmesin!!',
  'Uçuyoruuuum! ✨',
  'Weeeee! 🎈',
];

const DIZZY_LINES = [
  'Başım döndüüü... 💫',
  'Yıldızlar görüyorum...',
  'Vay be ne fırlattın! 💫',
];

const PAINT_LINES = [
  'Sürreal bir şaheser çiziyorum 🎨',
  'Eriyen saat mi çizsem acaba? 🖌️',
  'İlham geldi! Tuval hazır ✨',
  'Küçük bir sanat molası 🎨',
];

export const MascotWindow: React.FC = () => {
  const [mood, setMood] = useState<MascotMood>('idle');
  const [eyeOffset, setEyeOffset] = useState({ dx: 0, dy: 0 });
  const [facing, setFacing] = useState<1 | -1>(1);
  const [squash, setSquash] = useState({ sx: 1, sy: 1 });
  const [tiltDeg, setTiltDeg] = useState(0);
  const [isBlinking, setIsBlinking] = useState(false);
  const [isAirborne, setIsAirborne] = useState(false);
  const [artworkIndex, setArtworkIndex] = useState(0);
  const [bubble, setBubble] = useState<string | null>('Merhaba! Ben Dali 🍊');
  const [menuOpen, setMenuOpen] = useState(false);

  const configRef = useRef<MascotConfigPayload>({ roam: true, bubbles: true });
  const boundsRef = useRef<WorkAreaBounds>({
    workLeft: 0,
    workTop: 0,
    workRight: 1920,
    workBottom: 1040,
  });
  const physRef = useRef<MascotPhysicsState>({
    x: 1650,
    y: 858,
    vx: 0,
    vy: 0,
    grounded: true,
    facing: 1,
  });
  const cursorRef = useRef({ x: 960, y: 540, idleMs: 0 });
  const eyeRef = useRef({ dx: 0, dy: 0 });
  const squashRef = useRef({ sx: 1, sy: 1 });
  const tiltRef = useRef(0);
  const moodRef = useRef<MascotMood>('idle');
  const moodLockUntilRef = useRef<number>(0);
  const manualPaintUntilRef = useRef<number>(0);
  const wasIdlePaintingRef = useRef(false);
  const roamTargetRef = useRef<number | null>(null);
  const nextRoamAtRef = useRef<number>(Date.now() + 5500);
  const lastSentPosRef = useRef({ x: -9999, y: -9999 });
  const posInFlightRef = useRef(false);
  const queuedPosRef = useRef<{ x: number; y: number } | null>(null);
  const lastIgnoreCursorRef = useRef<boolean | null>(null);
  const menuOpenRef = useRef(false);

  // Drag state refs
  const isDraggingRef = useRef(false);
  const dragStartScreenRef = useRef({ x: 0, y: 0 });
  const grabOffsetRef = useRef({ x: 100, y: 120 });
  const dragSamplesRef = useRef<DragSample[]>([]);
  const dragMovedRef = useRef(false);

  // Hover rub petting refs
  const hoverPetRef = useRef({ lastX: 0, lastY: 0, distance: 0, windowStart: 0, cooldownUntil: 0 });

  // Bubble timeout ref
  const bubbleTimerRef = useRef<number | null>(null);

  const setMoodSync = useCallback((next: MascotMood) => {
    moodRef.current = next;
    setMood(next);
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
    const rx = Math.round(x);
    const ry = Math.round(y);
    if (!force && rx === lastSentPosRef.current.x && ry === lastSentPosRef.current.y) {
      return;
    }
    lastSentPosRef.current = { x: rx, y: ry };
    if (!isTauri()) return;
    if (posInFlightRef.current) {
      queuedPosRef.current = { x: rx, y: ry };
      return;
    }
    const send = (tx: number, ty: number) => {
      posInFlightRef.current = true;
      void invoke('set_mascot_position', { x: tx, y: ty })
        .catch(() => {})
        .finally(() => {
          const next = queuedPosRef.current;
          queuedPosRef.current = null;
          if (next) {
            send(next.x, next.y);
          } else {
            posInFlightRef.current = false;
          }
        });
    };
    send(rx, ry);
  }, []);

  const setClickThrough = useCallback((ignore: boolean) => {
    if (lastIgnoreCursorRef.current === ignore) return;
    lastIgnoreCursorRef.current = ignore;
    if (isTauri()) {
      void invoke('set_mascot_ignore_cursor', { ignore }).catch(() => {});
    }
  }, []);

  const triggerJump = useCallback((text = 'Hoop! 🍊') => {
    setMenuOpen(false);
    manualPaintUntilRef.current = 0;
    wasIdlePaintingRef.current = false;
    roamTargetRef.current = null;
    physRef.current.grounded = false;
    physRef.current.vy = -790;
    physRef.current.vx = (Math.random() - 0.5) * 340;
    squashRef.current = { sx: 0.84, sy: 1.22 };
    moodLockUntilRef.current = 0;
    setMoodSync('falling');
    setIsAirborne(true);
    showBubble(text, 2200);
  }, [setMoodSync, showBubble]);

  const triggerManualPaint = useCallback(() => {
    setMenuOpen(false);
    roamTargetRef.current = null;
    physRef.current.vx = 0;
    physRef.current.vy = 0;
    const floorY = getFloorY(boundsRef.current);
    physRef.current.y = floorY;
    physRef.current.grounded = true;
    pushWindowPosition(physRef.current.x, floorY);
    setArtworkIndex((prev) => (prev + 1) % 4);
    manualPaintUntilRef.current = Date.now() + 20_000;
    moodLockUntilRef.current = manualPaintUntilRef.current;
    setMoodSync('painting');
    setIsAirborne(false);
    showBubble(pick(PAINT_LINES), 4200);
  }, [pushWindowPosition, setMoodSync, showBubble]);

  const triggerPet = useCallback(() => {
    manualPaintUntilRef.current = 0;
    wasIdlePaintingRef.current = false;
    roamTargetRef.current = null;
    squashRef.current = { sx: 1.16, sy: 0.86 };
    moodLockUntilRef.current = Date.now() + 2400;
    setMoodSync('petted');
    showBubble(pick(PET_LINES), 2400);
  }, [setMoodSync, showBubble]);

  const resetToTaskbar = useCallback(() => {
    setMenuOpen(false);
    manualPaintUntilRef.current = 0;
    wasIdlePaintingRef.current = false;
    roamTargetRef.current = null;
    const bounds = boundsRef.current;
    const targetX = Math.max(bounds.workLeft + 24, bounds.workRight - MASCOT_WINDOW_SIZE - 42);
    const targetY = getFloorY(bounds);
    physRef.current = {
      x: targetX,
      y: targetY,
      vx: 0,
      vy: 0,
      grounded: true,
      facing: -1,
    };
    setFacing(-1);
    setIsAirborne(false);
    squashRef.current = { sx: 1.18, sy: 0.84 };
    moodLockUntilRef.current = Date.now() + 1200;
    setMoodSync('idle');
    pushWindowPosition(targetX, targetY, true);
    showBubble('Görev çubuğundayım! 🍊', 2200);
  }, [pushWindowPosition, setMoodSync, showBubble]);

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
    const greetingTimer = window.setTimeout(() => setBubble(null), 3200);
    return () => {
      window.clearTimeout(greetingTimer);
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
    let blinkTimeout: number | null = null;
    const scheduleBlink = () => {
      const wait = 2600 + Math.random() * 2600;
      blinkTimeout = window.setTimeout(() => {
        setIsBlinking(true);
        window.setTimeout(() => {
          setIsBlinking(false);
          scheduleBlink();
        }, 145);
      }, wait);
    };
    scheduleBlink();
    return () => {
      if (blinkTimeout) window.clearTimeout(blinkTimeout);
    };
  }, []);

  // Rotate canvas artwork periodically while painting
  useEffect(() => {
    if (mood !== 'painting') return;
    const timer = window.setInterval(() => {
      setArtworkIndex((prev) => (prev + 1) % 4);
    }, 12_000);
    return () => window.clearInterval(timer);
  }, [mood]);

  // Listen to Tauri mascot events & config
  useEffect(() => {
    if (!isTauri()) return;
    let unlistenEvent: (() => void) | null = null;
    let unlistenConfig: (() => void) | null = null;

    void listen<MascotEventPayload>('dali://mascot-event', (event) => {
      const { type } = event.payload || {};
      if (!type) return;

      if (type === 'task_creating' || type === 'test_excited') {
        manualPaintUntilRef.current = 0;
        wasIdlePaintingRef.current = false;
        roamTargetRef.current = null;
        squashRef.current = { sx: 0.9, sy: 1.14 };
        moodLockUntilRef.current = Date.now() + 3600;
        setMoodSync('excited');
        showBubble(pick(EXCITED_CREATE_LINES), 3400);
      } else if (type === 'task_created') {
        manualPaintUntilRef.current = 0;
        wasIdlePaintingRef.current = false;
        roamTargetRef.current = null;
        squashRef.current = { sx: 0.88, sy: 1.16 };
        moodLockUntilRef.current = Date.now() + 2800;
        setMoodSync('excited');
        showBubble(pick(CREATED_LINES), 2800);
      } else if (type === 'task_completed' || type === 'test_celebrate') {
        manualPaintUntilRef.current = 0;
        wasIdlePaintingRef.current = false;
        roamTargetRef.current = null;
        squashRef.current = { sx: 0.86, sy: 1.18 };
        moodLockUntilRef.current = Date.now() + 4200;
        setMoodSync('celebrating');
        showBubble(pick(CELEBRATE_LINES), 4000);
      } else if (type === 'test_paint') {
        triggerManualPaint();
      } else if (type === 'test_jump') {
        triggerJump('Hoop! Zıpladım! 🍊');
      } else if (type === 'reset_position') {
        resetToTaskbar();
      }
    }).then((fn) => {
      unlistenEvent = fn;
    });

    void listen<MascotConfigPayload>('dali://mascot-config', (event) => {
      if (event.payload) {
        configRef.current = {
          roam: Boolean(event.payload.roam),
          bubbles: Boolean(event.payload.bubbles),
        };
        if (!configRef.current.bubbles) {
          setBubble(null);
        }
        if (!configRef.current.roam && moodRef.current === 'walking') {
          roamTargetRef.current = null;
          setMoodSync('idle');
        }
      }
    }).then((fn) => {
      unlistenConfig = fn;
    });

    return () => {
      unlistenEvent?.();
      unlistenConfig?.();
    };
  }, [resetToTaskbar, setMoodSync, showBubble, triggerJump, triggerManualPaint]);

  // Initial sync & 30Hz Win32 cursor / workArea / idle polling + click-through hit testing
  useEffect(() => {
    if (!isTauri()) return;
    let alive = true;
    let initialized = false;
    let inFlight = false;

    const pollEnv = async () => {
      if (!alive || inFlight) return;
      inFlight = true;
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

        // Handle smooth dragging directly from Win32 cursor coordinates (100% DPI-safe)
        if (isDraggingRef.current) {
          const nextX = env.cursor_x - grabOffsetRef.current.x;
          const nextY = env.cursor_y - grabOffsetRef.current.y;
          const distFromStart = Math.hypot(
            env.cursor_x - dragStartScreenRef.current.x,
            env.cursor_y - dragStartScreenRef.current.y
          );
          if (distFromStart >= 7) {
            dragMovedRef.current = true;
            if (moodRef.current !== 'grabbed') {
              setMoodSync('grabbed');
              setIsAirborne(true);
            }
          }
          if (dragMovedRef.current) {
            const bounds = boundsRef.current;
            const clampedX = Math.max(bounds.workLeft - 24, Math.min(bounds.workRight - MASCOT_WINDOW_SIZE + 24, nextX));
            const clampedY = Math.max(bounds.workTop - 20, Math.min(getFloorY(bounds), nextY));
            const prevX = physRef.current.x;
            physRef.current.x = clampedX;
            physRef.current.y = clampedY;
            physRef.current.vx = 0;
            physRef.current.vy = 0;
            physRef.current.grounded = false;
            tiltRef.current = Math.max(-24, Math.min(24, (clampedX - prevX) * 1.4));
            const now = performance.now();
            dragSamplesRef.current.push({ x: clampedX, y: clampedY, t: now });
            if (dragSamplesRef.current.length > 10) {
              dragSamplesRef.current.shift();
            }
            pushWindowPosition(clampedX, clampedY);
          }
          setClickThrough(false);
        } else if (menuOpenRef.current) {
          setClickThrough(false);
        } else {
          // Click-through everywhere except mascot body (+ easel when painting)
          const relX = env.cursor_x - physRef.current.x;
          const relY = env.cursor_y - physRef.current.y;
          const painting = moodRef.current === 'painting';
          const minHitX = painting ? 12 : 40;
          const maxHitX = painting ? 194 : 162;
          const insideBody = relX >= minHitX && relX <= maxHitX && relY >= 64 && relY <= 198;
          setClickThrough(!insideBody);
        }
      } catch {
        // ignore transient IPC error
      } finally {
        inFlight = false;
      }
    };

    void pollEnv();
    const timer = window.setInterval(() => {
      void pollEnv();
    }, 33);

    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [pushWindowPosition, setClickThrough, setMoodSync]);

  // 60fps Animation, Eye-Tracking, Physics & Idle State Machine Loop
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      const wallNow = Date.now();
      const phys = physRef.current;
      const bounds = boundsRef.current;

      // 1. Eye tracking toward global Windows cursor
      const sceneShift = moodRef.current === 'painting' ? -24 : 0;
      const eyeAnchorX = phys.x + 100 + sceneShift;
      const eyeAnchorY = phys.y + 130;
      const targetEye = computeEyeOffset(
        eyeAnchorX,
        eyeAnchorY,
        cursorRef.current.x,
        cursorRef.current.y,
        4.2
      );
      eyeRef.current.dx += (targetEye.dx - eyeRef.current.dx) * Math.min(1, dt * 15);
      eyeRef.current.dy += (targetEye.dy - eyeRef.current.dy) * Math.min(1, dt * 15);

      // 2. Squash & stretch spring return
      squashRef.current.sx += (1 - squashRef.current.sx) * Math.min(1, dt * 11);
      squashRef.current.sy += (1 - squashRef.current.sy) * Math.min(1, dt * 11);

      // 3. Physics / Roaming / Idle behavior when not dragging
      if (!isDraggingRef.current) {
        if (!phys.grounded || Math.abs(phys.vx) > 8 || Math.abs(phys.vy) > 8) {
          const step = stepMascotPhysics(phys, bounds, dt);
          physRef.current = step.state;
          pushWindowPosition(step.state.x, step.state.y);

          if (step.bouncedFloor || step.bouncedWall) {
            const impact = step.impactStrength;
            squashRef.current = {
              sx: step.bouncedFloor ? 1 + impact * 0.34 : 1 - impact * 0.22,
              sy: step.bouncedFloor ? 1 - impact * 0.28 : 1 + impact * 0.22,
            };
            if (step.bouncedFloor && impact > 0.62) {
              moodLockUntilRef.current = wallNow + 2200;
              setMoodSync('dizzy');
              showBubble(pick(DIZZY_LINES), 2200);
            }
          }

          if (!step.state.grounded) {
            setIsAirborne(true);
            tiltRef.current += (Math.max(-26, Math.min(26, step.state.vx * 0.03)) - tiltRef.current) * Math.min(1, dt * 10);
            if (moodRef.current !== 'falling' && moodRef.current !== 'dizzy') {
              setMoodSync('falling');
            }
          } else {
            setIsAirborne(false);
            tiltRef.current *= Math.pow(0.8, dt * 60);
            if (moodRef.current === 'falling' && wallNow >= moodLockUntilRef.current) {
              setMoodSync('idle');
            }
          }

          if (step.state.facing !== facing) {
            setFacing(step.state.facing);
          }
        } else {
          // Grounded and settled
          setIsAirborne(false);
          tiltRef.current *= Math.pow(0.82, dt * 60);

          // Keep anchored to taskbar floor if monitor workArea changed
          const floorY = getFloorY(bounds);
          if (Math.abs(phys.y - floorY) > 1.5) {
            phys.y = floorY;
            pushWindowPosition(phys.x, floorY);
          }

          const locked = wallNow < moodLockUntilRef.current;
          const manualPaintActive = wallNow < manualPaintUntilRef.current;

          if (manualPaintActive) {
            if (moodRef.current !== 'painting') {
              setMoodSync('painting');
            }
          } else if (!locked) {
            const idleMs = cursorRef.current.idleMs;

            if (idleMs >= PAINT_IDLE_MS && !menuOpenRef.current) {
              if (moodRef.current !== 'painting') {
                roamTargetRef.current = null;
                wasIdlePaintingRef.current = true;
                setArtworkIndex((prev) => (prev + 1) % 4);
                setMoodSync('painting');
                showBubble(pick(PAINT_LINES), 4200);
              }
            } else if (idleMs >= BORED_IDLE_MS && !menuOpenRef.current) {
              if (moodRef.current !== 'bored') {
                roamTargetRef.current = null;
                setMoodSync('bored');
                showBubble('Biraz sıkıldım sanki... 🥱', 3400);
              }
            } else {
              // User is active!
              if (wasIdlePaintingRef.current && idleMs < 2500) {
                wasIdlePaintingRef.current = false;
                setMoodSync('idle');
                showBubble('Geri döndün! Neler yapıyoruz? 🍊', 2600);
                nextRoamAtRef.current = wallNow + 5000;
              } else if (moodRef.current === 'bored' || moodRef.current === 'painting' || moodRef.current === 'dizzy' || moodRef.current === 'petted' || moodRef.current === 'excited' || moodRef.current === 'celebrating') {
                setMoodSync('idle');
                nextRoamAtRef.current = wallNow + 3500;
              }

              // Taskbar Roaming
              if (configRef.current.roam && !menuOpenRef.current) {
                if (roamTargetRef.current !== null) {
                  const dx = roamTargetRef.current - phys.x;
                  if (Math.abs(dx) <= 4) {
                    phys.x = roamTargetRef.current;
                    roamTargetRef.current = null;
                    nextRoamAtRef.current = wallNow + 4800 + Math.random() * 6800;
                    setMoodSync('idle');
                    pushWindowPosition(phys.x, floorY);
                  } else {
                    const speed = 74;
                    const dir: 1 | -1 = dx > 0 ? 1 : -1;
                    phys.x += dir * Math.min(Math.abs(dx), speed * dt);
                    phys.facing = dir;
                    if (facing !== dir) setFacing(dir);
                    if (moodRef.current !== 'walking') {
                      setMoodSync('walking');
                    }
                    pushWindowPosition(phys.x, floorY);
                  }
                } else if (wallNow >= nextRoamAtRef.current) {
                  roamTargetRef.current = pickNextRoamTarget(phys.x, bounds);
                }
              }
            }
          }
        }
      }

      // Commit React visual transforms
      setEyeOffset({ dx: eyeRef.current.dx, dy: eyeRef.current.dy });
      setSquash({ sx: squashRef.current.sx, sy: squashRef.current.sy });
      setTiltDeg(tiltRef.current);

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [facing, pushWindowPosition, setMoodSync, showBubble]);

  // Pointer handlers: grab / drag / throw / click-pet / hover-pet
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    if (menuOpen) {
      setMenuOpen(false);
      return;
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    isDraggingRef.current = true;
    dragMovedRef.current = false;
    roamTargetRef.current = null;
    manualPaintUntilRef.current = 0;
    wasIdlePaintingRef.current = false;

    const clampedOffsetX = Math.max(48, Math.min(152, e.clientX));
    const clampedOffsetY = Math.max(76, Math.min(168, e.clientY));
    grabOffsetRef.current = { x: clampedOffsetX, y: clampedOffsetY };
    dragStartScreenRef.current = { x: cursorRef.current.x, y: cursorRef.current.y };
    dragSamplesRef.current = [
      { x: physRef.current.x, y: physRef.current.y, t: performance.now() },
    ];
    setClickThrough(false);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingRef.current) return;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    isDraggingRef.current = false;

    if (!dragMovedRef.current) {
      // Short click = pet!
      triggerPet();
      return;
    }

    const { vx, vy } = computeThrowVelocity(dragSamplesRef.current);
    const speed = Math.hypot(vx, vy);
    const floorY = getFloorY(boundsRef.current);

    physRef.current.vx = vx;
    physRef.current.vy = vy;
    physRef.current.grounded = physRef.current.y >= floorY - 2 && vy >= 0;

    if (speed > 560) {
      showBubble(pick(THROW_LINES), 2100);
    }

    if (!physRef.current.grounded) {
      setMoodSync('falling');
      setIsAirborne(true);
    } else {
      setMoodSync('idle');
      setIsAirborne(false);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isDraggingRef.current || menuOpen) return;
    const now = Date.now();
    const pet = hoverPetRef.current;
    if (now < pet.cooldownUntil) return;

    // Only count gentle rubbing over the tangerine head/beret area
    if (e.clientX < 52 || e.clientX > 148 || e.clientY < 70 || e.clientY > 155) {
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

  const handleDoubleClick = () => {
    if (!isTauri()) return;
    moodLockUntilRef.current = Date.now() + 2600;
    setMoodSync('excited');
    showBubble('Hızlı görev açılıyor! ✨', 2200);
    void invoke('open_quick_capture_window').catch(() => {});
  };

  const handleContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    setMenuOpen((prev) => !prev);
  };

  const handleOpenQuickCapture = () => {
    setMenuOpen(false);
    if (isTauri()) {
      void invoke('open_quick_capture_window').catch(() => {});
    }
  };

  const handleHideMascot = () => {
    setMenuOpen(false);
    if (isTauri()) {
      void invoke('notify_mascot_hidden_by_user').catch(() => {});
    }
  };

  return (
    <div className={styles.stage} onContextMenu={handleContextMenu}>
      {bubble && !menuOpen && (
        <div className={styles.speechBubble} role="status">
          {bubble}
        </div>
      )}

      {menuOpen && (
        <div className={styles.contextMenu} role="menu">
          <button type="button" className={styles.menuBtn} onClick={triggerManualPaint}>
            <span>🎨</span>
            <span>Resim Çiz</span>
          </button>
          <button type="button" className={styles.menuBtn} onClick={() => triggerJump('Hoop! Zıpladım! 🍊')}>
            <span>🦘</span>
            <span>Zıpla</span>
          </button>
          <button type="button" className={styles.menuBtn} onClick={handleOpenQuickCapture}>
            <span>✨</span>
            <span>Hızlı Görev +</span>
          </button>
          <button type="button" className={styles.menuBtn} onClick={resetToTaskbar}>
            <span>🐾</span>
            <span>Görev Çubuğuna İn</span>
          </button>
          <div className={styles.menuDivider} />
          <button
            type="button"
            className={`${styles.menuBtn} ${styles.menuBtnDanger}`}
            onClick={handleHideMascot}
          >
            <span>🙈</span>
            <span>Maskotu Gizle</span>
          </button>
        </div>
      )}

      <div
        className={`${styles.interactiveArea} ${mood === 'grabbed' ? styles.interactiveAreaGrabbed : ''}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onDoubleClick={handleDoubleClick}
        title="Sürükle, fırlat, sev veya sağ tıkla!"
      >
        <DaliMascotCharacter
          mood={mood}
          eyeOffset={eyeOffset}
          facing={facing}
          squash={squash}
          tiltDeg={tiltDeg}
          isBlinking={isBlinking}
          isAirborne={isAirborne}
          artworkIndex={artworkIndex}
        />
      </div>
    </div>
  );
};
