import { MathUtils, Quaternion, Vector3, type Bone } from 'three/webgpu';
import type { DeckGait } from './jump-walk';
import { runningExit } from './jump-exit';
import { liftLimit } from './sidestep';

const { smoothstep, lerp, clamp } = MathUtils;
const toeOffPhase = 0.594;
const ankleSpacing = 0.22;
const readyAnkle = (sign: number) => (sign < 0 ? 0.086 : -0.159);

function lead(gait: DeckGait) {
  return lerp(gait.stride * 0.5, 0.332, gait.walk);
}

function width(gait: DeckGait) {
  const side = Math.abs(gait.lateral);
  return (0.5 * gait.stride - 0.015) * side + (0.019 * gait.fast - 0.019 * gait.walk) * (1 - side);
}

export function startWalk(gait: DeckGait, previous: Vector3) {
  const { entry } = gait;
  const restart = gait.settle < 1;
  const direction = Math.abs(gait.lateral) > 0.5 ? gait.lateral : gait.forward;
  const side = restart ? -gait.first : Math.sign(direction);
  entry.pitch = restart ? deckStep(gait, side, previous) : 0;
  if (restart) entry.offset.copy(previous);
  else entry.offset.setScalar(0);
  entry.side = side;
  const reach =
    side * width(gait) * gait.lateral +
    readyAnkle(-side) * (1 - Math.abs(gait.lateral)) * gait.forward;
  entry.start = MathUtils.clamp((lead(gait) - reach) / (2 * gait.stride), 0, 0.36);
  return (entry.start - (side > 0 ? 0.5 : 0)) * 2 * Math.PI;
}

function deckStep(gait: DeckGait, sign: number, offset: Vector3) {
  const { entry } = gait;
  const phase = gait.phase / (2 * Math.PI) + (sign < 0 ? 0.5 * entry.side : 0);
  const t = phase - Math.floor(phase);
  const initial = phase < 0;
  const duty = lerp(
    0.5 - 0.076 * gait.fast * gait.weight,
    toeOffPhase + 0.016 * (1 - gait.brisk),
    gait.walk,
  );
  const toeOff = initial ? entry.start + 0.5 : duty;
  const short = initial && toeOff > 0.8;
  const swing =
    short && entry.offset.z > 0.003
      ? smoothstep(Math.max(0, (t - toeOff) / (0.987 - toeOff)) ** (2 / 3), 0, 1)
      : smoothstep(t, toeOff + lerp(0.025, 0.015, gait.walk), 0.987);
  const cycle = gait.stride * 2;
  const first = phase < (sign === entry.side ? 0 : 1);
  const elapsed = phase - entry.start + (sign === entry.side ? 0.5 : 0);
  const from = first ? -cycle * elapsed : lead(gait) - cycle * t;
  const travel = lerp(from, lead(gait) + cycle * (1 - t), swing);
  const spread = first ? swing : 1;
  const peak = initial ? lerp(toeOff, 1, 0.35) : 0.72;
  const lift = smoothstep(t, toeOff, peak);
  const descent = Math.max(0, t - peak) / (1 - peak);
  const height = short
    ? 0.046
    : lerp(
        lerp(
          0.106 + (initial ? 0.035 : 0.15) * gait.fast,
          0.097 + 0.024 * gait.fast,
          Math.abs(gait.lateral),
        ),
        0.072 + 0.014 * gait.brisk,
        gait.walk,
      );
  const clearance = height * lift * (1 - 0.6 * smoothstep(t, peak, 1) - 0.4 * descent ** 2);
  const rest = MathUtils.clamp(gait.settle * 2 - (sign === gait.first ? 0 : 1), 0, 1);
  const step = 1 - smoothstep(rest, 0.1, 0.9);
  offset.set(
    (sign * width(gait) * spread + gait.lateral * travel) * step,
    (gait.forward * travel - readyAnkle(sign) * (1 - Math.abs(gait.lateral)) * spread) * step,
    Math.min(clearance * step + 0.043 * Math.sin(Math.PI * rest), liftLimit(gait.travel)),
  );
  if (initial) offset.addScaledVector(entry.offset, (1 - swing) * step);
  const push = 0.303 * smoothstep(t, 0.332, toeOffPhase) ** 2 + 0.697 * smoothstep(t, 0.503, 0.66);
  const land =
    1.33 * smoothstep(t, 0.66, 0.948) +
    0.33 * (1 - smoothstep(t, -0.037, 0.079) - smoothstep(t, 0.963, 1.079));
  const angle = (land - push) * gait.walk;
  return (initial ? lerp(entry.pitch, angle, lift) : angle) * step;
}

