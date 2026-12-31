import { Vector2, MathUtils } from 'three/webgpu';
import type { CharacterCommand, HabitatStatus } from '@/gameplay/expedition';
import type { ActionPrompt, LocalizedText } from '../index';
import { localized as msg } from '../experiences';
import type { Sound } from './resonance';
import type { Board } from './floor';
import { station as S, slidingWalls } from './plan';

const { clamp } = MathUtils;
const guidance = msg(
  'WASD walk · Drag to look · Shift run',
  'WASD 行走　拖动环顾　Shift 跑步',
  'WASD 行走　拖曳環顧　Shift 跑步',
);
const route = msg(
  'Walk through the cabin door to reach the lift',
  '穿过舱门前往电梯',
  '穿過艙門前往電梯',
);
const doors = msg(
  'Follow the blue lights to the lift',
  '沿蓝色指示灯前往电梯',
  '沿藍色指示燈前往電梯',
);
const cabins = msg(
  'Follow the blue lights to your cabin',
  '沿蓝色指示灯返回客房',
  '沿藍色指示燈返回客房',
);
const zoom = msg(
  'Scroll to zoom · K photo mode · F put away',
  '滚轮变焦　K 拍照模式　F 放下',
  '滾輪變焦　K 拍照模式　F 放下',
);
type Place = HabitatStatus['place'];
const { liftX } = S;
export class Navigation {
  readonly doors = { card: 0, lift: 0 };
  readonly orbital: boolean;
  readonly home: number;
  readonly board: Board;
  readonly floors: readonly string[];
  readonly cue: Sound;
  readonly leave: LocalizedText;
  readonly motion = new Vector2();
  readonly input = new Vector2();
  yaw = 0;
  pitch = 0;
  lens = 66;
  scope = 0;
  level = -1;
  moving = 0;
  turn = 0;
  sprint = false;
  third = true;
  private selectLatch = false;
  cut = false;
  private stored = 66;
  private slide = false;
  private fromLift = false;
  constructor(
    orbital: boolean,
    board: Board,
    floors: readonly string[],
    cue: Sound,
    leave: LocalizedText = msg('Leave quarters', '离开小屋', '離開小屋'),
  ) {
    this.leave = leave;
    this.orbital = orbital;
    this.board = board;
    this.floors = floors;
    this.home = orbital ? 3.54 : 3.16;
    this.cue = cue;
  }
  get x() {
    return this.board.foot.x;
  }
  get z() {
    return this.board.foot.y;
  }
  get place(): Place {
    if (this.z < 3.61) return 'room';
    return this.z < S.gallery ? 'gallery' : 'lift';
  }
  get atWindow() {
    return this.z < (this.orbital ? -2.3 : -1.4) && Math.abs(this.x) < (this.orbital ? 1.5 : 1.73);
  }
  get connection() {
    return this.moving >= 1.78 ? this.floors[this.level] : undefined;
  }
  get halted() {
    return this.level >= 0 || this.scope > 0;
  }
  get fov() {
    return this.scope || this.lens;
  }
  placeAt(x: number, z: number, yaw: number, pitch: number, fov: number) {
    this.yaw = yaw;
    this.pitch = pitch;
    this.lens = fov;
    this.board.place(x, z);
    this.fromLift = this.place === 'lift';
    this.motion.setScalar(0);
    this.input.setScalar(0);
    this.turn = 0;
    this.level = -1;
    this.moving = 0;
    this.scope = 0;
    this.selectLatch = false;
    this.cut = true;
  }
  reset() {
    this.third = true;
    this.placeAt(0, 0, 0, 0, 66);
    this.doors.card = this.doors.lift = 0;
    this.slide = false;
  }
  get status(): HabitatStatus {
    const interaction = this.atWindow ? 'scope' : this.place === 'lift' ? 'lift' : undefined;
    return {
      place: this.place,
      ...(interaction && !this.halted && { interaction }),
      x: this.x,
      z: this.z,
      heading: this.yaw,
      ...(this.scope && { scope: this.stored / this.scope }),
      ...(this.level >= 0 && {
        floor: this.floors[this.level]!,
        floors: this.floors,
        closing: this.moving,
      }),
    };
  }
  get prompt(): ActionPrompt {
    if (this.scope) return { label: msg('Lower scope', '放下望远镜', '放下望遠鏡'), detail: zoom };
    if (this.atWindow)
      return {
        label: msg('Use scope', '举起望远镜', '舉起望遠鏡'),
        detail: msg('F observe · K photo mode', 'F 望远　K 拍照模式', 'F 望遠　K 拍照模式'),
      };
    if (this.place === 'lift')
      return {
        label:
          this.level >= 0
            ? msg('Travel', '出发', '出發')
            : msg('Select floor', '选择楼层', '選擇樓層'),
        detail: msg('F open directory', 'F 打开楼层导航', 'F 打開樓層導覽'),
      };
    if (this.place === 'gallery')
      return {
        label: msg('Return to room', '回到小屋', '回到小屋'),
        detail: this.fromLift ? cabins : doors,
      };
    return {
      label: this.leave,
      detail: this.z > 1.77 ? route : guidance,
      gamepadDetail: msg(
        'Left stick walk · Right stick look',
        '左摇杆行走　右摇杆环顾',
        '左搖桿行走　右搖桿環顧',
      ),
    };
  }
  use() {
    if (this.moving) return;
    if (this.scope) {
      this.scope = 0;
      this.cut = true;
    } else if (this.atWindow) {
      this.stored = this.fov;
      this.scope = this.stored / 3;
      this.cut = true;
    } else if (this.place === 'lift') {
      if (this.level < 0) {
        this.level = 0;
        this.selectLatch = true;
        this.cue('switch');
      } else {
        this.moving = 0.001;
        this.yaw = 0;
        this.pitch = 0;
        this.lens = 65;
        this.cut = true;
        this.board.place(liftX, 15.25);
        this.cue('wake');
      }
    }
  }
  button(command: CharacterCommand, pressed: boolean) {
    if (command === 'perspective' && !this.halted) {
      if (pressed) {
        this.third = !this.third;
        this.cut = true;
      }
      return true;
    }
    if (command === 'back') {
      if (this.moving) return true;
      if (this.level >= 0 || this.scope) {
        if (pressed) {
          this.level = -1;
          this.scope = 0;
          this.cut = true;
          this.cue('switch');
        }
        return true;
      }
    }
    if (this.level >= 0) {
      const dx = command === 'left' ? -1 : command === 'right' ? 1 : 0;
      const dy = command === 'up' ? -1 : command === 'down' ? 1 : 0;
      if (!dx && !dy) return false;
      if (pressed && !this.moving) {
        this.level = (this.level + dx + dy + this.floors.length) % this.floors.length;
        this.cue('switch');
      }
      return true;
    }
    return false;
  }
  orbit(dx: number, dy: number) {
    if (this.moving || this.level >= 0) return;
    const gain = this.fov * (this.orbital ? 0.000047 : 0.000048);
    this.yaw -= dx * gain;
    const limit = this.orbital ? 1.37 : 1.55;
    this.pitch = clamp(this.pitch - dy * gain, -limit, limit);
  }
  zoom(delta: number) {
    if (this.moving || this.level >= 0) return;
    if (this.scope)
      this.scope = clamp(this.scope * Math.exp(delta * 0.00192), 3.5, this.stored / 1.55);
    else this.lens = clamp(this.lens * Math.exp(delta * 0.00135), 26, this.orbital ? 83 : 85);
  }
  choose(id: string) {
    if (this.moving) return false;
    if (this.level >= 0) {
      const index = this.floors.indexOf(id);
      if (index < 0) return false;
      this.level = index;
      this.cue('switch');
      return true;
    }
    return false;
  }
  advance(dt: number) {
    if (this.place !== 'gallery') this.fromLift = this.place === 'lift';
    if (this.moving) this.moving += dt;
    if (!this.halted) this.yaw -= this.turn * dt * 1.51;
    const { x, z } = this;
    const rate = dt * 2.61;
    let sliding = false;
    const slide = (slot: keyof typeof this.doors, target: boolean) => {
      const d = this.doors[slot],
        end = target ? 1 : 0;
      if (d === end) return;
      sliding = true;
      this.doors[slot] = d + clamp(end - d, -rate, rate);
    };
    slide(
      'card',
      Math.abs(x) < 1.14 &&
        ((z > this.home - 0.61 && z < this.home + 2.86) ||
          (z > this.home - 2.22 && z < this.home && Math.cos(this.yaw) < -0.09)),
    );
    slide('lift', this.moving <= 0 && Math.abs(x - liftX) < 2 && z > 10.92);
    if (sliding && !this.slide) this.cue('latch');
    this.slide = sliding;
    const speed = this.sprint ? (this.orbital ? 2.9 : 3.27) : this.orbital ? 1.52 : 1.6;
    this.motion.copy(this.input).clampLength(0, 1).multiplyScalar(speed);
    if (this.halted) {
      this.board.velocity.setScalar(0);
      if (this.level >= 0) {
        const a = this.input;
        if (a.length() < 0.4) this.selectLatch = false;
        else if (!this.selectLatch) {
          this.selectLatch = true;
          this.button(
            Math.abs(a.x) > Math.abs(a.y) ? (a.x > 0 ? 'right' : 'left') : a.y > 0 ? 'up' : 'down',
            true,
          );
        }
      }
      return 0;
    }
    return this.board.advance(dt, this.motion, this.yaw, slidingWalls(this.doors, this.home));
  }
}
