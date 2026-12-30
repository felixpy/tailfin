import { TorusGeometry } from 'three/webgpu';
import { deckFrame } from './deck-frame';
import { assemble, bands, colors } from './swing-metal';
import type { Point, ShipContext } from './spec';
import { attachment, seatYaw, type SwingMotion } from './swing-motion';

const { carbon, shadow, blue, silver, zinc } = colors;
export const barY = 2.07,
  barRadius = 0.019,
  barHalf = 0.832,
  gripWidth = 0.329;
const head = attachment - 0.124;
export const slope = (barHalf - 0.049) / (head - barY);
export const ropeX = (height: number) => barHalf - slope * height;

export function swingSling(ctx: ShipContext) {
  const f = deckFrame(ctx);
  const { graphite: g, steel: s, painted: p } = f;
  const accent = bands[ctx.id];
  s.add(
    silver,
    new TorusGeometry(0.039, 0.016, 12, 36).rotateY(Math.PI / 2).translate(0, attachment, 0),
  );
  s.rod(zinc, [0, head, 0], [0, attachment - 0.04, 0], 0.025, 24);
  g.rod(carbon, [0, head, 0], [0, attachment - 0.064, 0], 0.035, 32);
  p.rod(accent, [0, head + 0.018, 0], [0, head + 0.032, 0], 0.036, 32);
  s.rod(silver, [-0.067, head, 0], [0.067, head, 0], 0.018, 24);
  s.rod(zinc, [-barHalf, barY, 0], [barHalf, barY, 0], 0.0158, 36);
  for (const sign of [-1, 1]) {
    const at = (u: number): Point => [sign * u, barY, 0];
    const cable = (v: number): Point => [sign * ropeX(v), barY + v, 0];
    g.rod(carbon, at(0.002), at(0.756), barRadius, 32);
    g.rod(blue, at(gripWidth - 0.099), at(gripWidth + 0.099), barRadius + 0.0008, 32);
    for (const x of [0.228, 0.43, 0.741]) p.rod(accent, at(x - 0.005), at(x + 0.005), 0.0203, 32);
    for (let i = 0; i < 12; i++)
      g.rod(shadow, at(0.035 + i * 0.015), at(0.038 + i * 0.015), barRadius + 0.0006, 24);
    s.rod(silver, at(0.757), at(0.874), 0.023, 28);
    s.rod(zinc, at(0.806), at(0.858), 0.033, 28);
    g.rod(carbon, at(0.87), at(0.892), 0.028, 28);
    s.rod(silver, at(0.89), at(0.898), 0.016, 6);
    g.rod(blue, cable(0.007), cable(head - barY), 0.0132, 24);
    s.rod(zinc, cable(0.015), cable(0.112), 0.021, 20);
    s.rod(zinc, cable(head - barY - 0.085), cable(head - barY - 0.008), 0.02, 20);
    for (const v of [0.095, 0.154, 0.7, 1.48, head - barY - 0.124]) {
      const r = v < 0.2 ? 0.022 : 0.0152;
      g.rod(shadow, cable(v - 0.015), cable(v + 0.028), r, 24);
      p.rod(accent, cable(v), cable(v + 0.013), r + 0.0006, 24);
    }
  }
  const sling = assemble(ctx, 'Swing · flying trapeze', f);
  function update(ride: SwingMotion) {
    sling.rotation.set(ride.lean, seatYaw, 0, 'YXZ');
    sling.rotateY(ride.bar.pose.swivel);
    sling.position.set(ride.x, attachment - ride.drop, 0);
    sling.translateY(-attachment);
  }
  return { sling, update };
}
