import { Euler, Quaternion, Vector3 } from 'three/webgpu';
import { DisposableBag } from '@engine/core/disposable';
import { clamp } from '@engine/core/math';
import type { ContactView } from '@/aircraft/contact-view';
import type { ContactReport, FlightBehavior, FlightIntent, Maneuver } from '@/config/airspace';
import { FLEET, motionFor } from '@/config/fleet.catalog';
import type { MotionPose } from '@/config/vehicle-motion';
import type { WeatherPreset } from '@/contracts';
import { distance, offsetPose, type Station } from '@/gameplay/airspace/formations';
import { createWingman, intercept, trackIntent } from '@/simulation/wingman';
import type { SceneActor } from '../flight-actors';

type Pose = Readonly<MotionPose>;
type Controller = Station['mode'] | 'cross' | 'traffic' | 'depart' | 'orbit' | 'dive' | 'climb';

export interface ContactSpec {
  station: Station;
  origin: Pose;
  source: ContactReport['source'];
  duration: number;
  mode: Controller;
}

interface Options extends ContactSpec {
  leader: () => Pose;
  ground: (x: number, z: number) => number;
  weather: () => WeatherPreset;
  avoidance: (contact: Contact) => number;
  fault: (id: string, error: unknown) => void;
  behavior: FlightBehavior | undefined;
}

export class Contact implements SceneActor {
  readonly bag = new DisposableBag();
  readonly position = new Vector3();
  readonly velocity = new Vector3();
  readonly attitude = new Quaternion();
  readonly pilot: ReturnType<typeof createWingman>;
  readonly span: number;
  private readonly rotation = new Euler();
  private behavior: FlightBehavior | undefined;
  private mode: Controller;
  private changedAt = 0;
  private avoidance = 0;
  private checkIn = 0;
  private course: FlightIntent;
  private age = 0;
  private stale = 0;
  private failed = false;
  private readonly options: Options;
  view?: ContactView;
  constructor(options: Options) {
    this.options = options;
    this.mode = options.mode;
    this.behavior = options.behavior;
    this.bag.add(() => options.behavior?.dispose?.());
    const { vehicle } = options.station;
    this.span = FLEET[vehicle].span;
    this.pilot = createWingman(motionFor(vehicle), options.origin, options.ground);
    this.course = trackIntent(options.origin);
    this.sync();
  }
  get station() {
    return this.options.station;
  }
  get source() {
    return this.options.source;
  }
  get pose() {
    return this.pilot.pose;
  }
  get id() {
    return this.station.id;
  }
  get retired() {
    return this.failed;
  }
  get expired() {
    return this.age >= this.options.duration || this.stale > 7;
  }
  get speed() {
    return Math.hypot(this.pose.vx, this.pose.vz);
  }
  setTrafficCourse(intent: FlightIntent | null, dt: number) {
    if (this.mode !== 'traffic') return;
    if (intent) {
      this.stale = 0;
      this.course = intent;
    } else {
      this.stale += dt;
      if (this.stale > 7) this.change('depart');
    }
  }

  place(pose: Pose) {
    Object.assign(this.pose, pose);
    this.pilot.reset();
    this.course = trackIntent(this.pose);
    this.sync();
  }

  private sync() {
    const p = this.pose;
    this.position.set(p.x, p.y, p.z);
    this.velocity.set(p.vx, p.vy, p.vz);
    this.attitude.setFromEuler(this.rotation.set(p.pitchRad, p.yawRad, -p.bankRightRad, 'YXZ'));
  }

  private change(mode: Controller) {
    if (this.mode === 'track' && mode !== 'track') this.pilot.reset();
    this.mode = mode;
    this.changedAt = this.age;
    this.course = trackIntent(this.pose);
  }

  command(action: Maneuver) {
    if (action === 'wave')
      return this.view?.frame.riders?.wave(this.station.offset[0] > 0 ? -1.15 : 1.15) ?? false;
    if (action === 'trigger') return this.view?.frame.action?.trigger(false) ?? false;
    this.change(action === 'rejoin' ? 'wingman' : action);
    return true;
  }

  private target(leader: Pose, station: Pose) {
    const since = this.age - this.changedAt;
    switch (this.mode) {
      case 'wingman':
        break;
      case 'traffic':
      case 'cross':
        return this.course;
      case 'track':
        return trackIntent(station);
      case 'depart':
        return {
          ...this.course,
          headingDeg: this.course.headingDeg + (this.station.offset[0] < 0 ? -1 : 1) * 42,
          altitudeM: this.course.altitudeM + 410,
        };
      case 'orbit': {
        const dx = this.pose.x - leader.x,
          dz = this.pose.z - leader.z;
        const radius = Math.max(600, (this.speed * this.speed) / 4);
        const correction = Math.atan2(Math.hypot(dx, dz) - radius, radius * 0.45);
        return {
          ...this.course,
          headingDeg: (Math.atan2(dx, -dz) * 180) / Math.PI + 90 + (correction * 180) / Math.PI,
        };
      }
      case 'dive':
      case 'climb':
        if (since < 6)
          return {
            ...this.course,
            altitudeM: this.course.altitudeM + (this.mode === 'dive' ? -1 : 1) * 900,
          };
        this.change('wingman');
        break;
    }
    return intercept(this.pose, station);
  }

  private guide(intent: FlightIntent, leader: Pose, station: Pose, dt: number) {
    if (!this.behavior || this.mode === 'depart') return intent;
    try {
      const result = this.behavior.guide({
        self: { ...this.pose },
        leader: { ...leader },
        station: { ...station },
        age: this.age,
        dt,
        intent: { ...intent },
      });
      if (
        ![result.headingDeg, result.speedMps, result.altitudeM].every(Number.isFinite) ||
        result.speedMps < 0
      )
        throw new Error('Invalid guidance');
      return result;
    } catch (error) {
      this.options.fault(this.id, error);
      this.behavior = undefined;
      return intent;
    }
  }

  step(dt: number, elapsed: number) {
    if (dt <= 0 || this.retired) return;
    this.age += dt;
    const leader = this.options.leader();
    const station = offsetPose(leader, this.station.offset);
    try {
      if (
        this.source === 'encounter' &&
        this.mode === 'wingman' &&
        this.age > this.options.duration - 24
      )
        this.change('depart');
      const intent = this.guide(this.target(leader, station), leader, station, dt);
      this.checkIn -= dt;
      if (this.checkIn <= 0) {
        this.avoidance = this.mode === 'track' ? 0 : this.options.avoidance(this);
        this.checkIn = 0.18;
      }
      const altitudeM =
        this.avoidance === 0 ? intent.altitudeM : this.pose.y + clamp(this.avoidance, -300, 300);
      this.pilot.step(
        { ...intent, altitudeM },
        dt,
        elapsed,
        this.options.weather(),
        this.mode === 'track' ? station : undefined,
      );
      this.sync();
    } catch (error) {
      this.options.fault(this.id, error);
      this.failed = true;
    }
  }

  applyOriginShift(x: number, z: number) {
    try {
      this.pilot.rebase(x, z);
      this.sync();
    } catch (error) {
      this.options.fault(this.id, error);
      this.failed = true;
    }
  }

  report(player: Pose, inFrame: boolean): ContactReport {
    return {
      id: this.id,
      vehicle: this.station.vehicle,
      source: this.source,
      mode: this.mode,
      pose: { ...this.pose },
      distanceM: distance(player, this.pose),
      visible: !!this.view?.frame.root.visible,
      inFrame: !!this.view?.frame.root.visible && inFrame,
    };
  }
  dispose() {
    this.bag.dispose();
  }
}
