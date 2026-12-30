import { Group, MathUtils, type Vector3 } from 'three/webgpu';
import type { VehicleContext } from '../index';
import { EntryTrack, type Jump, type Ripple, type Track } from './splash-track';
import { entryWater } from './entry-water';
import { WalkTrack } from './splash-walk';
import { foam } from './splash-foam';
import { crown } from './splash-sheet';
import { spray } from './splash-spray';
import { waterDatum as waterLevel } from './pool-entry';
import type { Swimmer } from './swim-avatar';

export function createSplash(ctx: VehicleContext) {
  const water = entryWater(ctx);
  const root = new Group();
  root.name = 'Pool · entry';
  root.visible = false;
  const film = foam(ctx);
  const layers = [spray(ctx, true), film, crown(ctx, film.map), spray(ctx, false)];
  for (const layer of layers) root.add(layer.mesh);
  let age = 0;
  let energy = 0;
  let phase = 0;
  let entry: Track | undefined;
  let following = false;

  function reset() {
    root.visible = false;
    water.rest();
    entry = undefined;
    following = false;
  }
  function animate(track: Track) {
    if (age >= 3.24) {
      root.visible = false;
      return;
    }
    root.visible = true;
    for (const layer of layers) layer.sample(age, energy, phase, track);
  }

  function dive(jump: Jump, avatar: Group, disturb: Ripple, impact: boolean) {
    water.rest();
    if (jump.pose.phase !== 'water') {
      root.visible = false;
      return;
    }
    if (impact || !(entry instanceof EntryTrack)) {
      const { x, z } = jump.contact;
      root.position.set(x, waterLevel, z);
      root.rotation.y = 0;
      root.visible = true;
      phase = (phase + 2.399963) % (2 * Math.PI);
      const cross = Math.sin(MathUtils.degToRad(jump.error));
      energy = MathUtils.clamp(
        ((0.092 + 0.8 * cross + (jump.entryPart === 'hands' ? 0 : 0.13)) * jump.impactSpeed) / 14.3,
        0,
        1,
      );
      if (!(entry instanceof EntryTrack)) entry = new EntryTrack();
      entry.begin(jump, avatar);
      disturb(x, z);
    } else if (age === jump.pose.time) return;
    entry.observe(jump, avatar, disturb);
    age = jump.pose.time;
    animate(entry);
  }

  function walk(
    dt: number,
    swimmer: Pick<Swimmer, 'place' | 'impactSpeed'>,
    eye: Vector3,
    yaw: number,
    avatar: Group,
    disturb: Ripple,
  ) {
    if (!(dt > 0)) return;
    const entering = swimmer.place === 'entry' || swimmer.impactSpeed > 0;
    const initial = entering && !following;
    following = entering;
    if (initial || !(entry instanceof WalkTrack) || (!root.visible && entry.age >= 0)) {
      if (!entering) return;
      root.rotation.y = avatar.visible ? avatar.rotation.y : yaw;
      root.position.set(eye.x, waterLevel, eye.z);
      water.rest();
      entry = new WalkTrack(root, eye, avatar);
      phase = (phase + 2.399963) % (2 * Math.PI);
      energy = 0.425;
      root.visible = false;
    }
    if (!entering && entry.age < 0) {
      entry = undefined;
      return;
    }
    entry.observe(dt, disturb);
    age = entry.age;
    water.press(entry, root, phase);
    if (age >= 0) animate(entry);
  }

  return { root, dive, walk, reset };
}
