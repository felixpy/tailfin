import * as T from 'three/webgpu';
import {
  attribute,
  float,
  mix,
  normalLocal,
  normalView,
  positionLocal,
  positionViewDirection,
  texture,
  uv,
  varying,
  vec2,
  vec3,
  vertexColor,
} from 'three/tsl';
import { envelopePaint, promenadeFill } from './promenade-envelope-finish';
import { sconce } from './promenade-fixtures';
import { pour } from './promenade-espresso';
import { liftBank } from './promenade-layout';
import { coffeeCup, ledge, serviette, teaspoon } from './promenade-tea';
import { guide } from './promenade-field-guide';
import { bolster } from './promenade-tailoring';
import type { ShipContext } from './spec';

function serviceContact(q: T.Node<'vec4'>) {
  const offset = (x: number, z: number, r: number) => vec2(q.x.sub(x), q.z.sub(z)).length().sub(r);
  const rectangle = (x: T.Node<'float'>, z: number, w: number, d: number) =>
    vec2(x.abs().sub(w), q.z.sub(z).abs().sub(d)).max(0).length();
  const counter = rectangle(q.x.abs().sub(0.59), 0.464, 0.222, 0.222)
    .sub(0.011)
    .min(rectangle(q.x.sub(1.074), 0.471, 0.206, 0.197).sub(0.004))
    .min(offset(0.06, 0.485, 0.097))
    .min(offset(-1.02, 0.469, 0.045))
    .min(vec2(q.x.abs().sub(1.329), q.z.sub(0.505)).length().sub(0.027));
  const tray = offset(0.993, 0.547, 0.044)
    .min(offset(0.991, 0.375, 0.053))
    .min(offset(1.167, 0.375, 0.053))
    .min(rectangle(q.x.sub(1.179), 0.551, 0.048, 0.075));
  const penumbra = (distance: T.Node<'float'>, height: number, width: number) =>
    distance
      .smoothstep(-0.004, width)
      .oneMinus()
      .mul(0.52)
      .add(distance.smoothstep(-0.003, 0.012).oneMinus().mul(0.31))
      .mul(q.y.sub(height).abs().smoothstep(0.001, 0.003).oneMinus());
  const foot = offset(0.996, 0.547, 0.029);
  return penumbra(counter, 0.946, 0.058)
    .add(penumbra(tray, 0.975, 0.06))
    .add(penumbra(foot, 0.982, 0.014).mul(0.84))
    .add(penumbra(offset(0.59, 0.555, 0.045), 1.226, 0.038));
}

