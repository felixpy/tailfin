import { Group, MathUtils, Vector3 } from 'three/webgpu';
import type { ActionPilot, MotionControls } from '@/plugins/sdk';
import { shipNames } from '@/plugins/sdk/orbital-names';

import { ParkChoice, type Park } from './park-stops';

export const carScale = 1;
export const orbitalAltitude = 380000;
export { stations, type Park } from './park-stops';
const moonwake = { id: 'selene', ...shipNames.selene } as const;

const seal = 1.6,
  transit = 42;
export const arrivalTime = seal + transit;
export const lockTime = 44.02;
export const duration = 45;
export const timeScale = 60;
const { clamp, smoothstep, smootherstep } = MathUtils;

export const releaseStroke = (time: number) => smoothstep(time, 1.18, 1.58);
export const captureStroke = (time: number) => smoothstep(time, arrivalTime + 0.01, lockTime);
export const shuttersClosedAt = 43.55;
export const shutterClosure = (time: number) => smoothstep(time, 42.4, shuttersClosedAt);

export function lowerContact(time: number, up: boolean) {
  return up ? 1 - releaseStroke(time) : captureStroke(time);
}

export class ElevatorRide implements ActionPilot {
  readonly recoveryMount = new Group();
  readonly position = new Vector3();
  readonly velocity = new Vector3();
  private upperStation = orbitalAltitude;
  private readonly choice = new ParkChoice();
  strafe = 0;
  forward = 0;
  turn = 0;
  sprint = false;
  elapsed = 0;
  tripTime = 0;
  private waiting = 0;
  get blackout() {
    return (
      smootherstep(this.tripTime, lockTime, duration - 0.33) *
      (1 - smootherstep(this.waiting, 2, 2.5))
    );
  }
  progress = 0;
  get destination() {
    return this.choice.index;
  }
  doors = 1;
  speed = 0;
  travel = 0;
  altitude = orbitalAltitude;
  get selected() {
    return this.choice.selected;
  }
  readonly up: boolean;

  constructor(
    origin?: Park,
    private readonly toggleView?: () => boolean,
    readonly photoSubject: () => Vector3 | undefined = () => undefined,
  ) {
    this.up = origin !== undefined;
    if (origin) this.choice.choose(origin);
  }
  get lowerAltitude() {
    return this.choice.stop.altitudeM;
  }
  get distanceM() {
    return this.up ? this.travel : this.altitude - this.lowerAltitude;
  }
  departed = false;
  choosing = false;
  get locomotion(): ActionPilot['locomotion'] {
    return this.choosing ? undefined : 'walk';
  }
  get moving() {
    return this.tripTime > seal && this.tripTime < arrivalTime;
  }
  get arrived() {
    return this.tripTime >= arrivalTime;
  }
  get transferReady() {
    return this.tripTime >= duration;
  }
  get stop() {
    return this.up ? moonwake : this.choice.stop;
  }
  get remaining() {
    return Math.ceil(duration - this.tripTime);
  }

  board(at: Vector3) {
    this.waiting = this.elapsed = this.tripTime = this.progress = this.travel = this.speed = 0;
    this.strafe = this.forward = this.turn = 0;
    this.sprint = false;
    this.doors = 1;
    this.departed = false;
    this.choosing = false;
    if (!this.up) this.choice.reset();
    this.upperStation = !this.up && at.y >= 250000 ? at.y : orbitalAltitude;
    this.altitude = this.up ? this.lowerAltitude : this.upperStation;
    this.travel = this.upperStation - this.altitude;
    this.position.copy(at).setY(this.altitude);
    this.velocity.setScalar(0);
  }

  choose(id: string) {
    if (this.up || this.departed || !this.choice.choose(id)) return false;
    this.choosing = true;
    return true;
  }
  select(direction: number) {
    return this.choosing && this.choice.select(direction);
  }
  readonly button: NonNullable<ActionPilot['button']> = (cmd, pressed) => {
    if (cmd === 'perspective' && this.toggleView) return !pressed || this.toggleView();
    if (cmd !== 'back' || !this.choosing) return false;
    if (pressed) this.choosing = false;
    return true;
  };
  openStops() {
    if (this.up || this.departed || this.choosing) return false;
    this.choosing = true;
    this.forward = this.strafe = this.turn = 0;
    this.sprint = false;
    return true;
  }
  control(input: MotionControls) {
    if (this.choosing && Math.abs(input.pitchAxis) > 0.42) this.choosing = false;
    this.strafe = this.choice.steer(input.rollAxis, !this.choosing);
    if (this.choosing) return;
    this.forward = input.pitchAxis;
    this.turn = input.rudderAxis;
    this.sprint = !!input.sprint;
  }

  depart() {
    if (!this.selected || this.departed) return false;
    this.choosing = false;
    this.departed = true;
    return true;
  }

  advance(dt: number, at: Vector3) {
    this.position.x = at.x;
    this.position.z = at.z;
    if (dt <= 0) return;
    if (this.transferReady) {
      this.waiting += dt;
      return;
    }
    this.elapsed += dt;
    if (!this.departed) return;
    this.tripTime = Math.min(duration, this.tripTime + dt);
    if (duration - this.tripTime < 1e-8) this.tripTime = duration;
    this.doors = 1 - smoothstep(this.tripTime, 0.08, 1.18);

    const u = clamp((this.tripTime - seal) / transit, 0, 1);
    const length = this.upperStation - this.lowerAltitude;
    this.progress = smootherstep(u, 0, 1);
    this.travel = length * (this.up ? 1 - this.progress : this.progress);
    this.altitude = this.upperStation - this.travel;
    this.speed = (length * 30 * (u * (1 - u)) ** 2) / (transit * timeScale);
    this.position.y = this.altitude;
    this.velocity.y = this.up ? this.speed : -this.speed;
  }
}
