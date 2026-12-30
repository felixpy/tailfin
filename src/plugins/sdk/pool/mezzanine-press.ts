import * as T from 'three/webgpu';
import type { VehicleContext } from '../index';
import { journalPress, postcardPress } from './mezzanine-etching';

const titles = [
  'AIR NAVIGATION',
  'CELESTIAL NOTES',
  'HIGH LATITUDES',
  'THE COAST PILOT',
  'Trade Winds',
  'Above the Equator',
  'The Inland Sea',
  'Orchards of Provence',
  'CLOUD STUDIES',
  'NIGHT WATCH',
  'MARINE FORMS',
  'LIGHT & COLOUR',
  'Islands of the North',
  'A Book of Tides',
  'The Winter Route',
  'Flights to India',
  'FIELD NOTES',
  'BOTANICAL PLATES',
  'ATLANTIC PILOT',
  'OPEN WATER',
  'Lines of Flight',
  'From Port to Port',
  'Letters from Java',
  'The Baltic Coast',
];
const columns = 2,
  rows = 12;
const pitch = 512 / rows;

export function imprintUV(edition: number, u: number, v: number) {
  const col = edition % columns;
  const row = Math.floor(edition / columns);
  return [
    (col + 0.024 + 0.952 * (1 - v)) / columns,
    1 - (row + 0.095 + 0.81 * (1 - u)) / rows,
  ] as const;
}

export function spinePrint(ctx: VehicleContext) {
  if (ctx.id === 'selene' || typeof OffscreenCanvas === 'undefined') return;
  const sheet = new OffscreenCanvas(512, 512);
  const p = sheet.getContext('2d');
  if (!p) return;
  p.fillStyle = '#000';
  p.fillRect(0, 0, 512, 512);
  for (const [i, title] of titles.entries()) {
    p.save();
    p.translate(((i % columns) + 0.5) * 256, (Math.floor(i / columns) + 0.5) * pitch);
    p.fillStyle = '#f00';
    p.textAlign = 'center';
    p.textBaseline = 'middle';
    const set = Math.floor(i / 4);
    const caps = set % 2 === 0;
    p.font = caps
      ? set === 2
        ? 'bold 15px Arial, sans-serif'
        : '16px Georgia, serif'
      : set === 3
        ? 'italic 20px Georgia, serif'
        : '18px Georgia, serif';
    p.fillText(title, -5, 0, 168);
    if (set !== 1 && set !== 4) {
      p.fillRect(-105, -15, 2, 30);
      p.fillRect(104, -15, 2, 30);
    }
    if (set === 0 || set === 5) {
      p.fillRect(-101, -15, 1, 30);
      p.fillRect(100, -15, 1, 30);
    }
    p.translate(91, 0);
    if (set === 1 || set === 4) {
      p.font = 'bold 12px Georgia, serif';
      p.fillText(['I', 'II', 'III', 'IV'][i % 4]!, 0, 0);
    } else {
      p.rotate(Math.PI * 0.25);
      p.fillRect(-3, -3, 6, 6);
    }
    p.restore();
  }
  journalPress(p, false);
  journalPress(p, true);
  postcardPress(p);
  const texture = ctx.bag.track(new T.CanvasTexture(sheet));
  texture.name = 'Pool · spine lettering';
  texture.anisotropy = 8;
  return texture;
}
