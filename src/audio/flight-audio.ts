import { characterVoice, type VoicePack } from '@/config/character-voices';
import type { VehicleSound } from '@/config/vehicle-audio';
import type { AircraftActionSound } from '@/gameplay/aircraft-action';
import type { RhythmView } from '@/gameplay/challenges/rhythm';
import { createAirdropSound } from './airdrop';
import { createLaunchSound } from './launch';
import { listenerMix } from './listener-mix';
import { createRhythmSound } from './rhythm-sound';
import type { SoundscapeLike } from '@engine/core/viewport-controls';
import type {
  AircraftId,
  CameraMode,
  FlightAudioHandle,
  FlightTelemetry,
  RadioStationId,
  RadioStatus,
} from '@/contracts';
import { createCabinRadio, type CabinRadioController } from './cabin-radio';
import {
  createAudioGraph,
  disposeAudioGraph,
  prepareEngineAudio,
  MASTER_VOLUME,
  PARAM_UPDATE_INTERVAL_SEC,
  updateAudioGraphParams,
  type AudioGraph,
} from './engine-synth';

import { playThunderBurst, SPEED_OF_SOUND_MPS } from './thunder';
import { createStudio } from './studio';
export type { CabinRadioController };

export interface FlightAudioController extends FlightAudioHandle {
  readonly muted: boolean;
  setRadioStation(id: RadioStationId): void;
  setEffectsVolume(value: number): void;
  setReactionVolume(value: number): void;
  setRadioVolume(volume: number): void;
  getRadioState(): RadioStatus;
  toggleMute(): Promise<boolean>;
  subscribe(listener: () => void): () => void;
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

export function createFlightAudio(
  reactionVoice: () => VoicePack = characterVoice,
): FlightAudioController {
  let prepared = prepareEngineAudio();
  let graph: AudioGraph | null = null;
  let airdrop: ReturnType<typeof createAirdropSound> | undefined;
  let launch: ReturnType<typeof createLaunchSound> | undefined;
  let rhythm: ReturnType<typeof createRhythmSound> | undefined;
  let vehicle: { sound: VehicleSound; voice: ReturnType<VehicleSound['connect']> } | undefined;
  let _muted = false;
  let effectsVolume = 0.68;
  let reactions = 0.72;

  let paused = false;
  let sheltered = false;
  let mixTarget = -1;
  function updateMix() {
    if (!graph || disposed) return;
    const station = radio.getRadioState();
    const duck = station.state === 'playing' ? 1 - station.volume * 0.93 : 1;
    const goal = _muted ? 0 : MASTER_VOLUME * effectsVolume * duck * (paused ? 0.24 : 1);
    if (goal === mixTarget) return;
    mixTarget = goal;
    const gain = graph.masterGain.gain;
    const now = graph.ctx.currentTime;
    gain.cancelScheduledValues(now);
    gain.setTargetAtTime(goal, now, goal === 0 ? 0.032 : 0.128);
  }
  function setEffectsVolume(value: number) {
    if (Number.isFinite(value)) effectsVolume = clamp(value, 0, 1);
    if (!effectsVolume) rhythm?.pause();
    updateMix();
  }
  let _unlocked = false;
  let disposed = false;
  let lastUpdate = -1;
  let lastAircraft: AircraftId | null = null;
  let stallPhase = 0;

  const listeners = new Set<() => void>();
  const pending: { delay: number; proximity: number; pan: number }[] = [];
  const clearThunder = () => {
    pending.length = 0;
  };

  function emit(): void {
    updateMix();
    for (const listener of listeners) {
      listener();
    }
  }

  const radio = createCabinRadio(
    () => _muted,
    emit,
    () => {
      const bus = ensureGraph();
      return bus ? createStudio(bus.ctx, bus.output, bus.pinkBuffer) : null;
    },
  );

  function ensureGraph(): AudioGraph | null {
    if (disposed) return null;
    if (graph) return graph;
    graph = createAudioGraph(prepared ?? prepareEngineAudio());
    prepared = null;
    return graph;
  }

  async function unlockInternal(): Promise<boolean> {
    if (disposed) return false;
    const g = ensureGraph();
    if (!g) return false;
    try {
      await g.ctx.resume();
      if (disposed) return false;
      const wasUnlocked = _unlocked;
      _unlocked = g.ctx.state === 'running';
      if (_unlocked && !wasUnlocked) {
        setEffectsVolume(effectsVolume);
        emit();
      }
      return _unlocked;
    } catch {
      return false;
    }
  }

  function unlock(): void {
    void unlockInternal();
  }

  function setMuted(muted: boolean): void {
    if (disposed || _muted === muted) return;
    _muted = muted;

    if (!muted) unlock();
    else clearThunder();
    if (muted) {
      vehicle?.voice.update(true);
      rhythm?.pause();
    }
    radio.syncMuteAndPlayback(_muted);
    emit();
  }

  async function toggleMute(): Promise<boolean> {
    if (disposed) return true;
    if (_muted && !(await unlockInternal())) return _muted;
    setMuted(!_muted);
    return _muted;
  }

  function triggerThunder(distanceMeters = 1200, pan = 0) {
    if (disposed || _muted || sheltered || !graph || graph.ctx.state !== 'running') return;
    const distance = clamp(distanceMeters, 180, 5000);
    pending.push({
      delay: distance / SPEED_OF_SOUND_MPS,
      proximity: 1 / (1 + (distance / 2400) ** 2),
      pan,
    });
  }

  function update(
    dt: number,
    telemetry: FlightTelemetry,
    cameraMode: CameraMode,
    rainIntensity: number,
    aircraft: AircraftId | null,
    front: number,
    selectedFlaps: number,
    action?: AircraftActionSound,
    view?: RhythmView,
    timeScale = 1,
  ): void {
    if (disposed || !graph) return;
    const silent = _muted || graph.ctx.state !== 'running';
    if (view) {
      rhythm ??= createRhythmSound(graph);
      rhythm.update(view, silent || !effectsVolume || dt === 0, timeScale);
    } else if (rhythm) {
      rhythm.dispose();
      rhythm = undefined;
    }
    if (silent) return;

    const indoors = action?.kind === 'plugin' && action.sheltered === true;
    if (sheltered !== indoors) {
      sheltered = indoors;
      if (sheltered) clearThunder();
      graph.flightBus.gain.setTargetAtTime(sheltered ? 0 : 1, graph.ctx.currentTime, 0.035);
    }
    const proximity = action ? 1 / Math.hypot(1, Math.max(0, action.distanceM - 66) / 106) : 1;
    const mix = listenerMix(aircraft, cameraMode, telemetry, rainIntensity, front, proximity);
    if (vehicle && vehicle.sound !== action) {
      vehicle.voice.dispose();
      vehicle = undefined;
    }
    if (action?.kind === 'plugin') {
      const { ctx, compressor, pinkBuffer, brownBuffer, whiteBuffer } = graph;
      vehicle ??= {
        sound: action,
        voice: action.connect({
          ctx,
          output: compressor,
          reactionVolume: () => reactions,
          reactionVoice,
          pinkBuffer,
          brownBuffer,
          whiteBuffer,
        }),
      };
      vehicle.voice.update(dt === 0);
    }
    if (action?.kind === 'airdrop') {
      airdrop ??= createAirdropSound(graph);
      airdrop.update(action, mix.cabin, dt === 0);
    } else if (airdrop) {
      airdrop.dispose();
      airdrop = undefined;
    }
    if (action?.kind === 'launch') {
      launch ??= createLaunchSound(graph);
      launch.update(action, mix.cabin, dt === 0);
    } else if (launch) {
      launch.dispose();
      launch = undefined;
    }
    for (let i = pending.length - 1; i >= 0; i--) {
      const sound = pending[i]!;
      sound.delay -= dt;
      if (sound.delay <= 0) {
        playThunderBurst(graph, sound.proximity, sound.pan, mix.cabin);
        pending.splice(i, 1);
      }
    }
    stallPhase += Math.max(0, dt) * 4.5;
    const now = graph.ctx.currentTime;
    if (aircraft === lastAircraft && now - lastUpdate < PARAM_UPDATE_INTERVAL_SEC) return;
    lastAircraft = aircraft;
    lastUpdate = now;
    if (paused !== (dt === 0)) {
      paused = dt === 0;
      updateMix();
    }
    updateAudioGraphParams(graph, telemetry, mix, stallPhase, selectedFlaps);
  }

  function subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }

  function dispose(): void {
    if (disposed) return;
    disposed = true;
    vehicle?.voice.dispose();
    vehicle = undefined;
    rhythm?.dispose();
    rhythm = undefined;
    clearThunder();
    listeners.clear();
    radio.dispose();
    if (prepared) {
      void prepared.ctx.close().catch(() => {});
      prepared = null;
    }

    if (graph) {
      airdrop?.dispose();
      launch?.dispose();
      disposeAudioGraph(graph);
      graph = null;
    }
    _unlocked = false;
  }

  const controller: FlightAudioController & SoundscapeLike = {
    get isUnlocked() {
      return _unlocked;
    },
    get muted() {
      return _muted;
    },
    setMuted,
    setEffectsVolume,
    setReactionVolume(value) {
      if (Number.isFinite(value)) reactions = clamp(value, 0, 1);
    },
    toggleMute,
    subscribe,
    unlock,
    triggerThunder,
    clearThunder,
    setRadioStation: radio.setRadioStation,
    setRadioVolume: radio.setRadioVolume,
    getRadioState: radio.getRadioState,
    update,
    dispose,
  };

  return controller;
}
