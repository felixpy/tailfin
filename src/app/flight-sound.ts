import type { ViewportControlStore } from '@engine/core/viewport-controls';
import type { ThreeWebGPUContext } from '@engine/three/ThreeWebGPUViewport';
import * as THREE from 'three/webgpu';
import { characterVoice } from '@/config/character-voices';
import type { Profile } from '@/gameplay/aircraft-action';
import { characterFor } from '@/gameplay/characters';
import { createFlightAudio } from '@/audio/flight-audio';
import type { FlightSettings, FlightEvents } from '@/contracts';
import type { SceneDirectorState } from './scene-director';

export function connectFlightSound(
  { disposables, camera }: ThreeWebGPUContext,
  viewportControls: ViewportControlStore,
  params: FlightSettings,
  getProfile: () => Profile,
  callbacks?: FlightEvents,
) {
  const audio = createFlightAudio(() => {
    const { voiceId, characterId } = getProfile();
    return characterVoice(voiceId ?? characterFor(characterId).voiceId);
  });
  disposables.add(() => audio.dispose());
  disposables.add(viewportControls.registerSoundscape(audio));
  audio.setEffectsVolume(params.effectsVolume);
  audio.setReactionVolume(params.reactionVolume);
  disposables.add(
    audio.subscribe(() => {
      callbacks?.onAudioMuteChange?.(audio.muted);
      callbacks?.onRadioState?.(audio.getRadioState());
    }),
  );
  callbacks?.onAudioMuteChange?.(audio.muted);

  const tryUnlockAudio = (event?: Event) => {
    const target = event?.target;
    if (
      target instanceof HTMLElement &&
      (target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT' ||
        target.isContentEditable)
    ) {
      return;
    }
    if (!audio.muted && !audio.isUnlocked) audio.unlock();
  };
  disposables.listen(window, 'pointerdown', tryUnlockAudio, { passive: true });
  disposables.listen(window, 'keydown', tryUnlockAudio, { passive: true });
  const setEffectsVolume = (value: number) => {
    const effectsVolume = THREE.MathUtils.clamp(value, 0, 1);
    params.effectsVolume = effectsVolume;
    audio.setEffectsVolume(effectsVolume);
    callbacks?.onParamsSync?.({ effectsVolume });
  };
  const setReactionVolume = (value: number) => {
    if (!Number.isFinite(value)) return;
    const reactionVolume = THREE.MathUtils.clamp(value, 0, 1);
    params.reactionVolume = reactionVolume;
    audio.setReactionVolume(reactionVolume);
    callbacks?.onParamsSync?.({ reactionVolume });
  };
  let strikes = 0;
  const ear = new THREE.Vector3(),
    right = new THREE.Vector3();
  function thunder(
    strike: number,
    at: THREE.Vector3,
    state: SceneDirectorState,
    listener: THREE.Vector3,
  ) {
    if (
      !state.weatherFxVisible ||
      !(params.weather === 'thunderstorm' || params.weather === 'imc-storm')
    )
      audio.clearThunder();
    if (strike !== strikes) {
      const pan = ear
        .subVectors(at, camera.position)
        .normalize()
        .dot(right.set(1, 0, 0).applyQuaternion(camera.quaternion));
      audio.triggerThunder(at.distanceTo(listener), pan);
      strikes = strike;
    }
  }
  function tune(state: SceneDirectorState) {
    if (params.radioStation !== state.currentRadioStation) {
      state.currentRadioStation = params.radioStation;
      audio.setRadioStation?.(state.currentRadioStation);
    }
    if (Math.abs(params.radioVolume - state.currentRadioVolume) > 0.005) {
      state.currentRadioVolume = THREE.MathUtils.clamp(params.radioVolume, 0, 1);
      audio.setRadioVolume?.(state.currentRadioVolume);
    }
  }
  function initialize(state: SceneDirectorState) {
    audio.setRadioVolume?.(state.currentRadioVolume);
    if (state.currentRadioStation !== 'off') audio.setRadioStation?.(state.currentRadioStation);
  }
  return { audio, setEffectsVolume, setReactionVolume, thunder, tune, initialize };
}
