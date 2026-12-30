import { Euler, MathUtils, Vector3, type Group } from 'three/webgpu';
import type { ActionPilot, MotionControls } from '@/plugins/sdk';
import { ParkChoice } from '@/plugins/sdk/orbital/park-stops';
import { launchOrigin } from './capsule-berth';

const { smoothstep, lerp, damp, clamp } = MathUtils;
export const shieldDepth = 1.875;
const up = new Vector3(0, 1, 0);
type Coordinates = { lat: number; lon: number };

function subpoint(start: Coordinates, offset: Vector3, yaw: number) {
  const phi = start.lat * MathUtils.DEG2RAD;
  const heading = Math.atan2(offset.x, -offset.z);
  const angle = Math.hypot(offset.x, offset.z) / 6371000;
  const cos = Math.cos(phi),
    sin = Math.sin(phi);
  const forward = Math.cos(heading),
    east = Math.sin(heading);
  const arc = Math.sin(angle),
    radial = Math.cos(angle);
  const x = cos * radial - sin * forward * arc;
  const y = sin * radial + cos * forward * arc;
  const z = east * arc;
  const bearing = Math.atan2(east * cos, forward * cos * radial - sin * arc);
  return {
    point: {
      lat: Math.atan2(y, Math.hypot(x, z)) * MathUtils.RAD2DEG,
      lon: ((start.lon + Math.atan2(z, x) * MathUtils.RAD2DEG + 540) % 360) - 180,
    },
    yaw: yaw + heading - bearing,
  };
}

const corridor = [
  [0, 0, 58],
  [800, 3, 68],
  [1500, 6, 74],
  [2500, 13, 81],
  [4000, 37, 94],
  [6000, 84, 110],
  [10000, 212, 133],
  [15000, 608, 163],
  [21000, 1460, 189],
  [29000, 2890, 215],
  [39000, 4480, 230],
  [50000, 5990, 258],
  [64000, 7080, 309],
  [78000, 7530, 346],
  [98000, 7700, 430],
  [126000, 7710, 495],
] as const;

function approach(range: number) {
  let distance = 0;
  for (let i = 1; i < corridor.length; i++) {
    const [lo, u, v] = corridor[i - 1]!;
    const [hi, s, t] = corridor[i]!;
    const d = Math.min(hi, range) - lo;
    const slope = lerp(u / v, s / t, d / (hi - lo));
    distance += (d * (slope + u / v)) / 2;
    if (range <= hi) return distance;
  }
  return distance;
}

export class CapsuleFlight implements ActionPilot {
  readonly choice = new ParkChoice();
  readonly position = new Vector3();
  readonly velocity = new Vector3();
  readonly station = new Vector3();
  readonly orientation = new Euler(0, 0, 0, 'YXZ');
  private readonly offset = new Vector3();
  private origin: Coordinates | undefined;
  private point: Coordinates | undefined;
  course = 0;
  private readonly controls = new Vector3();
  private startHeight = 0;
  private startSpeed = 0;
  private side = 0;
  private trim = 0;
  private chuteSpeed = 0;
  private chuteSink = 0;
  private chuteAge = 0;
  private runout = 0;
  bank = 0;
  pitch = 0;
  yaw = 0;
  elapsed = 0;
  clock = 1;
  altitude = 0;
  offsetX = 0;
  offsetZ = 0;
  speed = 0;
  forward = 0;
  sink = 0;
  heat = 0;
  thrust = 0;
  deployed = false;
  automatic = false;
  chute = 0;
  extraction = 0;
  released = 0;
  touchdown = 0;
  landed = false;
  landingSpeed = 0;

  get groundTrack(): Readonly<Vector3> {
    return this.offset;
  }
  private get seatHeight() {
    return this.choice.stop.altitudeM + shieldDepth;
  }
  get range() {
    return this.altitude - this.seatHeight;
  }
  get canDeploy() {
    return !this.deployed && this.range <= 2300;
  }
  get distance() {
    return Math.hypot(this.offsetX, this.offsetZ);
  }
  get deckZ() {
    return -this.offsetZ - this.runout;
  }