function readingPlace(q: T.Node<'vec4'>, room: T.Node<'float'>, n: T.Node<'vec3'>) {
  const face = (y: number) =>
    q.y.sub(y).abs().smoothstep(0.00018, 0.00066).oneMinus().mul(n.y.clamp()).mul(room);
  const distance = vec2(q.x.abs().sub(ledge.x), q.z.sub(ledge.z)).length();
  const onTable = face(ledge.top).mul(distance.smoothstep(0.304, 0.306).oneMinus());
  function local(item: { x: number; z: number; yaw: number }) {
    const x = q.x.sub(item.x),
      z = q.z.sub(item.z);
    const c = Math.cos(item.yaw),
      s = Math.sin(item.yaw);
    return vec2(x.mul(c).sub(z.mul(s)), z.mul(c).add(x.mul(s)));
  }
  function edges(item: typeof guide | typeof serviette, depth: number) {
    return local(item)
      .abs()
      .sub(vec2(item.width * 0.5, depth * 0.5))
      .max(0)
      .length();
  }
  const gap = edges(guide, guide.length)
    .min(edges(serviette, serviette.depth))
    .min(vec2(q.x.sub(coffeeCup.x), q.z.sub(coffeeCup.z)).length().sub(coffeeCup.radius));
  const tea = gap
    .smoothstep(0, 0.019)
    .oneMinus()
    .mul(0.34)
    .add(gap.smoothstep(-0.001, 0.004).oneMinus().mul(0.41))
    .mul(onTable);
  const saucer = vec2(q.x.sub(coffeeCup.x - 0.005), q.z.sub(coffeeCup.z))
    .length()
    .sub(0.029);
  const underCup = saucer
    .smoothstep(-0.001, 0.011)
    .oneMinus()
    .mul(face(ledge.top + 0.007))
    .mul(0.61);
  const utensil = local(teaspoon);
  const bowl = vec2(utensil.x.add(0.061).mul(0.71), utensil.y).length().sub(0.011);
  const blade = utensil.sub(vec2(0.018, 0)).abs().sub(vec2(0.053, 0.0024)).max(0).length();
  const relief = blade
    .min(bowl)
    .smoothstep(-0.003, 0.009)
    .oneMinus()
    .mul(face(teaspoon.h))
    .mul(0.677);
  const heel = q.x.sub(bolster.x - 0.095);
  const fabric = vec2(heel.mul(0.74), q.z.sub(bolster.z + 0.148).add(heel.mul(0.156)));
  const nest = fabric
    .abs()
    .sub(vec2(0.143, 0.039))
    .max(0)
    .length()
    .smoothstep(0, 0.091)
    .oneMinus()
    .mul(q.y.sub(0.51).abs().smoothstep(0.013, 0.094).oneMinus())
    .mul(room)
    .mul(n.y.clamp());
  const wet = vec2(q.x.sub(ledge.x + 0.074), q.z.sub(ledge.z - 0.041));
  const drag = wet.y.mul(83).sin().mul(0.00062);
  const line = wet.length().sub(0.029).add(drag).abs();
  const pixel = line.fwidth().max(0.00049);
  const ring = line
    .smoothstep(0.00068, pixel.add(0.00226))
    .oneMinus()
    .mul(float(0.0022).div(pixel).clamp())
    .mul(wet.x.mul(316).sin().add(wet.y.mul(263).cos()).smoothstep(-0.951, 0.446))
    .mul(onTable);
  const rim = distance.smoothstep(0.282, 0.305).mul(-0.282).add(0.938);
  const transfer = mix(vertexColor().a, rim, onTable);
  return {
    ring,
    shade: tea.add(underCup).add(relief).add(nest.mul(0.39)).oneMinus().mul(transfer),
  };
}

function handling(q: T.Node<'vec4'>) {
  const cabin = q.w.sub(2.671).abs().step(0.02).oneMinus();
  const lift = q.w.sub(3.351).abs().step(0.003).oneMinus();
  const press = vec2(q.x, q.y.sub(liftBank.callHeight));
  const key = vec2(q.x.add(0.89), q.y.sub(1.265));
  const thumb = press.add(vec2(0.002, 0.007)).mul(vec2(1.29, 1)).length();
  const traces = thumb.smoothstep(0.007, 0.018).oneMinus();
  const touch = press
    .sub(vec2(0.005, -0.009))
    .mul(vec2(1.28, 1))
    .length()
    .smoothstep(0.009, 0.046)
    .oneMinus()
    .mul(traces.mul(0.37).add(0.74))
    .mul(lift)
    .mul(q.z.smoothstep(0.343, 0.345))
    .add(
      key
        .sub(vec2(-0.004, 0.003))
        .length()
        .smoothstep(0.004, 0.027)
        .oneMinus()
        .mul(cabin)
        .mul(q.z.smoothstep(0.227, 0.229)),
    );
  const grasp = q.x
    .add(0.35)
    .abs()
    .smoothstep(0.026, 0.061)
    .oneMinus()
    .mul(cabin)
    .mul(q.y.sub(1.015).abs().smoothstep(0.015, 0.018).oneMinus())
    .mul(q.z.smoothstep(0.165, 0.179));
  return touch.add(grasp);
}

function armrest(q: T.Node<'vec4'>, up: T.Node<'float'>) {
  const offset = q.x.abs().sub(1.817);
  const rise = q.y.sub(0.754).abs().smoothstep(0.004, 0.043).oneMinus();
  const palm = vec2(offset.add(q.z.sub(0.954).mul(0.12)).mul(3.37), q.z.sub(0.954))
    .length()
    .smoothstep(0.043, 0.217)
    .oneMinus();
  const stitch = offset.abs().sub(0.031).abs();
  const thread = stitch
    .smoothstep(0.00048, stitch.fwidth().add(0.0011))
    .oneMinus()
    .mul(q.z.mul(712).sin().smoothstep(-0.63, -0.15))
    .mul(q.z.fwidth().smoothstep(0.002, 0.006).oneMinus())
    .mul(q.z.smoothstep(0.371, 0.429))
    .mul(q.z.smoothstep(1.049, 1.059).oneMinus());
  const top = rise.mul(up.clamp()).mul(offset.abs().smoothstep(0.049, 0.068).oneMinus());
  return { wear: palm.mul(top).mul(q.x.step(0).mul(0.56).add(0.44)), stitch: thread.mul(top) };
}

