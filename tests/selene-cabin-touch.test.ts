import { expect, it } from 'vitest';
import { Vector3, type BufferGeometry } from 'three/webgpu';
import { restraint } from '@/plugins/sdk/orbital/capsule-model-restraint';
import { Parts, type Paint } from '@/plugins/sdk/orbital/room-parts';

it.each([-1, 1])(
  'threads a 44 mm shoulder strap through the clasp clear of the armrest on side %i',
  (side) => {
    const pieces: BufferGeometry[] = [];
    const bench = new (class extends Parts {
      override add(_paint: Paint, g: BufferGeometry) {
        pieces.push(g);
      }
    })();
    restraint(bench, side);
    const [tape, back, body, bezel, release, foot, seat, leftLug, rightLug, axle] = pieces;
    const boundsOf = (g: BufferGeometry) => {
      g.computeBoundingBox();
      return g.boundingBox!;
    };
    const pin = boundsOf(axle!);
    const axis = pin.getCenter(new Vector3());
    const radius = pin.getSize(new Vector3()).z / 2;
    const pos = tape!.getAttribute('position');
    const uv = tape!.getAttribute('uv');
    const norm = tape!.getAttribute('normal');
    const at = (i: number) => new Vector3().fromBufferAttribute(pos, i);
    const rows = pos.count / 8;
    expect(rows).toBeGreaterThan(8);
    const neutral = (i: number) => at(i).lerp(at(i + 4), 0.5);
    let previous = neutral(0);
    let length = 0;
    const centre: Vector3[] = [];
    for (let i = 0; i < rows; i++) {
      const row = i * 8;
      const left = at(row),
        right = at(row + 1);
      const mid = left.clone().lerp(right, 0.5);
      centre.push(mid);
      length += previous.distanceTo(neutral(row));
      previous = neutral(row);
      expect(left.distanceTo(right)).toBeCloseTo(0.04, 5);
      expect(at(row + 2).distanceTo(at(row + 7))).toBeCloseTo(0.044, 5);
      expect(left.distanceTo(at(row + 5))).toBeCloseTo(0.004, 5);
      expect(uv.getY(row)).toBeCloseTo(length, 5);
    }
    const approach = centre.findIndex((point) => point.y < axis.y);
    expect(approach).toBeGreaterThan(1);
    for (let i = 0; i < approach; i++) {
      expect(norm.getZ(i * 8)).toBeGreaterThan(0.23);
      expect(norm.getZ(i * 8 + 4)).toBeLessThan(-0.23);
    }
    const turn = centre.filter((v) => v.y < axis.y);
    expect(turn.length).toBeGreaterThan(9);
    for (const point of turn) {
      expect(Math.hypot(point.y - axis.y, point.z - axis.z)).toBeCloseTo(radius + 0.004, 4);
    }
    const end = centre.at(-1)!;
    expect(boundsOf(back!).containsPoint(end)).toBe(true);
    expect(norm.getZ((rows - 1) * 8)).toBeLessThan(-0.5);
    const distance = Math.min(...centre.slice(0, rows / 2).map((v) => v.distanceTo(end)));
    expect(distance).toBeGreaterThan(0.007);
    expect(distance).toBeLessThan(0.011);
    const bounds = [back, body, bezel, release].map((g) => boundsOf(g!));
    for (const box of bounds) {
      expect(Math.max(Math.abs(box.min.x), Math.abs(box.max.x))).toBeLessThan(0.252);
    }
    for (let i = 1; i < bounds.length; i++) {
      expect(bounds[i - 1]!.intersectsBox(bounds[i]!)).toBe(true);
    }
    const slot = centre.filter((point) => bounds[1]!.containsPoint(point));
    expect(slot.length).toBeGreaterThanOrEqual(2);
    const recess = boundsOf(foot!),
      sole = boundsOf(seat!);
    expect(recess.min.y).toBeLessThan(-0.489);
    expect(recess.max.y).toBeGreaterThan(-0.484);
    expect(Math.max(Math.abs(recess.min.x), Math.abs(recess.max.x))).toBeLessThan(0.252);
    expect(recess.intersectsBox(sole)).toBe(true);
    for (const cheek of [leftLug, rightLug]) {
      const box = boundsOf(cheek!);
      expect(box.intersectsBox(pin)).toBe(true);
      expect(box.intersectsBox(sole)).toBe(true);
    }
    expect(axis.x - boundsOf(leftLug!).max.x).toBeGreaterThan(0.023);
    expect(boundsOf(rightLug!).min.x - axis.x).toBeGreaterThan(0.023);
    expect(Math.min(...centre.map((v) => v.y)) - sole.max.y).toBeGreaterThan(0.006);
    for (const g of pieces) g.dispose();
  },
);
