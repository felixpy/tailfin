import type { Node } from 'three/webgpu';
import { float, Fn, If, vec2 } from 'three/tsl';
import { barShelf } from './irradiance-sources';
import { barLamps, cardLamp, cardTable, brewLamp } from './orbit-terrace-light';
import { landingHeight } from './orbit-terrace-plan';

type F = Node<'float'>;
type V = Node<'vec3'>;

function obscured(d: F, radius: number) {
  return float(0.72).div(d.max(0).div(radius).add(1).pow2());
}

function drainer(p: V) {
  const dz = p.z.sub(brewLamp[2]).abs().sub(brewLamp[3]);
  const dx = p.x.add(12.411);
  const contact = obscured(vec2(dx, dz).length().sub(0.029), 0.018);
  const behind = vec2(dx.add(0.032).div(0.068), dz.div(0.038));
  const cast = behind.dot(behind).smoothstep(0.13, 1.83).oneMinus().mul(0.471);
  const top = p.y.smoothstep(2.085, 2.091).oneMinus();
  const espresso = contact.max(cast).mul(top);
  const slot = p.z.sub(6.684).div(0.196);
  const offset = slot.sub(slot.round().clamp(0, 3)).mul(0.196);
  const edge = vec2(p.x.add(12.458), offset).length().sub(0.042);
  const drying = obscured(edge, 0.021).mul(p.y.smoothstep(2.049, 2.054).oneMinus());
  return espresso.max(drying);
}

function deck(p: V) {
  const delta = p.xz.sub(vec2(cardLamp[0], cardLamp[2])).abs();
  const chairs = vec2(delta.x.max(delta.y).sub(1.27), delta.x.min(delta.y)).length().sub(0.323);
  const table = delta.length().sub(0.495);
  const reader = p.xz.sub(vec2(-9.42, -5.84)).length().sub(0.323);
  const desk = p.xz.sub(vec2(-8.45, -6.02)).length().sub(0.257);
  const floorLamp = p.xz.sub(vec2(-9.934, -5.407)).length().sub(0.194);
  const base = chairs.min(table).min(reader).min(desk).min(floorLamp);
  const z = p.z.sub(0.2375).abs().sub(2.8675);
  const foot = vec2(p.x.add(7.923).abs().sub(0.276), z.abs().sub(0.3025)).max(0).length();
  return obscured(base.min(foot), 0.126);
}

function tray(p: V) {
  const q = p.xz.sub(vec2(barLamps[0], barLamps[3]));
  const edge = q.abs().sub(vec2(0.211, 0.345)).max(0).length();
  const saucer = vec2(q.x.sub(0.062), q.y.sub(0.106).abs().sub(0.091)).length();
  const jug = q.sub(vec2(-0.046, -0.128)).length().sub(0.076);
  const lip = obscured(saucer.sub(0.03), 0.014);
  const pair = obscured(saucer.sub(0.08).min(jug), 0.018);
  return p.y.lessThan(8.053).select(obscured(edge, 0.018), p.y.lessThan(8.08).select(pair, lip));
}

function shelf(p: V) {
  const along = p.z.sub(barShelf.first).div(barShelf.pitch);
  const offset = along.sub(along.round().clamp(0, 4)).mul(barShelf.pitch);
  const d = vec2(p.x.sub(barShelf.jarX), offset).length().sub(0.095);
  return obscured(d, 0.04);
}

export function terraceContact(p: V, n: V) {
  return Fn(() => {
    const blocked = float(0).toVar();
    If(n.y.greaterThan(0.09).and(p.x.lessThan(-7)), () => {
      If(p.y.sub(landingHeight).abs().lessThan(0.004), () => {
        blocked.assign(deck(p));
      })
        .ElseIf(p.x.lessThan(-12.176).and(p.y.greaterThan(2.012)).and(p.y.lessThan(2.092)), () => {
          blocked.assign(drainer(p));
        })
        .ElseIf(p.y.sub(cardTable).abs().lessThan(0.003), () => {
          const q = p.xz.sub(vec2(cardLamp[0], cardLamp[2])).abs();
          blocked.assign(obscured(q.x.max(q.y).sub(0.376), 0.024));
        })
        .ElseIf(
          p.y.sub(8.069).abs().lessThan(0.02).and(p.z.sub(barLamps[3]).abs().lessThan(0.551)),
          () => {
            blocked.assign(tray(p));
          },
        )
        .ElseIf(p.y.sub(8.818).abs().sub(0.242).abs().lessThan(0.002), () => {
          blocked.assign(shelf(p));
        });
    });
    return blocked.mul(n.y.clamp()).oneMinus();
  })();
}