function fixtures(ctx: ShipContext, ship: ShipContext) {
  const base = envelopePaint(ship);
  const m = ctx.bag.track(base.clone());
  m.name = 'Nadir · promenade joinery';
  const q = attribute('joinery', 'vec4');
  const x = q.x.abs(),
    y = q.y,
    z = q.z;
  const sofa = q.w.sub(3.282).abs().step(0.025).oneMinus();
  const pantry = q.w.sub(1.978).abs().step(0.025).oneMinus();
  const depth = q.w
    .smoothstep(3, 3.1)
    .mul(0.225)
    .add(0.258)
    .add(pantry.mul(0.218))
    .add(sofa.mul(0.059));
  const n = varying(normalLocal).normalize();
  const front = n.xz.dot(positionLocal.xz.normalize());
  const rise = q.w.sub(y);
  const terminal = q.w.sub(3.34).abs().step(0.004).oneMinus();
  const throwZ = mix(depth.sub(z), float(0.298).sub(x), terminal);
  const distance = rise.pow2().add(throwZ.pow2()).add(0.059);
  const facing = mix(front, front.abs().oneMinus(), terminal);
  const cosine = n.y.mul(rise).add(facing.mul(throwZ)).div(distance.sqrt()).max(0);
  const strip = rise.smoothstep(0.015, 0.195).mul(cosine.add(0.247)).div(distance.mul(3).add(0.32));
  const side = x
    .sub(sconce.x)
    .pow2()
    .add(y.sub(sconce.h).pow2().mul(0.54))
    .add(z.sub(sconce.z).pow2());
  const toLight = n.y.mul(y.negate().add(sconce.h)).add(front.mul(z.negate().add(sconce.z)));
  const falloff = toLight.div(side.add(0.032).sqrt()).clamp();
  const diffuse = sofa.mul(1.86).div(side.mul(8.5).add(0.52)).mul(falloff.mul(0.72).add(0.32));
  const bounce = vec3(1, 0.63, 0.323).mul(strip.add(diffuse));

  const coat = attribute('coat', 'vec4');
  const hide = coat.z.sub(2).abs().step(0.25).oneMinus();
  const upholstered = coat.z.sub(4).abs().step(0.25).oneMinus().add(hide);
  const face = normalView.dot(positionViewDirection).abs().clamp();
  const fibre = face.oneMinus().pow(2.2).mul(0.133).add(n.y.clamp().mul(0.025));
  const welts = x.div(0.875).fract().sub(0.5).abs().mul(2).smoothstep(0.86, 1);
  const folds = y.sub(0.52).abs().min(y.sub(0.716).abs()).smoothstep(0.009, 0.12).oneMinus();
  const roll = y.sub(0.512).abs().min(y.sub(0.722).abs()).min(y.sub(1.249).abs());
  const piping = roll.smoothstep(0.0015, 0.0055).oneMinus().mul(front.clamp());
  const ridges = y
    .sub(0.424)
    .abs()
    .min(y.sub(0.964).abs())
    .min(x.div(0.875).fract().sub(0.5).abs().sub(0.369).abs());
  const seam = ridges
    .smoothstep(0.002, 0.009)
    .oneMinus()
    .mul(sofa)
    .mul(front.clamp())
    .mul(y.smoothstep(0.411, 0.419))
    .mul(x.smoothstep(1.57, 1.65).oneMinus());
  const seat = float(1)
    .sub(welts.mul(0.49))
    .sub(folds.mul(0.29))
    .sub(piping.mul(0.134))
    .sub(seam.mul(0.201));
  const recessed = y
    .smoothstep(0.28, 0.47)
    .oneMinus()
    .mul(sofa)
    .mul(z.smoothstep(0.45, 0.996).oneMinus());
  const drinks = pantry.mul(y.smoothstep(0.95, 1.11)).mul(y.smoothstep(1.89, 1.98).oneMinus());
  const sink = drinks
    .mul(x.sub(0.59).abs().smoothstep(0.23, 0.45).oneMinus())
    .mul(z.smoothstep(0.3, 0.65).oneMinus());
  const nozzle = x
    .sub(0.59)
    .mul(2.7)
    .pow2()
    .add(y.sub(1.48).pow2().mul(2.45))
    .add(z.sub(0.452).pow2());
  const taskLight = drinks
    .mul(y.smoothstep(1.453, 1.49).oneMinus())
    .mul(z.smoothstep(0.404, 0.44))
    .mul(0.089)
    .div(nozzle.add(0.106));
  const taskTint = mix(vec3(0.52, 0.723, 1), vec3(1, 0.722, 0.408), q.x.step(0));
  const underside = sofa
    .mul(y.smoothstep(0.211, 0.556).oneMinus())
    .mul(z.smoothstep(0.46, 1.26))
    .mul(n.y.negate().add(0.18).clamp());
  const place = readingPlace(q, sofa, n);
  const cup = pour(ctx, q, pantry, sofa, n.y);
  const shade = mix(float(1), seat, hide)
    .mul(place.shade)
    .mul(recessed.mul(-0.59).add(1))
    .mul(underside.mul(-0.38).add(1))
    .mul(sink.mul(-0.61).add(1))
    .mul(serviceContact(q).mul(pantry).mul(n.y.clamp()).oneMinus());
  const pigment = base.colorNode as T.Node<'vec3'>;
  const sheen = mix(vec3(0.81, 0.886, 1), vec3(1, 0.7, 0.51), hide)
    .mul(upholstered)
    .mul(fibre);
  const polish = y
    .sub(0.512)
    .abs()
    .smoothstep(0.021, 0.098)
    .oneMinus()
    .mul(n.y.clamp())
    .add(y.sub(0.745).abs().smoothstep(0.017, 0.046).oneMinus().mul(n.y.clamp()));
  const hand = handling(q);
  const arm = armrest(q, n.y);
  const contact = hand.mul(0.145).add(arm.wear.mul(hide).mul(0.179));
  const finish = place.ring
    .mul(-0.246)
    .add(1)
    .add(arm.stitch.mul(hide).mul(0.91))
    .add(hand.mul(0.316))
    .sub(arm.wear.mul(hide).mul(0.198));
  m.roughnessNode = (base.roughnessNode as T.Node<'float'>)
    .sub(place.ring.mul(0.14))
    .sub(hide.mul(polish).mul(0.119))
    .sub(contact)
    .add(cup.froth.mul(0.247))
    .max(0.162);
  m.colorNode = pigment.mul(shade).mul(finish).mul(cup.tint);
  m.emissiveNode = (base.emissiveNode as T.Node<'vec3'>)
    .add(bounce.add(taskLight.mul(taskTint)).mul(pigment))
    .mul(finish)
    .mul(cup.tint)
    .add(sheen)
    .mul(shade);
  return m;
}

