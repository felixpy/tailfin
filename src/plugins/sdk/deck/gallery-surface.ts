import type { DataArrayTexture, Node } from 'three/webgpu';
import { attribute, float, int, mix, positionLocal, texture, uv, vec2, vec3 } from 'three/tsl';
import { archStations, seats, station } from './plan';

type V = Node<'vec3'>;
type F = Node<'float'>;

const layer = (index: number) =>
  attribute('coat', 'vec4').z.sub(index).abs().smoothstep(0.1, 0.5).oneMinus();

export function fineFinish(dye: V, surfaces: DataArrayTexture) {
  const reed = uv().x.mul(28);
  const lit = attribute('coat', 'vec4').w.sub(1.38).abs().smoothstep(0.001, 0.01).oneMinus();
  const rib = reed
    .mul(Math.PI * 2)
    .cos()
    .mul(reed.fwidth().smoothstep(0.17, 0.58).oneMinus());
  const pore = uv().y.mul(164).add(dye.x.mul(28.45)).add(uv().x.mul(22).sin().mul(0.34));
  const hairline = pore
    .fract()
    .mul(2)
    .sub(1)
    .abs()
    .smoothstep(0.47, 0.96)
    .sub(0.28)
    .mul(pore.fwidth().smoothstep(0.13, 0.58).oneMinus());
  const tooth = layer(3).mul(hairline);
  const grain = rib.mul(lit).mul(0.517).sub(tooth.mul(0.137));
  const scale = mix(mix(vec2(1.23, 1.74), vec2(2.52, 1.53), layer(5)), vec2(6.83, 2.73), layer(3));
  const layerIndex = int(attribute('coat', 'vec4').z.add(0.5));
  const sample = texture(surfaces, uv().mul(scale).add(vec2(0.261, 0.812))).depth(layerIndex);
  const offset = sample.r.sub(0.804).clamp(-0.164, 0.118);
  const mineral = layer(5).mul(0.79).add(layer(3).mul(0.573)).add(layer(1).mul(0.39));
  const density = offset.mul(mineral.add(0.628));
  const gloss = sample.g.sub(0.501).mul(0.449).add(offset.mul(0.217));
  return { tone: grain.add(density).add(1), scuff: tooth.mul(0.086).add(gloss) };
}

export function burnish(p: V, n: V, rough: F) {
  const rail = p.y.sub(0.746).abs().smoothstep(0.027, 0.06).oneMinus().mul(layer(3));
  const car = p.x.sub(station.liftX).abs();
  const path = p.x
    .abs()
    .max(p.z.sub(9.01))
    .min(p.z.sub(8.973).abs().max(p.x.negate()).max(p.x.sub(station.liftX)))
    .min(car.max(p.z.negate().add(8.98)));
  const passage = path
    .smoothstep(0.18, 1.12)
    .oneMinus()
    .mul(p.y.smoothstep(0.005, 0.02).oneMinus());
  const traffic = passage.mul(n.y.clamp()).mul(layer(5));
  const leaf = positionLocal.z.abs().max(p.y.sub(1.21).abs()).smoothstep(0.076, 0.231).oneMinus();
  const handle = positionLocal.x.abs().sub(0.04).abs().smoothstep(0.02, 0.17).oneMinus();
  return rough
    .sub(rail.mul(n.y.clamp()).mul(0.038))
    .sub(traffic.mul(0.031))
    .sub(leaf.mul(handle).mul(0.036))
    .clamp(0.12, 0.96);
}

function upholstery(p: V, n: V, facing: F) {
  const panel = layer(4);
  const dz = p.z.sub(seats[1]!.z);
  const cushion = dz.sub(dz.div(1.005).round().clamp(-1, 1).mul(1.005));
  const near = p.x.abs().sub(8.85);
  const back = panel.mul(near.smoothstep(0.12, 0.23)).mul(near.smoothstep(0.43, 0.68).oneMinus());
  const u = cushion.abs().sub(0.248);
  const v = p.y.sub(0.849);
  const well = vec2(u, v).length();
  const indentation = well.div(0.068).pow2().negate().exp();
  const pinch = u
    .mul(0.72)
    .abs()
    .sub(v.abs())
    .div(0.014)
    .pow2()
    .negate()
    .exp()
    .mul(well.smoothstep(0.016, 0.142).oneMinus());
  const folds = v
    .div(0.051)
    .clamp(-1, 1)
    .mul(indentation)
    .mul(0.44)
    .sub(indentation.mul(0.39))
    .sub(pinch.mul(0.21));
  const crease = cushion.abs().smoothstep(0.39, 0.499).mul(0.256);
  const sag = near.add(0.187).pow2().add(cushion.pow2()).div(0.091).negate().exp().mul(n.y.clamp());
  const seat = panel.mul(p.y.smoothstep(1.23, 1.38).oneMinus());
  const tone = seat
    .mul(crease.add(sag.mul(0.147)))
    .negate()
    .add(back.mul(folds))
    .add(1);
  const nap = facing.oneMinus().pow2().mul(n.y.mul(0.49).add(0.73)).mul(panel);
  return { tone, nap, panel };
}

