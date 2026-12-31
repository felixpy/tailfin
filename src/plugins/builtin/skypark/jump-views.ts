import { MathUtils } from 'three/webgpu';
import type { LocalizedText } from '@/plugins/sdk';

function label(en: string, zh: string, tw: string): LocalizedText {
  return { en, 'zh-CN': zh, 'zh-TW': tw };
}

export const jumpViews = [
  { id: 1, label: label('Chase', '追随', '追隨') },
  { id: 2, label: label('First person', '第一人称', '第一人稱') },
  { id: 3, label: label('Side', '侧拍', '側拍') },
  { id: 4, label: label('Front', '前拍', '前拍') },
  { id: 5, label: label('Wide', '远景', '遠景') },
] as const;

const { clamp, lerp } = MathUtils;
export const pole = 1.48;
export const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));

function controls() {
  return { yaw: 0, pitch: 0, zoom: 0, min: -pole, max: pole };
}

export function jumpDirector() {
  const memories = jumpViews.map(controls);
  let active: (typeof jumpViews)[number] = jumpViews[0];
  let aim = memories[0]!;
  const pose = controls();
  let snap = true;
  let dragging = false;
  return {
    get id() {
      return active.id;
    },
    reset() {
      for (const item of memories) Object.assign(item, controls());
      active = jumpViews[0];
      aim = memories[0]!;
      snap = true;
    },
    leaveDeck() {
      for (const view of jumpViews) {
        const lens = memories[view.id - 1]!;
        if (view.id !== 2) lens.pitch = Math.max(0, lens.pitch);
      }
    },
    select(id: number) {
      const next = jumpViews.find((view) => view.id === id);
      if (!next) return false;
      if (active === next) Object.assign(aim, controls());
      active = next;
      aim = memories[id - 1]!;
      snap = true;
      return true;
    },
    update(dt: number) {
      const move = snap || (dt === 0 && dragging) ? 1 : -Math.expm1(-28 * dt);
      pose.yaw = wrap(pose.yaw + wrap(aim.yaw - pose.yaw) * move);
      pose.pitch = lerp(pose.pitch, aim.pitch, move);
      pose.zoom = lerp(pose.zoom, aim.zoom, move);
      snap = dragging = false;
      return pose;
    },
    elevation(tilt: number, floor: number) {
      aim.min = floor - tilt;
      aim.max = pole - tilt;
      return tilt + clamp(pose.pitch, aim.min, aim.max);
    },
    orbit(dx: number, dy: number) {
      const eyes = active.id === 2;
      const rate = eyes ? 0.64 * Math.exp(aim.zoom) : 1;
      aim.yaw = wrap(aim.yaw - dx * 0.0055 * rate);
      if (dy) {
        const start = clamp(aim.pitch, aim.min, aim.max);
        aim.pitch = clamp(start + dy * (eyes ? -0.0048 : 0.0048) * rate, aim.min, aim.max);
      }
      dragging = true;
    },
    zoom(delta: number) {
      const eyes = active.id === 2;
      aim.zoom = clamp(
        aim.zoom + delta * 0.0011,
        Math.log(eyes ? 0.285 : 0.18),
        Math.log(eyes ? 1.32 : 3),
      );
      dragging = true;
    },
  };
}
