export const MASCOT_WINDOW_SIZE = 200;
export const MASCOT_FOOT_OFFSET = 18; // aligns character feet cleanly onto taskbar top edge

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

const GRAVITY = 2100;
const WALL_RESTITUTION = 0.68;
const FLOOR_RESTITUTION = 0.44;
const CEILING_RESTITUTION = 0.5;
const MIN_BOUNCE_VY = 190;
const MAX_THROW_SPEED = 1750;

export function getFloorY(bounds: WorkAreaBounds): number {
  return bounds.workBottom - MASCOT_WINDOW_SIZE + MASCOT_FOOT_OFFSET;
}

export function stepMascotPhysics(
  prev: MascotPhysicsState,
  bounds: WorkAreaBounds,
  dtRaw: number
): PhysicsStepResult {
  const dt = Math.max(0.001, Math.min(0.05, dtRaw));
  const minX = bounds.workLeft - 12;
  const maxX = Math.max(minX, bounds.workRight - MASCOT_WINDOW_SIZE + 12);
  const minY = bounds.workTop - 10;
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

export function computeEyeOffset(
  anchorX: number,
  anchorY: number,
  cursorX: number,
  cursorY: number,
  maxRadius: number = 4.2
): { dx: number; dy: number } {
  const rx = cursorX - anchorX;
  const ry = cursorY - anchorY;
  const dist = Math.hypot(rx, ry);
  if (dist < 1) return { dx: 0, dy: 0 };
  const strength = Math.min(1, dist / 140);
  return {
    dx: (rx / dist) * maxRadius * strength,
    dy: (ry / dist) * maxRadius * strength,
  };
}

export function pickNextRoamTarget(
  currentX: number,
  bounds: WorkAreaBounds
): number {
  const minX = bounds.workLeft + 24;
  const maxX = Math.max(minX, bounds.workRight - MASCOT_WINDOW_SIZE - 24);
  const span = maxX - minX;
  if (span <= 80) return minX;

  // Prefer strolling 180..480px away so movement looks lively and intentional
  for (let i = 0; i < 6; i += 1) {
    const candidate = minX + Math.random() * span;
    if (Math.abs(candidate - currentX) >= Math.min(160, span * 0.35)) {
      return candidate;
    }
  }
  return currentX > minX + span / 2 ? minX + 40 : maxX - 40;
}
