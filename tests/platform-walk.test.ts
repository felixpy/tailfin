import { Vector3 } from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import { boardApproach } from '@/plugins/sdk/pool/board-route';
import { boardZ, createDive } from '@/plugins/sdk/pool/dive';
import { platformHall } from '@/plugins/sdk/pool/platform-hall';
import { poolMotion } from '@/plugins/sdk/pool/swim-motion';
import { waterDatum } from '@/plugins/sdk/pool/pool-entry';
import { level } from '@/plugins/sdk/pool/tower-parts';

const height = 1.562;

function visitor(fps = 60) {
  const eye = new Vector3(0, level + height, 6.06);
  const hall = platformHall(eye);
  const motion = poolMotion(eye, waterDatum, false, hall);
  motion.reset();
  function go(seconds: number, pitchAxis = 0, rollAxis = 0, throttleAxis = 0, sprint = false) {
    const ticks = Math.ceil(seconds * fps),
      dt = seconds / ticks;
    for (let i = 0; i < ticks; i++) {
      hall.step(dt);
      motion.step(dt, { pitchAxis, rollAxis, throttleAxis, sprint }, 0);
    }
  }
  return { eye, hall, motion, go };
}

describe('Walkable ten metre hall', () => {
  it.each([12, 30, 60, 144])(
    'keeps the deck above the basin and launches at the standing position at %i fps',
    (fps) => {
      const { eye, hall, motion, go } = visitor(fps);
      expect(hall.action()).toBe('approach');
      go(0.42, 0, 1);
      go(0.28);
      expect(eye.x).toBeGreaterThan(0.6);
      go(2.1, 1);
      expect(hall.action()).toBe('jump');
      expect(eye.z).toBeCloseTo(boardZ, 1);
      expect(motion.place).toBe('deck');
      expect(motion.height).toBeCloseTo(level + height, 4);
      expect(motion.pace).toBe(0);
      const dive = createDive();
      expect(dive.start(eye.x, eye.z)).toBe(true);
      dive.step(0.1, { pitchAxis: 0, rollAxis: 0 });
      expect(dive.position.x).toBe(eye.x);
      expect(dive.position.z).toBeCloseTo(eye.z - 0.285, 5);
      dive.step(6, { pitchAxis: 0, rollAxis: 0 });
      expect(dive.contact.x).toBeCloseTo(eye.x, 4);
      expect(dive.position.x).toBe(eye.x);
      go(1, 0, 1, 0, true);
      expect(eye.x).toBeLessThanOrEqual(1.19);
      go(2, -1);
      expect(hall.ride()).toBe(false);
      expect(eye.z).toBeLessThan(7.36);
    },
  );

  it.each([15, 60, 120])(
    'boards and exits both ways on foot with door interlocks at %i fps',
    (fps) => {
      const { eye, hall, motion, go } = visitor(fps);
      expect(hall.clear(0, 7.75)).toBe(false);
      expect(hall.ride()).toBe(false);
      go(2.45, -1);
      expect(hall.action()).toBe('down');
      expect(hall.door).toBe(1);
      expect(hall.ride()).toBe(true);
      expect(hall.ride()).toBe(false);
      go(0.7, 1);
      expect(hall.door).toBe(0);
      expect(eye.z).toBeGreaterThanOrEqual(8.04);
      go(2.2, 1);
      expect(hall.floorY).toBeGreaterThan(4);
      expect(hall.floorY).toBeLessThan(6);
      expect(motion.height).toBeCloseTo(hall.floorY + height, 4);
      expect(hall.clear(0, 7.75)).toBe(false);
      go(3.25);
      expect(hall.action()).toBe('up');
      expect(hall.floorY).toBe(0);
      expect(hall.door).toBe(1);
      go(0.71, 1);
      go(0.3);
      expect(hall.action()).toBe('walk');
      expect(motion.place).toBe('deck');
      go(1.3, -1);
      expect(hall.ride()).toBe(true);
      go(6.2);
      expect(hall.storey).toBe('platform');
      go(3, 1);
      expect(hall.action()).toBe('jump');
      expect(motion.place).toBe('deck');
      expect(eye.z).toBeLessThan(4.17);
    },
  );

  it('allows a full depth swim, holds depth on release and climbs out onto the stepped terrace', () => {
    const { eye, hall, motion, go } = visitor();
    hall.reset('pool');
    eye.set(0, waterDatum + 0.184, 1.74);
    motion.reset();
    expect(motion.place).toBe('swim');
    go(5, 0, 0, -1);
    expect(motion.depth).toBeGreaterThan(4.97);
    expect(eye.y).toBeGreaterThan(hall.bottom + 0.2);
    const depth = motion.depth;
    go(0.52, 0, -1);
    expect(motion.depth).toBeCloseTo(depth, 5);
    go(5, 0, 0, 1);
    go(4, 0, -1);
    expect(motion.place).toBe('swim');
    go(2, 0, 0, 1);
    expect(motion.place).toBe('deck');
    expect(eye.x).toBeLessThan(-3.8);
    go(3.7, 0, -1);
    go(0.4);
    expect(eye.x).toBeLessThan(-7.1);
    expect(motion.height).toBeCloseTo(height + 1.08, 3);
    go(4.75, 0, 1);
    expect(motion.place).toBe('swim');
  });

  it('uses the actual furniture, support, door, stairs and handrail clearances', () => {
    const { hall } = visitor();
    hall.reset('pool');
    for (const [x, z] of [
      [-5.6, 2.605],
      [-9.42, -5.84],
      [6.1, -6.1],
      [3.53, 8.46],
      [4, 4],
      [0, 7.67],
      [6.6, 0],
    ] as const)
      expect(hall.clear(x, z)).toBe(false);
    for (const [x, z] of [
      [-4.1, -4],
      [-5.6, -2],
      [-5.6, 1.7],
      [-9.51, 1.7],
      [0, 6.75],
      [4.56, 4],
      [-3.98, 5.86],
    ] as const)
      expect(hall.clear(x, z)).toBe(true);
    hall.reset('balcony');
    expect(hall.clear(5.76, 7.313)).toBe(true);
    expect(hall.clear(5.12, 0)).toBe(false);
    expect(hall.clear(6.5, 0)).toBe(false);
  });
  it.each([
    [-2, 0.36],
    [1.7, 0.18],
    [4.5, 0.36],
  ] as const)('walks up and down the visible tiers at z=%f without a forced lane', (z, rise) => {
    const { eye, hall, motion, go } = visitor();
    hall.reset('pool');
    eye.set(-4.12, height, z);
    motion.reset();
    expect(hall.floor(-4.8, z)).toBeCloseTo(rise);
    expect(hall.floor(-5.71, z)).toBeCloseTo(0.36 + rise);
    go(3.45, 0, -1);
    go(0.35);
    expect(eye.x).toBeLessThan(-6.96);
    expect(motion.height).toBeCloseTo(height + 1.08, 3);
    go(3.45, 0, 1);
    go(0.35);
    expect(motion.height).toBeCloseTo(height, 3);
  });
  it.each([30, 120])(
    'turns before stepping along the lip and faces the water again when still at %i fps',
    (fps) => {
      const { eye, motion, go } = visitor(fps);
      eye.z = boardZ;
      motion.reset();
      go(0.1, 0, 1);
      expect(eye.x).toBeGreaterThan(0);
      expect(eye.x).toBeLessThan(0.07);
      expect(motion.bearing).toBeCloseTo(-0.8);
      go(0.4, 0, 1);
      expect(motion.bearing).toBeCloseTo(-Math.PI / 2);
      expect(boardApproach(eye.z, motion.pace, motion.bearing)).toBe(0);
      expect(motion.pace).toBeCloseTo(1.83, 1);
      go(0.06);
      expect(motion.bearing).toBeLessThan(-0.9);
      go(0.4);
      expect(boardApproach(eye.z, motion.pace, motion.bearing)).toBe(1);
      expect(eye.z).toBeCloseTo(boardZ);
    },
  );

  it('follows the return at the window and lets the player cross a tier sideways', () => {
    const { eye, hall, motion, go } = visitor();
    hall.reset('pool');
    eye.set(-6.76, height, -8.44);
    motion.reset();
    expect(hall.floor(eye.x, -7.65)).toBeCloseTo(0.36);
    expect(hall.floor(eye.x, -7.24)).toBeCloseTo(0.72);
    go(2.15, -1);
    go(0.4);
    expect(motion.height).toBeCloseTo(height + 1.08, 3);
    go(2.15, 1);
    go(0.4);
    expect(motion.height).toBeCloseTo(height, 3);
  });
});
