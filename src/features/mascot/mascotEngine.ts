export const MASCOT_WINDOW_WIDTH = 220;
export const MASCOT_WINDOW_HEIGHT = 270;
export const MASCOT_WINDOW_SIZE = MASCOT_WINDOW_WIDTH; // backward-compatible alias
export const MASCOT_FOOT_OFFSET = 24; // aligns character feet cleanly onto taskbar top edge

export type MascotOutfit = 'artist' | 'explorer' | 'wizard' | 'chef' | 'gentleman' | 'cyber';

export interface WorkAreaBounds {
  workLeft: number;
  workTop: number;
  workRight: number;
  workBottom: number;
}

export interface MascotPhysicsState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  grounded: boolean;
  facing: 1 | -1;
}

export interface PhysicsStepResult {
  state: MascotPhysicsState;
  bouncedFloor: boolean;
  bouncedWall: boolean;
  impactStrength: number; // 0..1
}

export interface DragSample {
  x: number;
  y: number;
  t: number;
}

export type AutonomousActivity =
  | 'coffee'
  | 'reading'
  | 'music'
  | 'juggling'
  | 'climbing'
  | 'painting'
  | 'stroll';

const GRAVITY = 2100;
const WALL_RESTITUTION = 0.68;
const FLOOR_RESTITUTION = 0.44;
const CEILING_RESTITUTION = 0.5;
const MIN_BOUNCE_VY = 190;
const MAX_THROW_SPEED = 1750;

export function getFloorY(bounds: WorkAreaBounds): number {
  return bounds.workBottom - MASCOT_WINDOW_HEIGHT + MASCOT_FOOT_OFFSET;
}

export function clampMascotScale(scale: number): number {
  if (!Number.isFinite(scale)) return 0.85;
  return Math.max(0.55, Math.min(1.15, scale));
}

export function stepMascotPhysics(
  prev: MascotPhysicsState,
  bounds: WorkAreaBounds,
  dtRaw: number
): PhysicsStepResult {
  const dt = Math.max(0.001, Math.min(0.05, dtRaw));
  const minX = bounds.workLeft - 14;
  const maxX = Math.max(minX, bounds.workRight - MASCOT_WINDOW_WIDTH + 14);
  const minY = bounds.workTop - 16;
  const floorY = getFloorY(bounds);

  let x = prev.x;
  let y = prev.y;
  let vx = prev.vx;
  let vy = prev.vy;
  let grounded = prev.grounded;
  let facing = prev.facing;
  let bouncedFloor = false;
  let bouncedWall = false;
  let impactStrength = 0;

  if (!grounded) {
    vy += GRAVITY * dt;
    vx *= Math.pow(0.992, dt * 60);
  } else {
    vx *= Math.pow(0.84, dt * 60);
    if (Math.abs(vx) < 6) vx = 0;
  }

  x += vx * dt;
  y += vy * dt;

  if (Math.abs(vx) > 25) {
    facing = vx > 0 ? 1 : -1;
  }

  if (x < minX) {
    x = minX;
    if (vx < 0) {
      vx = -vx * WALL_RESTITUTION;
      bouncedWall = true;
      impactStrength = Math.max(impactStrength, Math.min(1, Math.abs(vx) / 800));
    }
  } else if (x > maxX) {
    x = maxX;
    if (vx > 0) {
      vx = -vx * WALL_RESTITUTION;
      bouncedWall = true;
      impactStrength = Math.max(impactStrength, Math.min(1, Math.abs(vx) / 800));
    }
  }

  if (y < minY) {
    y = minY;
    if (vy < 0) {
      vy = -vy * CEILING_RESTITUTION;
    }
  }

  if (y >= floorY) {
    y = floorY;
    if (vy > MIN_BOUNCE_VY) {
      impactStrength = Math.max(impactStrength, Math.min(1, vy / 950));
      vy = -vy * FLOOR_RESTITUTION;
      vx *= 0.8;
      grounded = false;
      bouncedFloor = true;
    } else {
      if (!grounded && vy > 40) {
        impactStrength = Math.max(impactStrength, Math.min(0.4, vy / 600));
      }
      vy = 0;
      grounded = true;
    }
  } else {
    grounded = false;
  }

  return {
    state: { x, y, vx, vy, grounded, facing },
    bouncedFloor,
    bouncedWall,
    impactStrength,
  };
}

export function computeThrowVelocity(samples: DragSample[]): { vx: number; vy: number } {
  if (samples.length < 2) return { vx: 0, vy: 0 };
  const last = samples[samples.length - 1];
  const cutoff = last.t - 110;
  const first = samples.find((s) => s.t >= cutoff) ?? samples[0];
  const dtSec = (last.t - first.t) / 1000;
  if (dtSec <= 0.005) return { vx: 0, vy: 0 };

  const clamp = (v: number) => Math.max(-MAX_THROW_SPEED, Math.min(MAX_THROW_SPEED, v));
  return {
    vx: clamp((last.x - first.x) / dtSec),
    vy: clamp((last.y - first.y) / dtSec),
  };
}

export function pickNextRoamTarget(
  currentX: number,
  bounds: WorkAreaBounds
): number {
  const minX = bounds.workLeft + 24;
  const maxX = Math.max(minX, bounds.workRight - MASCOT_WINDOW_WIDTH - 24);
  const span = maxX - minX;
  if (span <= 80) return minX;

  // Purposeful medium stroll (140..420px) to a fresh spot
  for (let i = 0; i < 6; i += 1) {
    const candidate = minX + Math.random() * span;
    const dist = Math.abs(candidate - currentX);
    if (dist >= Math.min(140, span * 0.3) && dist <= Math.max(460, span * 0.65)) {
      return candidate;
    }
  }
  return currentX > minX + span / 2 ? minX + 48 : maxX - 48;
}

export function pickNextActivity(
  lastActivity: AutonomousActivity | null,
  roamEnabled: boolean
): AutonomousActivity {
  const weighted: AutonomousActivity[] = roamEnabled
    ? ['coffee', 'reading', 'music', 'juggling', 'climbing', 'climbing', 'painting', 'stroll', 'stroll']
    : ['coffee', 'reading', 'music', 'juggling', 'painting'];

  const candidates = weighted.filter((a) => a !== lastActivity);
  const pool = candidates.length > 0 ? candidates : weighted;
  return pool[Math.floor(Math.random() * pool.length)];
}

export function isPointInMascotHitbox(
  relX: number,
  relY: number,
  scale: number,
  mood: string
): boolean {
  const s = clampMascotScale(scale);
  // Use the drawing's foot anchor so the transparent corners pass clicks through.
  const x = (relX - MASCOT_WINDOW_WIDTH / 2) / s;
  const y = (relY - (MASCOT_WINDOW_HEIGHT - MASCOT_FOOT_OFFSET)) / s;
  if (mood === 'climbing' && Math.abs(relX - 110) <= 14 && relY >= 0 && y < -90) return true;
  if (mood === 'painting' && x >= 34 && x <= 92 && y >= -67 && y <= 0) return true;
  const dx = x + (mood === 'painting' ? 22 : 0);
  if (y > 2 || y < -152) return false;
  if (y < -105) return Math.abs(dx) <= 59;
  if (y > -18) return Math.abs(dx) <= 41;
  return Math.abs(dx) <= (mood === 'celebrating' || mood === 'juggling' || mood === 'excited' || mood === 'falling' || mood === 'focus_cheer' ? 74 : 63);
}
