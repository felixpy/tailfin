import { type Node } from 'three/webgpu';
import { fwidth, mix, positionLocal, vec2, vec3, vec4 } from 'three/tsl';
import { arcades, arcadeSection, pierCount } from './sky-gate-districts';
import { spanX } from './sky-gate-span';
import { aftCourt, foreCourt, ground, lampLine } from './sky-gate-walks';

const p = positionLocal;
const { halfSpan: pier, crown, rise } = arcadeSection;

function lampVector() {
  const along = lampLine();
  const fore = lampLine(foreCourt);
  const aft = lampLine(aftCourt);
  const x = p.x.abs();
  const z = p.z.sub(along.first[1]);
  const main = vec2(
    x.sub(along.first[0]),
    z.sub(
      z
        .div(along.pitch)
        .round()
        .clamp(0, along.count - 1)
        .mul(along.pitch),
    ),
  );
  const far = p.z.greaterThan(0);
  const offset = x.sub(far.select(aft.first[0], fore.first[0]));
  const pitch = far.select(aft.pitch, fore.pitch);
  const bay = offset
    .div(pitch)
    .round()
    .clamp(0, fore.count - 1);
  const curve = bay.mul(4).add(2).div(fore.bays).pow2().mul(far.select(aft.curve, fore.curve));
  const centre = far.select(aftCourt.z, foreCourt.z).add(curve);
  const side = vec2(
    offset.sub(pitch.mul(bay)),
    p.z.sub(centre).sub(p.z.lessThan(centre).select(-fore.offset, fore.offset)),
  );
  return main.dot(main).lessThan(side.dot(side)).select(main, side);
}

function street() {
  let row: Node<'vec4'> = vec4(-5000, 0, 1, 1);
  for (const [x, z, r] of arcades) {
    const a = spanX(x);
    const station = p.z
      .sub(z)
      .abs()
      .lessThan(r + 16);
    const side = p.x.abs().sub(a).abs().lessThan(11);
    row = station.and(side).select(vec4(a, z - r, 2 * r, (2 * r) / pierCount(r)), row);
  }
  return {
    row,
    x: p.x.abs().sub(row.x),
    z: p.z.sub(row.y),
    grounded: p.y.sub(ground).abs().lessThan(0.19),
  };
}

function lobby() {
  const near = p.z.lessThan(0);
  const z = p.z.sub(near.select(-2060, 1500));
  const level = near.select(210, 322).sub(p.x.greaterThan(0).select(112, 0));
  const grade = p.y.sub(level).abs().lessThan(0.32);
  return { x: p.x.abs().sub(536.5), y: p.y.sub(level), z, grade };
}

export function sconceGlow(day: Node<'float'>) {
  const { x, y, z } = lobby();
  const lamp = vec3(x.add(0.83), y.sub(2.4).abs().sub(0.57).max(0), z.abs().sub(5.25));
  const bounce = lamp.length().smoothstep(0.12, 2.89).oneMinus().pow2();
  const reveal = vec3(x.sub(3.67), y, z)
    .abs()
    .sub(vec3(3.8, 0.52, 16.87))
    .max(0)
    .length();
  const sill = reveal.smoothstep(0, 1.6).oneMinus().mul(0.19);
  return vec3(1, 0.67, 0.36)
    .mul(bounce.add(sill))
    .mul(mix(1.21, 0.73, day));
}