function bookShadow(
  p: V,
  x: number,
  z: number,
  angle: number,
  halfWidth: number,
  halfDepth: number,
  base: number,
) {
  const a = p.x.sub(x);
  const b = p.z.sub(z);
  const u = a
    .mul(Math.cos(angle))
    .sub(b.mul(Math.sin(angle)))
    .abs()
    .sub(halfWidth);
  const v = b
    .mul(Math.cos(angle))
    .add(a.mul(Math.sin(angle)))
    .abs()
    .sub(halfDepth);
  return u
    .max(v)
    .smoothstep(-0.002, 0.027)
    .oneMinus()
    .mul(p.y.sub(base).abs().smoothstep(0.0003, 0.003).oneMinus())
    .mul(0.73)
    .oneMinus();
}

function paperShadow(p: V) {
  const mat = p.y.sub(1.0065).abs().smoothstep(0.0004, 0.0018).oneMinus();
  const card = p.xz.sub(vec2(0.46, 12.363));
  const dx = card.x.mul(0.98625).add(card.y.mul(0.16524));
  const dz = card.y.mul(0.98625).sub(card.x.mul(0.16524));
  const sheet = dx.abs().sub(0.1535).max(dz.abs().sub(0.113)).smoothstep(-0.001, 0.009).oneMinus();
  const axis = p.z.sub(12.293).clamp(0, 0.148);
  const barrel = vec2(p.x.sub(0.184).add(axis.mul(0.114)), p.z.sub(12.297).sub(axis)).length();
  const pen = barrel.smoothstep(0.002, 0.018).oneMinus();
  return sheet
    .mul(0.416)
    .max(pen.mul(0.686))
    .mul(mat)
    .oneMinus()
    .mul(bookShadow(p, -1.673, 12.348, 0.051, 0.244, 0.168, 0.9975))
    .mul(bookShadow(p, -1.632, 12.361, -0.107, 0.206, 0.136, 1.0395));
}

export function joineryShadows(p: V, n: V, facing: F) {
  const { tone, nap, panel } = upholstery(p, n, facing);
  const x = p.x.abs();
  const across = p.z
    .sub(archStations[0]!)
    .abs()
    .min(p.z.sub(archStations[1]!).abs())
    .min(p.z.sub(archStations[2]!).abs());
  const post = x
    .sub(1.65)
    .abs()
    .max(across.sub(0.084))
    .smoothstep(0.054, 0.304)
    .oneMinus()
    .mul(layer(3))
    .mul(p.y.smoothstep(2.44, 2.83).oneMinus());
  const desk = p.z.sub(12.025).abs().max(x.sub(2.19)).smoothstep(0.026, 0.153).oneMinus();
  const overhang = p.y.sub(0.84).abs().smoothstep(0.021, 0.177).oneMinus().mul(desk);
  const under = p.y.sub(0.039).abs().smoothstep(0.02, 0.205).oneMinus().mul(desk);
  const backWall = p.z.sub(12.887).abs().smoothstep(0.015, 0.094).oneMinus();
  const panelSeat = x.sub(9.94).abs().smoothstep(0.018, 0.081).oneMinus();
  const frame = p.y.sub(2.22).abs().sub(0.88).max(p.z.sub(10.25).abs().sub(2.19));
  const surround = panelSeat.mul(frame.smoothstep(-0.03, 0.21).oneMinus());
  const trim = x
    .sub(1.777)
    .abs()
    .smoothstep(0.007, 0.082)
    .oneMinus()
    .mul(p.z.smoothstep(7.58, 7.74).oneMinus());
  const rail = p.y.sub(0.693).abs().smoothstep(0.003, 0.132).oneMinus().mul(trim);
  const line = p.y.sub(0.897).abs().smoothstep(0.006, 0.045).oneMinus().mul(trim);
  const lip = p.y.sub(0.979).abs().smoothstep(0.006, 0.088).oneMinus().mul(backWall);
  const occ = post
    .mul(0.51)
    .max(under.mul(0.313))
    .max(overhang.mul(0.53))
    .max(surround.mul(0.43))
    .max(rail.mul(0.42))
    .max(line.mul(0.4))
    .max(lip.mul(0.44))
    .oneMinus();
  const cabin = p.z.sub(16.599).abs().smoothstep(0.004, 0.053).oneMinus();
  const plaque = p.x.sub(station.liftX).abs().sub(1.351).max(p.y.sub(1.694).abs().sub(0.366));
  const sign = cabin.mul(plaque.smoothstep(0, 0.103).oneMinus()).mul(0.48).oneMinus();
  return { tone, nap, panel, occ: occ.mul(sign).mul(paperShadow(p)) };
}

