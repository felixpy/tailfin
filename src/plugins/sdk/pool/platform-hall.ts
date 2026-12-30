import { MathUtils, type Vector3 } from 'three/webgpu';
import { quartersBay } from './board-route';
import { boardZ } from './dive';
import { byHandrail, terraceApproach, terraceLevel } from './orbit-terrace-plan';
import { fixtures } from './observation-seat';
import { distanceSq, diveChaise } from './lounge-plan';
import { shellDimensions } from './shell-dimensions';
import { level } from './tower-parts';

const { smoothstep, clamp, smootherstep } = MathUtils;
type Storey = 'platform' | 'pool' | 'balcony';
const balcony = 3.68;
const doors = 0.64;
const duration = 4.65;
const inCabin = (x: number, z: number) => Math.abs(x) < 0.79 && z >= 8.04 && z <= 9.13;
const inside = (x: number, z: number) => Math.abs(x) < 1.5 && z > 7.35;
const apron = (x: number, z: number) => x >= -4.34 && x <= 4.91 && z >= -9.7 && z <= 9.48;

function poolside(x: number, z: number) {
  if (Math.hypot((x - 3.53) / 1.04, (z - 8.46) / 1.54) < 1) return false;
  if (x > 3.19 && x < 4.32 && Math.abs(z - 4) < 0.575) return false;
  if (apron(x, z)) return true;
  if (x > 4.91) {
    const bay = Math.abs(z);
    if (bay > 8.76 || (bay > 2.83 && bay < 4.21)) return false;
    if (
      distanceSq(diveChaise, x, z) < 0.21 ** 2 ||
      Math.hypot(x - 5.655, z + 4.759) < 0.497 ||
      Math.hypot(x - 6.29, z + 8.31) < 0.543
    )
      return false;
    return x <= (bay <= 2.83 ? 5.82 : z < 0 ? 6.68 : 6.43);
  }
  if (x < -11.755 || z < -9.7 || z > 9.48 || byHandrail(x, z)) return false;
  if (x < -7.74 && z > 8.57) return false;
  return !fixtures.some(([a, b, r]) => (x - a) ** 2 + (z - b) ** 2 < r * r);
}

export function platformHall(eye: Vector3) {
  let storey: Storey = 'platform';
  let from = level,
    floorY = level,
    opening = 0,
    timer = 0;
  const upper = () => storey === 'platform';
  const riding = () => timer > 0;
  const inCar = () => storey !== 'balcony' && inCabin(eye.x, eye.z);

  function reset(place: Storey) {
    storey = place;
    from = floorY = upper() ? level : 0;
    opening = timer = 0;
  }
  function clear(x: number, z: number) {
    if (storey === 'balcony') {
      return Math.abs(z) <= 8.82 && x >= 5.52 && x <= (Math.abs(z) >= 6.58 ? 6.24 : 5.99);
    }
    if (riding()) return inCabin(x, z);
    if (inside(x, z)) {
      if (inCabin(x, z)) return true;
      return z < 8.1 && Math.abs(x) <= 0.588 * smoothstep(opening, 0, 1) - 0.205;
    }
    if (upper()) return Math.abs(x) <= 1.19 && z >= boardZ && z <= 7.35;
    return poolside(x, z);
  }
  function floor(x: number, z: number) {
    if (riding()) return floorY;
    if (upper()) return level;
    if (storey === 'balcony') return balcony;
    return terraceLevel(x, z, 0.18);
  }
  function step(dt: number) {
    if (!(dt > 0) || !Number.isFinite(dt)) return;
    if (riding()) {
      timer += dt;
      opening = clamp(1 - timer / doors, 0, 1) + clamp((timer - doors - duration) / doors, 0, 1);
      floorY = MathUtils.lerp(from, level - from, smootherstep(timer, doors, doors + duration));
      if (timer >= 2 * doors + duration) {
        storey = from ? 'pool' : 'platform';
        timer = 0;
      }
      return;
    }
    const call = storey !== 'balcony' && eye.z >= 6.23 && Math.abs(eye.x) < 1.26;
    opening = clamp(opening + (call ? dt : -dt) / doors, 0, 1);
  }
  function action() {
    if (riding()) return 'ride';
    if (inCar()) return upper() ? 'down' : 'up';
    if (upper()) return eye.z <= boardZ + 0.54 ? 'jump' : 'approach';
    if (storey === 'balcony')
      return eye.x >= 5.59 && Math.abs(eye.z - 7.313) < 0.91 ? 'leave' : 'walk';
    return eye.x >= 5.33 && Math.abs(eye.z - 6.53) < 0.99 ? 'visit' : 'walk';
  }
  function ride() {
    if (riding() || !inCar()) return false;
    from = floorY;
    timer = Number.EPSILON;
    return true;
  }
  return {
    bottom: shellDimensions({ id: 'selene' }).bottom,
    clear,
    floor,
    tread: (x: number, z: number, reach: number) => terraceLevel(x, z, 0, reach),
    get onSteps() {
      return storey === 'pool' && !riding() ? terraceApproach(eye.x, eye.z) : 0;
    },
    reset,
    step,
    ride,
    action,
    get storey() {
      return storey;
    },
    get riding() {
      return riding();
    },
    get atReturnDoor(): boolean {
      const { x, station, sill } = quartersBay;
      return (
        storey === 'pool' &&
        !riding() &&
        eye.z >= sill - 1.2 &&
        eye.z <= 9.48 &&
        eye.x >= x - 0.62 &&
        eye.x <= station + 0.15
      );
    },
    get onBoard() {
      return upper() && !riding();
    },
    get abovePool() {
      return storey !== 'pool' || riding();
    },
    get floorY() {
      return floorY;
    },
    get door() {
      return smoothstep(opening, 0, 1);
    },
    get inside() {
      return storey !== 'balcony' && Math.abs(eye.x) < 1.26 ? smoothstep(eye.z, 7.23, 8.27) : 0;
    },
  };
}
