import { Group, MathUtils } from 'three/webgpu';
import { withBaseUrl } from '@engine/core/asset-url';
import { isParkActivity, type RunResult, type RunView } from '@/gameplay/challenges/catalog';
import { ParkRun } from '@/gameplay/challenges/run';
import { activityArt } from './activity-art';
import type {
  ActionPilot,
  ExperienceSpec,
  LocalizedText,
  VehicleAction,
  VehicleSound,
} from './index';

export interface Experience extends Omit<ExperienceSpec, 'image'> {
  readonly art?: string;
  readonly create: () => VehicleAction;
  readonly configure?: (action: VehicleAction) => void;
  readonly matches?: (status: ReturnType<VehicleAction['status']>) => boolean;
}

export function localized(en: string, zh: string, tw: string): LocalizedText {
  return { en, 'zh-CN': zh, 'zh-TW': tw };
}

const returnLabel = localized('Return to cabin deck', '返回客房层', '返回客房層');
const closeTime = 0.29;
const openTime = 0.36;

export function createExperiences(entries: readonly Experience[], label: LocalizedText) {
  const world = new Group();
  const instances = new Map<Experience, VehicleAction>();
  const experiences = entries.map(({ id, title, description, category, art }) => ({
    id,
    title,
    description,
    category,
    image: withBaseUrl('/assets/' + activityArt(art ?? id)),
  }));
  if (new Set(entries.map((x) => x.id)).size !== entries.length)
    throw new Error('Duplicate activity id');
  let current: Experience | undefined;
  let active: VehicleAction | undefined;
  let run: ParkRun | undefined;
  let challenge: RunView | undefined;
  let lastRun: RunResult | undefined;
  let controls: { source: ActionPilot; pilot: ActionPilot } | undefined;

  const hasCabinDeck = entries.some((entry) => entry.id === 'quarters');
  const byLift = () => hasCabinDeck && current?.id !== 'quarters' && active?.atReturnDoor;
  let boarding: number | undefined;
  let opening = 0;
  const crossing = () => boarding !== undefined || opening > 0;

  function bank() {
    if (challenge?.started && !challenge.finished) lastRun = run?.finish() ?? lastRun;
  }
  function clear() {
    boarding = undefined;
    opening = 0;
    controls = undefined;
    run = undefined;
    challenge = undefined;
    active = undefined;
    current = undefined;
  }
  function release(save = true) {
    if (active?.following) {
      if (save) bank();
      active.releaseView();
    }
    clear();
  }

  function sample(dt = 0, triggered = false) {
    if (!active || !current) return;
    if (!active.following) {
      bank();
      clear();
      return;
    }
    const state = active.status();
    const entry = current.matches ? (entries.find((x) => x.matches?.(state)) ?? current) : current;
    if (entry !== current) {
      bank();
      current = entry;
      run = undefined;
      challenge = undefined;
    }
    if (!isParkActivity(entry.id)) return;
    if (!run || run.replay(state)) {
      run = new ParkRun(entry.id);
      challenge = undefined;
    } else if (challenge?.finished) return;
    if (dt > 0 && (state.aerial || state.result || state.trampoline)) {
      const elapsed = state.result?.durationS ?? state.elapsedSeconds;
      dt = Math.min(dt, Math.max(0, elapsed - (challenge?.seconds ?? 0)));
    }
    if (triggered && state.phase === 'complete' && (entry.id === 'swing' || entry.id === 'bungee'))
      bank();
    else lastRun = run.observe(state, dt) ?? lastRun;
    challenge = run.view;
  }
  function changed(accepted: boolean) {
    if (accepted) sample();
    return accepted;
  }

  function bindPilot(source: ActionPilot) {
    const button: NonNullable<ActionPilot['button']> = (key, pressed) => {
      if (controls?.pilot !== pilot || active?.pilot !== source || (pressed && crossing()))
        return false;
      const accepted = source.button?.(key, pressed) ?? false;
      if (accepted && pressed && key !== 'perspective') sample();
      return accepted;
    };
    const pilot = Object.create(source, {
      blackout: {
        get: () =>
          Math.max(
            source.blackout ?? 0,
            boarding !== undefined
              ? MathUtils.smoothstep(boarding, 0, closeTime)
              : MathUtils.smoothstep(opening, 0, openTime),
          ),
      },
      button: { value: button },
      control: { value: source.control.bind(source) },
    }) as ActionPilot;
    return { source, pilot };
  }
  function start(id: string, arrival?: 'elevator' | 'lift') {
    const entry = entries.find((x) => x.id === id);
    if (!entry || active?.status().result) return false;
    let next = instances.get(entry);
    if (!next) {
      next = entry.create();
      instances.set(entry, next);
      if (next.world.parent !== world) world.add(next.world);
    }
    release(current !== entry);
    if (!next.trigger(true, arrival)) return false;
    entry.configure?.(next);
    current = entry;
    active = next;
    if (arrival === 'lift') opening = openTime;
    sample();
    return true;
  }
  const action: VehicleAction = {
    id: 'primary',
    world,
    get inputCue() {
      return crossing() ? 'lift' : byLift() ? 'return' : (active?.inputCue ?? challenge?.hint);
    },
    get following() {
      return active?.following ?? false;
    },
    get pilot() {
      const source = active?.pilot;
      if (!source?.button || (!run && active?.atReturnDoor === undefined)) return source;
      if (controls?.source !== source) controls = bindPilot(source);
      return controls.pilot;
    },
    get fStop() {
      return active?.fStop;
    },
    get climbM() {
      return active?.climbM ?? 0;
    },
    get shadowFocus() {
      return active?.shadowFocus;
    },
    get shadowHalfExtentM() {
      return active?.shadowHalfExtentM;
    },
    get holdCarrier() {
      return !!active?.holdCarrier;
    },
    get orbitalScene() {
      return !!active?.orbitalScene;
    },
    get localExterior() {
      return active?.localExterior;
    },
    startExperience: start,
    status() {
      if (active && current && active.following) {
        const state = active.status();
        return {
          ...state,
          ...(byLift() &&
            !state.result && { atReturnDoor: true, busy: false, prompt: { label: returnLabel } }),
          ...(crossing() && { transitioning: true, busy: true }),
          experiences,
          activeExperience: current.id,
          ...(challenge && { challenge }),
          ...(lastRun && { lastRun }),
        };
      }
      return {
        phase: 'cruise',
        busy: false,
        following: false,
        elapsedSeconds: 0,
        experiences,
        ...(lastRun && { lastRun }),
        prompt: { label },
      };
    },
    trigger(follow) {
      if (!active?.following) return entries[0] ? start(entries[0].id) : false;
      const state = active.status();
      if (crossing()) return false;
      if (byLift() && !state.result) {
        boarding = 0;
        return true;
      }
      const destination = state.result && state.returnExperience;
      const ok = active.trigger(follow);
      if (ok || !active.following) sample(0, true);
      if (ok && destination && !active) return start(destination);
      return ok;
    },
    chooseDestination: (id) => !crossing() && changed(active?.chooseDestination?.(id) ?? false),
    choose: (axis, index) => !crossing() && changed(active?.choose?.(axis, index) ?? false),
    selectView: (id) => !crossing() && (active?.selectView?.(id) ?? false),
    step(dt, v, wind, camera) {
      if (!active) return false;
      if (!active.following) {
        clear();
        return false;
      }
      if (boarding !== undefined) {
        boarding += dt;
        if (boarding < closeTime) return active.step(0, v, wind, camera);
        boarding = undefined;
        if (start('quarters', 'lift')) {
          active.step(0, v, wind, camera);
          return true;
        }
      }
      opening = Math.max(0, opening - dt);
      const cut = active.step(dt, v, wind, camera);
      if (dt > 0 || !active.following) sample(dt);
      const connection = active?.connection;
      if (
        connection &&
        dt > 0 &&
        start(connection, current?.id === 'quarters' ? 'lift' : undefined)
      ) {
        active.step(0, v, wind, camera);
        sample();
        return true;
      }
      return cut;
    },
    prepare(draw) {
      active?.prepare?.(draw);
    },
    releaseView: () => release(),
    rebase(project) {
      active?.rebase(project);
    },
    orbit(dx, dy) {
      active?.orbit(dx, dy);
    },
    zoom(delta) {
      active?.zoom(delta);
    },
    reset() {
      for (const item of new Set(instances.values())) item.reset();
      clear();
      lastRun = undefined;
    },
  };
  return action;
}

export function activitySound(select: () => VehicleSound): VehicleSound {
  return {
    kind: 'plugin',
    get distanceM() {
      return select().distanceM;
    },
    get sheltered() {
      return select().sheltered ?? false;
    },
    connect(bus) {
      let source = select();
      let output = source.connect(bus);
      return {
        update(paused) {
          const next = select();
          if (next !== source) {
            output.dispose();
            source = next;
            output = source.connect(bus);
          }
          output.update(paused);
        },
        dispose() {
          output.dispose();
        },
      };
    },
  };
}