  geo(origin: Coordinates) {
    if (!this.origin) this.origin = { lat: origin.lat, lon: origin.lon };
    this.point ??= subpoint(this.origin, this.offset, this.orientation.y).point;
    return this.point;
  }

  setSeparationSpeed(speed: number) {
    this.startSpeed = this.forward = clamp(speed || 7680, 7200, 8160);
    this.velocity.set(0, -this.sink, -this.forward).applyAxisAngle(up, this.orientation.y);
    this.speed = this.velocity.length();
  }

  launch(ship: Group) {
    this.choice.reset();
    this.orientation.setFromQuaternion(ship.quaternion, 'YXZ');
    const yaw = this.orientation.y;
    this.station
      .set(...launchOrigin)
      .negate()
      .applyQuaternion(ship.quaternion);
    this.position.copy(ship.position);
    if (this.position.y < 250000) this.position.y = 380000;
    this.position.y -= this.station.y;
    this.offset.copy(this.station).negate();
    this.course = yaw;
    this.origin = this.point = undefined;
    this.station.applyAxisAngle(up, -yaw);
    this.startHeight = this.altitude = this.position.y;
    this.sink = 11;
    this.setSeparationSpeed(7680);
    this.controls.setScalar(0);
    this.bank = this.pitch = this.yaw = this.elapsed = 0;
    this.heat = this.thrust = this.chute = this.chuteAge = this.extraction = 0;
    this.released = this.touchdown = this.landingSpeed = 0;
    this.side = this.trim = this.chuteSink = this.chuteSpeed = 0;
    this.deployed = this.automatic = this.landed = false;
    this.clock = 1;
    this.offsetX = 9;
    this.offsetZ = 14;
    this.runout = approach(this.range);
  }

  control(input: MotionControls) {
    if (input.level) this.controls.setScalar(0);
    else this.controls.set(input.rollAxis, input.pitchAxis, input.rudderAxis);
  }

  deploy(automatic: boolean) {
    if (!this.canDeploy) return false;
    this.deployed = true;
    this.automatic = automatic;
    this.chuteSpeed = this.forward;
    this.chuteSink = this.sink;
    this.offsetZ += this.runout;
    this.runout = 0;
    return true;
  }

  advance(dt: number) {
    const steps = Math.ceil(dt * 120);
    for (let i = 0; i < steps; i++) this.integrate(dt / steps);
    if (this.origin) {
      const current = subpoint(this.origin, this.offset, this.orientation.y);
      this.course = current.yaw;
      this.point = current.point;
    }
  }