export function deckHips(
  hips: Vector3,
  standing: Vector3,
  gait: DeckGait | undefined,
  stance: number,
  wind: number,
  gather: number,
) {
  const step = (gait?.weight ?? 0) * stance;
  const heel = Math.sin(gait?.phase ?? 0) * step;
  const stride = Math.cos(gait?.phase ?? 0) * step;
  const across = (gait?.facing ?? 0) * stance;
  hips.set(
    standing.x - (0.031 + 0.009 * wind) * (stance - step) + 0.026 * heel + 0.012 * across,
    standing.y + (0.016 + 0.006 * wind) * (stance - step),
    standing.z -
      (0.048 + 0.009 * wind) * stance -
      0.047 * Math.abs(stride) -
      0.045 * step * (gait?.run ?? 0),
  );
  if (gait) {
    const shift = Math.abs(gait.lateral);
    const strideHeight =
      standing.z - lerp(0.05 + 0.047 * shift, 0.142, gait.fast) + 0.039 * Math.sin(gait.phase) ** 2;
    hips.z = lerp(hips.z, strideHeight, stance * (1 - gait.walk));
    const wave = Math.cos(2 * gait.phase - 0.27 - 0.157 * gait.brisk);
    const height = standing.z - 0.026 - 0.001 * gait.brisk - (0.021 + 0.002 * gait.brisk) * wave;
    hips.z = lerp(hips.z, height, step * gait.walk);
  }
  const upright = (gait?.upright ?? 1) * stance;
  hips.z -= 0.057 * gather;
  hips.y += 0.039 * gather;
  hips.y = lerp(hips.y, standing.y - 0.0385, upright);
  hips.z = lerp(hips.z, standing.z - 0.0075 - 0.001 * wind, upright);
}

export function catchUp(gait: DeckGait, h: number) {
  const { boots } = gait;
  if (gait.walk > 0.3 && !gait.settle) {
    for (const { anchor, correction, sign } of boots) {
      if (anchor.z > 0.003 || correction.y > -0.04) continue;
      const progress = MathUtils.euclideanModulo(
        gait.phase + (sign < 0 ? Math.PI : 0),
        2 * Math.PI,
      );
      const travel = lead(gait) - anchor.y - readyAnkle(sign);
      if (progress < 1.2 * Math.PI)
        gait.phase += clamp((Math.PI * travel) / gait.stride - progress, 0, 12 * h);
    }
  }
}

export function plantFeet(
  gait: DeckGait,
  previous: Vector3,
  advance: number,
  sideways: number,
  h: number,
  turn: boolean,
) {
  const { boots } = gait;
  for (const boot of boots) {
    const { sign, anchor, correction } = boot;
    if (gait.settle === 1) {
      anchor.setScalar(0);
      correction.setScalar(0);
      boot.pitch = 0;
      continue;
    }
    const pitch = deckStep(gait, sign, previous);
    if (!turn && correction.lengthSq() < 1e-10 && Math.abs(boot.pitch - pitch) < 0.12) {
      anchor.copy(previous);
      correction.setScalar(0);
      boot.pitch = pitch;
      continue;
    }
    boot.pitch += clamp(pitch - boot.pitch, -12 * h, 12 * h);
    anchor.x -= sideways;
    anchor.y -= advance;
    const lift = (2 + gait.fast * 2) * h;
    const height = anchor.z + clamp(previous.z - anchor.z, -lift, lift);
    const swing = smoothstep(anchor.z, 0.002, 0.012);
    const span = Math.hypot(previous.x - anchor.x, previous.y - anchor.y);
    anchor.lerp(previous, Math.min(swing, ((8 + 5 * gait.fast) * h) / Math.max(span, 1e-6)));
    anchor.x = sign * clamp(anchor.x * sign, -0.12, 0.39);
    const home = readyAnkle(sign);
    anchor.y = clamp(anchor.y + home, -0.54, 0.54) - home;
    anchor.z = height;
    correction.subVectors(anchor, previous);
  }
  const left = boots[0]!,
    right = boots[1]!;
  const spacing = ankleSpacing + right.anchor.x - left.anchor.x;
  const pinch = 0.148 + Math.min(0.022, 3 * Math.max(left.anchor.z, right.anchor.z)) - spacing;
  if (pinch > 0) {
    const free = left.anchor.z > right.anchor.z ? left : right;
    free.anchor.x += free.sign * pinch;
    free.correction.x += free.sign * pinch;
  }
}

