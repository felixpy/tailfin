import * as T from 'three/webgpu';
import {
  attribute,
  float,
  int,
  mix,
  normalMap,
  positionLocal,
  texture,
  uv,
  vec2,
  vec3,
  vec4,
  vertexColor,
} from 'three/tsl';
import { marbleMap, woodMap } from '@/plugins/sdk/pool/veneer';
import { underwaterMetal } from '@/plugins/sdk/pool/underwater-metal';
import { grain } from '@/plugins/sdk/deck/grain';
import type { ShipContext } from './spec';

import { suiteGrain } from './suite-grain';
import { weave } from './suite-weave';

function plain(ctx: ShipContext, wood: boolean) {
  const map = ctx.bag.track(
    new T.DataTexture(new Uint8Array(wood ? [211, 134, 128, 128] : [220, 128, 128, 128]), 1, 1),
  );
  map.name = wood ? 'Suite · walnut veneer' : 'Suite · honed marble';
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.generateMipmaps = true;
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.anisotropy = 4;
  map.needsUpdate = true;
  return map;
}

export function surfaces(ctx: ShipContext) {
  const coat = attribute('coat', 'vec4');
  const layer = (i: number) => coat.z.sub(i).abs().smoothstep(0.01, 0.2).oneMinus();
  const slot = (id: number) => coat.w.add(id).abs().smoothstep(0.02, 0.28).oneMinus();
  const glaze = slot(9);
  const fine = slot(5).add(slot(6)).add(slot(8)).add(glaze);
  const print = weave(ctx, coat.w);
  const rug = slot(4);
  const raw = texture(suiteGrain(grain(ctx)), print.raw).depth(
    int(coat.z.add(0.5).add(rug.mul(2))),
  );
  const metal = coat.y;
  const fabric = layer(4);
  const timber = layer(3);
  const hide = layer(2);
  const steel = underwaterMetal(ctx, uv().mul(vec2(0.392, 0.223)));
  const brushed = vec4(steel.r.sub(0.863).mul(0.76).add(0.804), steel.g.add(0.057), steel.ba);
  const scan = texture(
    woodMap(ctx, () => plain(ctx, true)),
    uv().yx.mul(vec2(0.17 / 0.46, 1.46 / 2.12)),
  );
  const walnut = vec4(scan.r.sub(0.827).mul(0.603).add(0.804), scan.g.sub(0.024), scan.ab);
  const board = mix(raw, walnut, timber.mul(0.88));
  let sample = mix(board, brushed, layer(1).mul(0.86));
  let stone: T.Node<'float'> = float(0);
  if (ctx.id === 'corona') {
    stone = slot(1).add(slot(6));
    const marble = texture(
      marbleMap(ctx, () => plain(ctx, false)),
      positionLocal.xz.add(vec2(0.661, 0.728).mul(positionLocal.y)).mul(0.696),
    );
    const slab = vec4(marble.r.sub(0.863).mul(0.85).add(0.804), marble.g, marble.ba);
    sample = mix(sample, slab, stone.mul(0.937));
  }
  const reliefScale = fabric
    .mul(0.385)
    .add(glaze.mul(0.868))
    .add(slot(8).mul(0.962))
    .sub(rug.mul(0.159))
    .sub(timber.mul(0.134));
  const tangent = mix(sample.ba, vec2(0.5), reliefScale);
  const relief = normalMap(vec3(tangent, 1));
  const oil = positionLocal.y.abs().smoothstep(0.001, 0.08);
  const brushedGain = layer(1).mul(0.43).add(timber.mul(0.39)).add(hide.mul(0.32));
  const { r: burnish, g: scuff, b: ring } = print.marks;
  const rubbing = ctx.id === 'nadir' ? metal.mul(0.409).sub(0.246) : float(-0.246);
  const rough = coat.x
    .add(sample.g.sub(0.5).mul(brushedGain.add(0.508)))
    .add(timber.mul(oil.oneMinus()).mul(0.096))
    .add(hide.mul(0.019))
    .add(burnish.mul(rubbing))
    .add(scuff.mul(0.26))
    .sub(ring.mul(0.168))
    .clamp(0.113, 0.968);
  const strength = timber
    .mul(1.418)
    .add(1.411)
    .sub(fabric.mul(0.455))
    .add(rug.mul(0.16))
    .add(stone.mul(0.654));
  const density = sample.r.sub(0.804).mul(strength).add(0.987).clamp(0.347, 1.72);
  const sap = vec3(0.168, 0.297, 0.463).mul(timber).mul(density.sub(1)).add(1);
  const wax = scuff.mul(0.594).sub(burnish.mul(0.139)).add(1);
  const patina = vec3(0.152, 0.385, 0.547).mul(ring).oneMinus();
  const dye = vertexColor().rgb.mul(density).mul(print.color).mul(sap).mul(wax).mul(patina);
  return { metal, fabric, rough, dye, relief, fine, glaze, timber, hide, emissive: coat.w.max(0) };
}
