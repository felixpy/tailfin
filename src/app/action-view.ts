import type { AircraftAction, Airframe } from '@/aircraft/runtime';
import type { FlightSettings } from '@/contracts';
import type { Direction } from '@/config/flight-controls';
import type { AircraftActionControls } from '@/gameplay/aircraft-action';
import { preferences } from '@/platform/storage/preferences';
import { decodeProfile, type Profile, type Outfit } from '@/gameplay/wardrobe';
import { supportsActionCamera } from '@/config/fleet.catalog';

export function createWardrobe() {
  let profile = preferences.profile.read();
  function setProfile(value: Profile) {
    profile = decodeProfile(value);
    return preferences.profile.write(profile);
  }
  return {
    getProfile: () => profile,
    setProfile,
    getOutfit: () => profile.outfit,
    setOutfit(next: Outfit) {
      return setProfile({ ...profile, outfit: { ...profile.outfit, ...next } });
    },
  };
}

export function createActionView(
  params: FlightSettings,
  fleet: { readonly action: AircraftAction | undefined; readonly feed?: Airframe['feed'] },
  inCommand: () => boolean,
  paused: () => boolean,
  onCut: () => void,
  takeControls?: () => void,
) {
  let menu: (() => void) | undefined;
  function onExperienceMenu(listener: () => void) {
    menu = listener;
    return () => {
      if (menu === listener) menu = undefined;
    };
  }
  function showExperienceMenu() {
    if (!menu || !fleet.action?.status().experiences?.length || !inCommand()) return false;
    menu();
    return true;
  }
  function startExperience(id: string) {
    if (!inCommand() || !fleet.action?.startExperience?.(id)) return false;
    onCut();
    return true;
  }
  function selectExperienceView(id: number) {
    const action = fleet.action;
    if (!inCommand() || !action?.following || !action.selectView?.(id)) return false;
    if (action.status().phase !== 'monitor') onCut();
    return true;
  }
  function onExperienceView(id?: number) {
    const action = fleet.action;
    if (!action?.following || !action.selectView) return false;
    const { views, activeView } = action.status();
    if (!views?.length) return !!action.pilot?.button;
    const next = views[(views.findIndex((v) => v.id === activeView) + 1) % views.length];
    if (id !== undefined || next) selectExperienceView(id ?? next!.id);
    return true;
  }
  function triggerAircraftAction() {
    if (!inCommand()) return false;
    if (!fleet.action?.following && showExperienceMenu()) return true;
    const follow = params.actionCamera && params.autopilot && supportsActionCamera(params.aircraft);
    const action = fleet.action;
    if (!action) return false;
    const atBridge = action.following && action.status().phase === 'bridge';
    const triggered = action.trigger(follow);
    if (triggered && atBridge && !action.following) takeControls?.();
    return triggered;
  }
  const selectActionOption: AircraftActionControls['selectActionOption'] = (axis, index) => {
    if (!inCommand() || !fleet.action?.following) return false;
    return fleet.action.choose?.(axis, index) ?? false;
  };
  function releaseView() {
    if (!fleet.action?.following) return;
    fleet.action.releaseView();
    onCut();
  }
  function inspect(apply: (action: AircraftAction) => void) {
    const action = fleet.action;
    if (!action?.following) return false;
    if (!paused() && !action.pilot && !action.manualView) {
      releaseView();
      return false;
    }
    apply(action);
    return true;
  }
  return {
    showExperienceMenu,
    controls: {
      triggerAircraftAction,
      characterButton: ((key, pressed) =>
        inCommand() && !paused() && !!fleet.action?.pilot?.button?.(key, pressed)) as NonNullable<
        AircraftActionControls['characterButton']
      >,
      selectActionOption,
      startExperience,
      endExperience: releaseView,
      onExperienceMenu,
      chooseDestination: (id: string) =>
        inCommand() && !!fleet.action?.following && !!fleet.action.chooseDestination?.(id),
      selectExperienceView,
      getAircraftAction: () => fleet.action?.status() ?? null,
    },
    triggerAircraftAction,
    selectActionOption,
    releaseView,
    inputs: {
      getChannelSelector: () =>
        inCommand() && !fleet.action?.following ? fleet.feed?.cycle : undefined,
      onActivityBack: () => {
        const destination = fleet.action?.status().returnExperience;
        return destination ? startExperience(destination) : showExperienceMenu();
      },
      onMenuDirection(direction: Direction) {
        const action = fleet.action;
        if (!action?.following || !inCommand()) return false;
        const status = action.status();
        if (status.destinations?.length) {
          action.choose?.('roll', direction === 'left' || direction === 'up' ? 0 : 1);
          return true;
        }
        if (
          !status.habitat?.floor &&
          !(status.phase === 'monitor' && (direction === 'left' || direction === 'right'))
        )
          return false;
        action.pilot?.button?.(direction, true);
        action.pilot?.button?.(direction, false);
        return true;
      },
      onAircraftAction: triggerAircraftAction,
      onExperienceView,
      getActionClimbM: () => fleet.action?.climbM ?? 0,
      onActionDrag: (dx: number, dy: number) => inspect((a) => a.orbit(dx, dy)),
      onActionZoom: (delta: number) => inspect((a) => a.zoom(delta)),
      isActionView: () => !!fleet.action?.following,
      actionPilot: () => fleet.action?.pilot,
      holdingTechnique: () => {
        const r = fleet.action?.status().rhythm;
        return !!r?.held && r.phrase?.notes[r.index]?.kind === 'release';
      },
    },
  };
}