export function shellImage(p: V, ray: V, r: F) {
  const hall = p.z.greaterThan(7.63);
  const car = p.z.greaterThan(13.06);
  const half = car.select(1.778, hall.select(9.94, 1.776));
  const x = p.x.sub(car.select(station.liftX, 0));
  const left = ray.x.greaterThan(0).select(half, half.negate());
  const front = car.select(13.06, hall.select(7.64, 3.85));
  const back = car.select(16.59, hall.select(12.86, 7.64));
  const depth = ray.z.greaterThan(0).select(back, front);
  const dx = x.sub(left).abs().div(ray.x.abs().max(0.003));
  const dz = depth.sub(p.z).abs().div(ray.z.abs().max(0.003));
  const distance = dx.min(dz).min(20);
  const y = p.y.add(ray.y.mul(distance));
  const ceiling = car.select(3.01, hall.select(4.28, 3.17));
  const soft = r.pow2().mul(distance).mul(0.46).add(0.068);
  const height = (at: F | number) => y.sub(at).div(soft).smoothstep(-1, 1);
  const onWall = height(0.265).mul(height(ceiling.sub(0.33)).oneMinus());
  const line = height(0.971).sub(height(1.074));
  const panel = mix(
    vec3(0.117, 0.061, 0.038),
    vec3(0.29, 0.266, 0.229),
    dz.sub(dx).div(soft).smoothstep(-1, 1).mul(hall.select(1, 0)),
  );
  const stone = mix(vec3(0.185, 0.164, 0.141), vec3(0.049, 0.059, 0.072), car.select(1, 0));
  const dome = height(ceiling.sub(0.473)).sub(height(ceiling.sub(0.345)));
  const image = panel
    .mul(onWall)
    .add(vec3(0.023, 0.031, 0.045))
    .add(stone.mul(height(0).oneMinus()))
    .sub(vec3(0.074, 0.035, 0.015).mul(line))
    .add(vec3(1, 0.747, 0.48).mul(dome).mul(0.856));
  return image;
}

export function ceilingImage(p: V, ray: V, r: F) {
  const up = ray.y.max(0.018);
  const path = p.y.negate().add(2.967).div(up).max(0.01);
  const hit = p.xz.add(ray.xz.mul(path)).sub(vec2(station.liftX, 15)).abs();
  const edge = hit.sub(vec2(1.082, 0.556));
  const blur = path.mul(r.pow2()).mul(0.47).add(0.025);
  const panel = edge.x
    .max(edge.y)
    .div(blur)
    .smoothstep(-1, 1)
    .oneMinus()
    .mul(blur.mul(1.3).add(1).reciprocal())
    .mul(p.z.smoothstep(12.84, 13.28))
    .mul(p.y.smoothstep(2.93, 2.97).oneMinus());
  const length = p.y.negate().add(4.213).div(up).max(0.01);
  const spot = p.xz.add(ray.xz.mul(length)).abs();
  const down = spot
    .sub(vec2(7.92, 10.89))
    .length()
    .min(spot.sub(vec2(4.64, 8.221)).length());
  const width = length.mul(r.pow2()).mul(0.5).add(0.119);
  const light = down
    .div(width)
    .pow2()
    .negate()
    .exp()
    .mul(float(0.089).div(width.pow2()))
    .mul(p.z.smoothstep(7.32, 7.68))
    .mul(p.z.smoothstep(12.64, 13.06).oneMinus());
  return vec3(1, 0.905, 0.734).mul(panel.mul(2.01).add(light)).mul(ray.y.smoothstep(0.1, 0.3));
}