const support = [
  [-0.06356, 0.107],
  [0.141, 0.107],
  [0.1472, 0.1067],
  [0.1592, 0.1048],
  [0.1973, 0.095],
  [0.2068, 0.0815],
] as const;
let arcLength: number = support[0][0];
const tread = support.map(([y, depth], i) => {
  const prev = support[i - 1];
  if (prev) arcLength += Math.hypot(y - prev[0], depth - prev[1]);
  return { y, depth, distance: arcLength };
});

function rollTread(offset: Vector3, pitch: number) {
  const s = -Math.sin(pitch),
    c = Math.cos(pitch);
  let height = 0,
    travel = 0;
  for (const { y, depth, distance } of tread) {
    const h = y * s + depth * c;
    if (h < height) break;
    height = h;
    travel = distance - y * c + depth * s;
  }
  return offset.set(0, travel, height - 0.107);
}

const xAxis = new Vector3(1, 0, 0),
  zAxis = new Vector3(0, 0, 1);

export function deckFoot(sign: number, hip: Bone, toe: Vector3, maxReach: number) {
  const roll = new Quaternion();
  const sole = new Quaternion().setFromAxisAngle(zAxis, sign < 0 ? 0.058 : -0.157);
  const socket = toe.clone().applyQuaternion(sole);
  const contact = socket.clone();
  contact.add(new Vector3(sign * ankleSpacing * 0.5, readyAnkle(sign), 0.107));
  const footprint = new Vector3();
  const shoe = new Quaternion(),
    rocker = new Vector3();
  function supportHeight(gait: DeckGait, pelvis: Vector3) {
    const boot = gait.boots[sign < 0 ? 0 : 1]!;
    const target = footprint.copy(contact).sub(socket).add(boot.anchor).sub(hip.position);
    if (boot.pitch) target.add(rollTread(rocker, boot.pitch).applyQuaternion(sole));
    const span = (target.x - pelvis.x) ** 2 + (target.y - pelvis.y) ** 2;
    return target.z + Math.sqrt(Math.max(0, (maxReach - 0.0015) ** 2 - span));
  }

  function plantSole(gait: DeckGait | undefined, pushing: boolean, airborne: number, run: number) {
    footprint.copy(contact);
    let pitch = 0;
    shoe.copy(sole);
    if (gait && gait.settle < 1) {
      const boot = gait.boots[sign < 0 ? 0 : 1]!;
      pitch = boot.pitch;
      deckStep(gait, sign, rocker);
      footprint.add(rocker).add(boot.correction);
    }
    if (pushing && airborne > 0) {
      const overhang = (gait?.gather ?? 0) * smoothstep(footprint.y - socket.y, 0.173, 0.29);
      const travel = 1 - 0.52 * overhang;
      const flat = 0.045 * travel;
      const rollTime = clamp((airborne - flat) / travel, 0, 0.042);
      const contactTime = Math.min(airborne, flat) + travel * rollTime * (1 - rollTime / 0.084);
      const t0 = contactTime * (1 - 0.8 * smoothstep(socket.y - footprint.y, 0.205, 0.478));
      const rollOff = 0.49 * smoothstep(t0, 0, 0.067),
        s = Math.sin(rollOff),
        c = Math.cos(rollOff);
      const height = Math.max(
        0.107,
        0.1472 * s + 0.1067 * c,
        0.1592 * s + 0.1048 * c,
        0.1973 * s + 0.095 * c,
      );
      if (pitch) pitch -= rollOff;
      else {
        shoe.multiply(roll.setFromAxisAngle(xAxis, -rollOff));
        footprint.sub(socket).add(rocker.copy(toe).applyQuaternion(shoe));
        footprint.add(
          rocker.set(0, 0.18 * (1 - c) + 0.1 * s, height - 0.107).applyQuaternion(sole),
        );
      }
      const push = gait?.push ?? runningExit;
      footprint.y -= push.forward * t0;
      footprint.z -= (push.up - 4.903 * t0) * t0;
    }
    if (pitch) {
      shoe.multiply(roll.setFromAxisAngle(xAxis, pitch));
      footprint.sub(socket).add(rocker.copy(toe).applyQuaternion(shoe));
      footprint.add(rollTread(rocker, pitch).applyQuaternion(sole));
    }
    const release = Math.max(smoothstep(run, 0.12, 0.76), smoothstep(airborne, 0, 0.033));
    if (release) {
      const target = rocker.copy(toe).applyQuaternion(shoe).negate().add(footprint);
      target.sub(hip.position).sub(hip.parent!.position);
      const reachM = target.length();
      const relief = 0.011 * Math.log1p(Math.exp((reachM - maxReach + 0.002) / 0.011));
      footprint.addScaledVector(target, (-release * relief) / reachM);
    }
  }
  return { footprint, shoe, supportHeight, plantSole };
}