export function promenadeContact(day: Node<'float'>) {
  const { x, z, row, grounded } = street();
  const along = z.div(row.w).round().clamp(0, row.z.div(row.w)).mul(row.w);
  const dx = x.abs().sub(pier).abs();
  const end = z.negate().max(z.sub(row.z));
  const toe = vec2(dx, z.sub(along)).abs().sub(0.28).max(0).length();
  const joint = toe
    .smoothstep(0.015, 0.3)
    .mul(0.64)
    .add(0.36)
    .mul(toe.smoothstep(0.04, 1.08).mul(0.19).add(0.81));
  const under = x.abs().sub(pier).max(end).smoothstep(-2.1, 2.2).oneMinus();
  const rail = dx.max(end).smoothstep(0, 4.3).oneMinus();
  const lampOffset = lampVector();
  const base = lampOffset.abs().sub(0.31).max(0).length();
  const edge = base.smoothstep(0, 0.071).mul(0.88).add(0.12);
  const shoe = base.smoothstep(0.01, 0.47).mul(0.56).add(0.44).mul(edge);
  const pool = lampOffset.length().smoothstep(0, 14).oneMinus().pow2().mul(0.59);
  const cover = grounded.select(joint.mul(under.mul(-0.19).add(1)).mul(shoe), 1);

  const hall = lobby();
  const u = hall.z.abs();
  const d = hall.x;
  const jamb = u.div(4.25).round().clamp(1, 4).mul(4.25);
  const foot = vec2(d.add(0.15), u.sub(jamb)).abs().sub(0.235).max(0).length();
  const sill = d.abs().max(u.sub(17.95)).max(u.oneMinus().add(3.25));
  const contact = foot.min(sill).smoothstep(0.01, 0.55).mul(0.64).add(0.36);
  const canopy = d.add(0.6).abs().sub(6).max(u.sub(19)).smoothstep(-2.6, 2.8).oneMinus();
  const reveal = hall.grade.select(contact.mul(canopy.mul(-0.29).add(1)), 1);
  const lamp = vec2(d.add(1), u.sub(5.25)).length().smoothstep(0, 4.9).oneMinus().pow2();
  const over = vec2(d.add(5.5), u.sub(10.6).abs().sub(5.4).max(0))
    .length()
    .smoothstep(0, 8.8)
    .oneMinus()
    .pow2();
  const door = vec2(d.sub(3), u.sub(2.7).max(0)).length().smoothstep(0, 12).oneMinus().pow2();
  const light = hall.grade.select(lamp.mul(0.78).add(over.mul(0.28)).add(door.mul(0.62)), 0);
  const spill = vec3(1, 0.64, 0.31)
    .mul(light.add(grounded.select(rail.mul(0.31).add(pool), 0)))
    .mul(mix(1, 0.48, day));
  return { shade: cover.mul(reveal), spill };
}

export function awningShadow(across: Node<'vec2'>) {
  const { x, z, row, grounded } = street();
  const dir = vec2(p.x.sign(), 1).mul(across);
  const px = x.add(dir.x.mul(5.3));
  const h = px.div(pier).pow2().min(1).mul(-rise).add(crown);
  const hit = vec2(x, z).add(dir.mul(h));
  const outside = hit.x
    .abs()
    .sub(pier)
    .max(hit.y.negate().max(hit.y.sub(row.z)));
  const width = fwidth(p.xz).length().max(0.045);
  const blur = (d: Node<'float'>, r: number) => d.sub(r).div(width).add(0.5).clamp().oneMinus();
  const pane = blur(outside, 0);
  const bay = hit.y.div(row.w);
  const rib = blur(bay.sub(bay.round()).abs().mul(row.w), 0.154);
  const run = z.add(dir.y.mul(4.94));
  const rail = blur(
    x.add(dir.x.mul(4.94)).abs().sub(pier).abs().max(run.negate()).max(run.sub(row.z)),
    0.17,
  );
  const glass = pane.mul(rib.mul(0.61).add(0.32)).max(rail.mul(0.93));
  const hall = lobby();
  const above = vec2(hall.x.add(0.5), hall.z).add(dir.mul(8.3)).abs().sub(vec2(6, 19.5));
  const lobbyShade = blur(above.x.max(above.y), 0).mul(0.92);
  const lamp = lampVector();
  const t = lamp.dot(dir).negate().div(dir.dot(dir).max(0.001)).clamp(0, 9.29);
  const shaft = lamp.add(dir.mul(t)).length();
  const shoe = lamp.add(dir.mul(t.min(0.175))).abs();
  const foot = blur(shoe.x.max(shoe.y), 0.302);
  const shade = blur(shaft.sub(t.smoothstep(7.6, 7.81).mul(0.09)), 0.11)
    .max(foot)
    .mul(0.9);
  return grounded.select(glass.max(shade), 0).max(hall.grade.select(lobbyShade, 0));
}
