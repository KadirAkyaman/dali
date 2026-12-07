import { describe, it, expect } from 'vitest';
import {
  computeEyeOffset,
  computeThrowVelocity,
  getFloorY,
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

describe('Mascot Physics & Eye Tracking Engine', () => {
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

  it('göz bebeği ofseti maksimum yarıçapı aşmaz ve imleç yönüne bakar', () => {
    const right = computeEyeOffset(500, 500, 1000, 500, 4);
    expect(right.dx).toBeCloseTo(4, 2);
    expect(right.dy).toBeCloseTo(0, 2);

    const upLeft = computeEyeOffset(500, 500, 100, 100, 4);
    expect(upLeft.dx).toBeLessThan(0);
    expect(upLeft.dy).toBeLessThan(0);
    expect(Math.hypot(upLeft.dx, upLeft.dy)).toBeLessThanOrEqual(4.01);
  });
});
