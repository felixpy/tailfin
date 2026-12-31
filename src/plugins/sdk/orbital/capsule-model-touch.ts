import type { Node } from 'three/webgpu';
import { Fn, If, attribute, float, normalLocal, positionLocal, uv, vec2, vec3 } from 'three/tsl';
import type { Coating, V } from './room-parts';
import { doorSkin, pull, leather } from './elevator-model-trim';

export const webbing: Coating = [0x3e4144, 0.757, 0.055];
type F = Node<'float'>;
type RGB = Node<'vec3'>;
export type Interior = 'car' | { center: V; pitch: number };

function soft(delta: F, radius: number) {
  return delta.abs().smoothstep(0, radius).oneMinus();
}

function strike(along: F, across: F, radius: number, footprint: F) {
  const w = footprint.add(radius);
  return across.abs().smoothstep(0, w).oneMinus().mul(soft(along, 1)).mul(float(radius).div(w));
}

function carTouch(footprint: F) {
  const p = positionLocal,
    x = p.x.abs(),
    side = p.x.sign();
  const grade = attribute('finish', 'vec2');
  const mark = vec3(0).toVar();
  If(
    p.z
      .sub(doorSkin.front - 0.0125)
      .abs()
      .lessThan(0.003)
      .and(p.y.sub(0.158).abs().lessThan(0.066)),
    () => {
      const u = x.sub(0.249).add(side.mul(0.053)).div(0.096);
      const v = p.y.sub(0.145).add(side.mul(0.012)).add(u.mul(0.011)).sub(u.pow2().mul(0.006));
      const nick = strike(u, v, 0.0013, footprint).add(
        strike(u.add(0.17).mul(2), v.sub(0.0035), 0.00048, footprint),
      );
      const t = x.sub(0.511).sub(side.mul(0.081)).div(0.067);
      const b = p.y.sub(0.133).sub(t.mul(side).mul(0.009)).add(side.mul(0.016));
      const drag = strike(t, b, 0.00096, footprint);
      const shoe = soft(u, 1.5)
        .mul(soft(v, 0.021))
        .add(soft(t, 1.8).mul(soft(b, 0.011)));
      mark.assign(vec3(shoe.mul(0.72), nick.add(drag), 0));
    },
  );
  If(
    p.y
      .abs()
      .lessThan(0.008)
      .and(normalLocal.y.greaterThan(0.78))
      .and(p.z.greaterThan(1.06))
      .and(x.lessThan(0.84)),
    () => {
      const z = p.z.sub(1.834);
      const across = x.sub(0.222).add(z.mul(0.17)).add(side.mul(0.049));
      const soles = soft(across, 0.248).mul(soft(z, 0.705));
      const t = z.add(0.037).sub(side.mul(0.161)).div(0.214);
      const roller = x.sub(0.484).sub(side.mul(0.043)).sub(t.mul(0.021)).sub(t.pow2().mul(0.012));
      const skid = strike(t, roller, 0.0018, footprint).add(
        strike(t.add(0.1).mul(1.4), roller.add(0.0056), 0.00062, footprint),
      );
      const step = z.add(0.039).sub(side.mul(0.127)).div(0.052);
      const heel = across.add(0.053).sub(step.mul(0.021)).add(step.pow2().mul(0.011));
      mark.assign(
        vec3(
          soles.mul(0.84).add(soft(roller, 0.028).mul(soft(t, 1.8)).mul(0.42)),
          skid.mul(0.59).add(strike(step, heel, 0.0023, footprint)),
          0,
        ),
      );
    },
  );
  If(
    grade.x
      .sub(leather[1])
      .abs()
      .lessThan(0.002)
      .and(x.greaterThan(1.91))
      .and(p.y.sub(1.02).abs().lessThan(0.213)),
    () => {
      const y = p.y
        .sub(1.032)
        .sub(side.mul(0.016))
        .add(p.z.sign().mul(0.036))
        .add(x.sub(2.015).mul(0.39));
      const palm = soft(y, 0.127).mul(soft(x.sub(1.998), 0.081));
      const fold = soft(y.sub(0.031), 0.005)
        .add(soft(y.add(0.029), 0.003))
        .add(soft(y.add(0.047), 0.0017));
      mark.assign(vec3(palm.mul(fold.mul(0.27).oneMinus()), fold.mul(palm).mul(0.081), palm));
    },
  );
  If(x.sub(pull.x).abs().lessThan(0.017).and(p.z.sub(pull.depth).abs().lessThan(0.018)), () => {
    const palm = soft(p.y.sub(pull.y).add(side.mul(0.018)), 0.091);
    mark.assign(vec3(palm.mul(0.84), 0, 0));
  });
  If(x.sub(2.105).abs().lessThan(0.004).and(p.y.sub(0.034).abs().lessThan(0.028)), () => {
    const t = p.z.sub(0.149).add(side.mul(0.057)).div(0.127);
    const v = p.y.sub(0.031).add(t.mul(0.003)).sub(t.pow2().mul(0.006));
    const dent = strike(t, v, 0.00196, footprint).add(
      strike(t.add(0.271).mul(2.4), v.sub(0.004), 0.00093, footprint),
    );
    const dent2 = strike(t.sub(1.6).mul(2.8), v.sub(0.007), 0.00072, footprint);
    mark.assign(
      vec3(soft(t, 1.35).mul(soft(v, 0.013)).mul(0.57), dent.mul(0.78).add(dent2.mul(0.43)), 0),
    );
  });
  If(x.sub(1.624).abs().lessThan(0.024).and(p.z.sub(1.615).abs().lessThan(0.024)), () => {
    const y = p.y.sub(1.115).add(side.mul(0.048));
    mark.assign(vec3(soft(y, 0.169), 0, 0));
  });
  If(p.x.sub(1.122).abs().lessThan(0.037).and(p.z.sub(1.632).abs().lessThan(0.002)), () => {
    const dx = p.x.sub(1.126);
    const dy = p.y.sub(1.16).add(dx.mul(0.27));
    const contact = soft(vec2(dx, dy.mul(0.83)).length(), 0.024);
    const edge = strike(dy.div(0.012), dx.sub(0.011).add(dy.pow2().mul(20)), 0.00038, footprint);
    mark.assign(vec3(contact.mul(0.64), edge.mul(0.67), 0));
  });
  return mark;
}

