import { normalLocal, positionLocal as p, vec2, vec3 } from 'three/tsl';
import type { DeckFrame } from './deck-frame';

export function touchPoints(
  { metal, grip, enamel }: ReturnType<DeckFrame['bake']>,
  area: 'deck' | 'door' = 'deck',
) {
  const x = p.x.abs();
  if (metal) {
    const toe = (cx: number, cy: number, pitch: number, width: number, height: number) => {
      const dx = p.x.sub(cx);
      const lift = dx.mul(dx.mul(0.97).add(pitch));
      const uv = vec2(dx.div(width), p.y.sub(cy).add(lift).div(height));
      return uv.dot(uv).smoothstep(0.024, 1).oneMinus();
    };
    const plates = p.z.add(1.493).abs().smoothstep(0.002, 0.017).oneMinus();
    const rubber = toe(-0.319, 0.183, -0.159, 0.125, 0.028)
      .add(toe(-0.291, 0.216, -0.194, 0.093, 0.008))
      .add(toe(0.439, 0.19, 0.216, 0.117, 0.017))
      .mul(plates);
    const shine = toe(-0.336, 0.178, -0.05, 0.266, 0.107)
      .add(toe(0.359, 0.201, 0.087, 0.251, 0.097))
      .mul(plates);
    const fibre = metal.roughnessNode.sub(0.337);
    const transfer = rubber.mul(fibre.mul(9.3).add(0.59).clamp());
    metal.material.colorNode = metal.colorNode.mul(shine.mul(0.163).add(1).sub(transfer.mul(0.69)));
    metal.material.roughnessNode = metal.roughnessNode
      .sub(shine.mul(0.089))
      .add(transfer.mul(0.24))
      .clamp(0.152, 0.9);
  }
  if (grip) {
    const pull = vec3(x.sub(0.141), p.y.sub(1.228), p.z.add(1.602)).div(vec3(0.072, 0.197, 0.081));
    const rail = vec3(x.sub(2.502), p.y.sub(1.079), p.z.add(11.317)).div(vec3(0.201, 0.112, 0.239));
    const rubber = vec3(x.sub(0.186), p.y, p.z.add(11.404)).div(vec3(0.34, 0.023, 0.392));
    const distance =
      area === 'door' ? pull.dot(pull) : pull.dot(pull).min(rail.dot(rail)).min(rubber.dot(rubber));
    const contact = distance.smoothstep(0.16, 1.1).oneMinus();
    const buff = contact
      .mul(normalLocal.y.mul(0.45).add(0.78))
      .mul(grip.roughnessNode.mul(1.7))
      .clamp();
    grip.material.roughnessNode = grip.roughnessNode.sub(buff.mul(0.214)).max(0.204);
    grip.material.colorNode = grip.colorNode.mul(buff.mul(0.773).add(1));
    grip.material.emissiveNode = grip.emissiveNode.mul(buff.mul(1.89).add(1));
  }
  if (enamel) {
    const lever = vec3(x.sub(1.046), p.y.sub(1.425), p.z.add(1.652)).div(vec3(0.042, 0.083, 0.064));
    const thumb = lever.dot(lever).smoothstep(0.08, 1).oneMinus();
    enamel.material.roughnessNode = enamel.roughnessNode.sub(thumb.mul(0.168)).max(0.149);
    enamel.material.colorNode = enamel.colorNode.mul(thumb.mul(0.276).add(1));
  }
}