export function finishes(ctx: ShipContext, art: T.Texture, ship: ShipContext) {
  const solid = fixtures(ctx, ship);
  const indirect = promenadeFill(ctx);
  const glow = attribute('coat', 'vec4').w;
  const face = ctx.bag.track(
    new T.MeshStandardNodeMaterial({ name: 'Nadir · kiln prints', roughness: 0.53 }),
  );
  const print = texture(art).rgb;
  face.colorNode = print;
  const veil = uv().y.mul(5).fract().smoothstep(0.4, 0.95);
  const lamp = vec3(0.42, 0.286, 0.156)
    .mul(veil.mul(0.56).add(0.44))
    .mul(glow.step(0.005).oneMinus())
    .mul(uv().y.smoothstep(0.195, 0.2));
  face.emissiveNode = print.mul(
    indirect
      .add(lamp)
      .add(vec3(0.14, 0.093, 0.055))
      .add(glow),
  );
  const ao = ctx.bag.track(
    new T.MeshBasicNodeMaterial({
      name: 'Nadir · contact shade',
      color: 0x21170f,
      transparent: true,
      depthWrite: false,
      blending: T.CustomBlending,
      blendSrc: T.SrcAlphaFactor,
      blendDst: T.OneMinusSrcAlphaFactor,
      blendSrcAlpha: T.ZeroFactor,
      blendDstAlpha: T.OneFactor,
    }),
  );
  const edge = uv().mul(2).sub(1).abs();
  const dist = mix(
    edge.sub(0.44).max(0).length(),
    edge.length().sub(0.473),
    attribute('coat', 'vec4').y,
  );
  ao.opacityNode = dist.smoothstep(0, 0.55).oneMinus().pow(1.6).mul(glow);
  return { solid, face, ao };
}