function seatTouch(interior: Exclude<Interior, 'car'>, footprint: F) {
  const p = positionLocal,
    x = p.x.abs();
  const mark = vec3(0).toVar();
  const stock = attribute('finish', 'vec2');
  If(x.lessThan(0.532).and(p.z.lessThan(-1.3)).and(p.y.greaterThan(-0.361)), () => {
    const q = p.sub(vec3(...interior.center));
    const c = Math.cos(interior.pitch),
      s = Math.sin(interior.pitch);
    const y = q.y.mul(c).add(q.z.mul(s));
    const z = q.z.mul(c).sub(q.y.mul(s));
    const j = x.div(0.055);
    const press = j.floor().mul(1.913).add(p.x.sign().mul(0.75)).sin();
    const dx = j.fract().sub(0.5).mul(0.055).sub(press.mul(0.0037));
    const dy = y.add(0.129).add(press.mul(0.0018));
    const pad = soft(vec2(dx, dy.mul(1.33)).length(), 0.015)
      .mul(z.smoothstep(0.013, 0.019))
      .mul(x.smoothstep(0.32, 0.34).oneMinus());
    const knobX = x.sub(0.444).abs().sub(0.038);
    const r = vec2(knobX, y.add(0.009)).length();
    const twist = y.add(0.009).add(knobX.mul(p.x.sign()).mul(0.37));
    const pinch = soft(r.sub(0.019), 0.009).mul(soft(twist, 0.02)).mul(z.smoothstep(0.006, 0.014));
    const nick = strike(twist.div(0.014), r.sub(0.026), 0.00043, footprint).mul(
      soft(z.sub(0.008), 0.003),
    );
    const toggle = soft(y.add(0.075), 0.013)
      .mul(soft(z.sub(0.05), 0.011))
      .mul(x.smoothstep(0.386, 0.399));
    const polish = pad.mul(press.mul(0.29).add(0.7)).add(pinch.mul(0.76)).add(toggle.mul(0.66));
    mark.assign(vec3(polish, nick.mul(0.57).add(pad.mul(0.063)), 0));
  });

  If(p.y.add(0.315).abs().lessThan(0.14).and(p.z.greaterThan(-1.27)), () => {
    const u = x.sub(0.639),
      v = p.z.sub(0.914);
    const ca = Math.cos(0.304),
      sa = Math.sin(0.304);
    const pilot = p.z.lessThan(0);
    const off = pilot.select(x.sub(0.34), u.mul(ca).add(v.mul(sa)).abs().sub(0.309));
    const reach = pilot.select(p.z.add(0.951).negate(), u.mul(sa).sub(v.mul(ca)).sub(0.439));
    const forearm = soft(off.add(reach.mul(0.048)), 0.049).mul(
      soft(reach.add(0.049), 0.153).add(soft(reach.sub(0.118), 0.094).mul(0.77)),
    );
    const thumb = soft(off, 0.022).mul(soft(reach.sub(0.231), 0.036));
    const contact = forearm.mul(0.92).add(thumb).mul(normalLocal.y.smoothstep(0.43, 0.96));
    mark.assign(vec3(contact, contact.mul(0.073), 0));
  });
  If(p.y.add(0.964).abs().lessThan(0.006).and(p.z.lessThan(-1.39)), () => {
    const a = x.sub(0.183).add(p.z.add(1.57).mul(0.096));
    const sole = soft(a, 0.071).mul(soft(p.z.add(1.658), 0.073).add(soft(p.z.add(1.49), 0.047)));
    mark.assign(vec3(sole, 0, 0));
  });
  If(stock.x.sub(webbing[1]).abs().lessThan(0.0003).and(stock.y.lessThan(0.07)), () => {
    const weave = uv();
    const ribs = weave.y.mul(4560).sin().mul(0.36).add(0.38);
    const edge = soft(weave.x.abs().sub(0.0189), 0.0012);
    const thread = footprint.smoothstep(0.00025, 0.00121).oneMinus();
    const pressure = soft(p.y.add(0.224).abs().sub(0.051), 0.048);
    mark.assign(
      vec3(pressure.mul(0.84), edge.mul(0.72).add(ribs).mul(thread).add(pressure.mul(0.18)), 0),
    );
  });
  If(p.y.sub(0.144).abs().lessThan(0.179).and(x.sub(0.744).abs().lessThan(0.083)), () => {
    const r = p.xz.length().add(p.y.mul(0.4)).sub(1.403);
    const wrap = soft(r.add(0.014), 0.042).mul(
      soft(p.y.sub(0.138).add(p.x.sign().mul(0.027)), 0.124),
    );
    mark.assign(vec3(wrap.mul(0.78), 0, 0));
  });
  return mark;
}

export function contactFinish(
  interior: Interior,
  paint: RGB,
  rough: F,
  metal: F,
  face: F,
  grain: F,
) {
  const contact = Fn(() => {
    const footprint = positionLocal.fwidth().length().mul(0.46).max(0.00018).toVar();
    return interior === 'car' ? carTouch(footprint) : seatTouch(interior, footprint);
  })().toVar();
  const broken = grain.sub(0.62).mul(3.62).clamp();
  const polish = contact.r.mul(broken.mul(0.47).add(0.63));
  const scuff = contact.g.mul(broken.mul(0.84).add(0.39));
  const sheen = face.oneMinus().pow2().mul(0.043).add(0.008).mul(metal.mul(0.72).oneMinus());
  const pressure = polish.mul(metal.mul(-0.078).add(0.168));
  return {
    paint: paint
      .mul(pressure.oneMinus())
      .add(polish.mul(sheen))
      .add(scuff.mul(metal.mul(0.145).add(0.041)))
      .add(vec3(0.041, 0.011, 0.002).mul(contact.b).mul(broken.mul(0.58).add(0.73)))
      .toVar(),
    rough: rough.sub(polish.mul(0.196)).add(scuff.mul(0.121)).clamp(0.14, 0.94).toVar(),
  };
}
