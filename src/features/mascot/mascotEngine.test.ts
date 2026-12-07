import { describe, it, expect } from 'vitest';
import {
  clampMascotScale,
  computeThrowVelocity,
  getFloorY,
  isPointInMascotHitbox,
  pickNextActivity,
  stepMascotPhysics,
  type MascotPhysicsState,
  type WorkAreaBounds,
} from './mascotEngine';

const BOUNDS: WorkAreaBounds = {
  workLeft: 0,
  workTop: 0,
  workRight: 1920,
  workBottom: 1040,
};

describe('Mascot Physics, Hitbox & Behavior Engine', () => {
  it('havadan bırakıldığında yerçekimiyle düşer ve görev çubuğundan seker', () => {
    const floorY = getFloorY(BOUNDS);
    let state: MascotPhysicsState = { x: 400, y: 200, vx: 120, vy: 0, grounded: false, facing: 1 };
    let bounced = false;

    for (let i = 0; i < 120; i += 1) {
      const res = stepMascotPhysics(state, BOUNDS, 1 / 60);
      state = res.state;
      if (res.bouncedFloor) bounced = true;
    }

    expect(bounced).toBe(true);
    expect(state.y).toBeLessThanOrEqual(floorY);
    expect(state.x).toBeGreaterThan(400);
  });

  it('ekran duvarına çarpınca geri seker', () => {
    const res = stepMascotPhysics(
      { x: 0, y: 300, vx: -600, vy: 0, grounded: false, facing: -1 },
      BOUNDS,
      0.04
    );
    expect(res.bouncedWall).toBe(true);
    expect(res.state.vx).toBeGreaterThan(0);
  });

  it('sürükleme örneklerinden fırlatma hızını güvenli sınırlar içinde hesaplar', () => {
    const vel = computeThrowVelocity([
      { x: 100, y: 200, t: 1000 },
      { x: 180, y: 120, t: 1050 },
    ]);
    expect(vel.vx).toBeGreaterThan(1000);
    expect(vel.vy).toBeLessThan(-1000);
  });

  it('tırmanma modunda üstteki ip alanını tıklanabilir hitbox içine alır', () => {
    expect(isPointInMascotHitbox(110, 40, 0.85, 'climbing')).toBe(true);
    expect(isPointInMascotHitbox(110, 40, 0.85, 'idle')).toBe(false);
    expect(isPointInMascotHitbox(110, 210, 0.65, 'idle')).toBe(true);
  });

  it('boyut ölçeğini güvenli sınırlar içinde tutar ve tekrar etmeyen aktiviteler seçer', () => {
    expect(clampMascotScale(0.2)).toBe(0.55);
    expect(clampMascotScale(2.5)).toBe(1.15);
    expect(clampMascotScale(0.85)).toBe(0.85);

    const next = pickNextActivity('coffee', true);
    expect(next).not.toBe('coffee');
  });
});