  private integrate(dt: number) {
    this.elapsed += dt;
    if (this.landed) {
      this.touchdown += dt;
      this.released += dt;
      return;
    }
    const h = this.range;
    if (h <= 790 && !this.deployed) this.deploy(true);
    this.bank = damp(this.bank, this.controls.x, 3.7, dt);
    this.pitch = damp(this.pitch, this.controls.y, 3.7, dt);
    this.yaw = damp(this.yaw, this.controls.z, 3.2, dt);
    const drop = this.startHeight - this.altitude;
    const coast = smoothstep(h, 92000, 140000);
    const entry = smoothstep(h, 2200, 7500);
    const cruiseRate = 38 * Math.sqrt((this.startHeight - 100000) / 280000);
    const flightRate = lerp(2 + 5 * entry + 5 * smoothstep(h, 9000, 34000), cruiseRate, coast);
    const glideRate = 1 + 6 * smoothstep(h, 45, 510);
    this.clock = this.deployed
      ? lerp(1, glideRate, smoothstep(this.chuteAge, 2.5, 6))
      : lerp(1, flightRate, smoothstep(this.elapsed, 3, 11));
    const seconds = dt * this.clock;
    if (this.deployed) {
      this.chuteAge += seconds;
      this.extraction = smoothstep(this.chuteAge, 0, 0.84);
      this.chute =
        0.29 * smoothstep(this.chuteAge, 0.6, 1.8) + 0.71 * smoothstep(this.chuteAge, 2.1, 5.3);
      this.forward = this.chuteSpeed * Math.exp(-0.48 * this.chuteAge);
      this.sink = lerp(this.chuteSink, 14, smoothstep(this.chuteAge, 0.85, 6.4));
      const cushion = 1 - smoothstep(h, 18, 35);
      this.thrust = cushion * (0.27 + 0.73 * smoothstep(h, 0, 10));
      this.sink = Math.min(this.sink, Math.sqrt(1.7 ** 2 + 9.4 * h));
      if (h < 15) this.released += dt;
    } else {
      const progress = clamp(drop / (this.startHeight - 100000), 0, 1);
      const braking = 145 * (1 - Math.exp(-drop / 3500));
      const orbital = this.startSpeed - braking + 235 * progress;
      this.forward = orbital;
      this.sink = Math.sqrt(121 + 1.38 * drop);
      for (let i = 1; i < corridor.length; i++) {
        const [hi, u, v] = corridor[i]!;
        if (h > hi) continue;
        const [lo, a, b] = corridor[i - 1]!;
        const k = (h - lo) / (hi - lo);
        const sink = lerp(b, v, k);
        const speed = sink * lerp(a / b, u / v, k);
        const weight = 1 - smoothstep(h, 90000, 126000);
        this.forward = lerp(orbital, speed, weight);
        this.sink = lerp(this.sink, sink, weight);
        break;
      }
      this.sink *= 1 - 0.14 * this.pitch * smoothstep(h, 17000, 35000);
    }
    const previousX = this.offsetX,
      previousZ = this.offsetZ;
    const turn = clamp(this.bank + 0.65 * this.yaw, -1, 1);
    const response = smoothstep(h, 0, 26);
    if (this.deployed) {
      const correction = clamp((this.distance - 25) * 0.8, 0, 7) / Math.max(1, this.distance);
      const drift = Math.sin(this.elapsed * 0.49);
      const side = 4 * turn + 0.38 * drift - this.offsetX * correction;
      const trim = -4 * this.pitch + 0.24 * drift - this.offsetZ * correction;
      this.side = damp(this.side, side * response, 1.15, seconds);
      this.trim = damp(this.trim, trim * response, 1.15, seconds);
      this.offsetX += this.side * seconds;
      this.offsetZ += (this.trim - this.forward) * seconds;
    } else {
      this.offsetX = damp(this.offsetX, 9 + 26 * turn, 1, dt);
      this.offsetZ = damp(this.offsetZ, 14 - 24 * this.pitch, 1, dt);
    }

    this.altitude = Math.max(this.seatHeight, this.altitude - this.sink * seconds);
    const dx = this.offsetX - previousX;
    const dz = this.offsetZ - previousZ - (this.deployed ? 0 : this.forward * seconds);
    this.station.x -= dx;
    this.station.z -= dz + this.startSpeed * seconds;
    this.station.y += this.position.y - this.altitude;
    this.velocity
      .set(dx / seconds, -this.sink, dz / seconds)
      .applyAxisAngle(up, this.orientation.y);
    this.speed = this.velocity.length();
    this.offset.addScaledVector(this.velocity, seconds);
    this.position.y = this.altitude;
    this.heat = smoothstep(this.speed, 1100, 5100) * (1 - smoothstep(h, 49500, 96000));
    if (!this.deployed) this.runout = approach(this.range);
    if (this.range === 0) {
      this.landed = true;
      this.landingSpeed = this.speed;
      this.clock = 1;
      this.speed = this.sink = this.forward = this.thrust = 0;
      this.velocity.setScalar(0);
    }
  }
}
