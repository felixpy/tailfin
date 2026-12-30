export const parkActivities = [
  'wingsuit',
  'skydive',
  'swing',
  'bungee',
  'pool',
  'dive',
  'promenade',
  'quarters',
  'elevator',
] as const;
export type ParkActivity = (typeof parkActivities)[number];
export function isParkActivity(id?: string): id is ParkActivity {
  return parkActivities.some((key) => key === id);
}

export const moves = [
  'perfect',
  'good',
  'miss',
  'carve',
  'switchback',
  'roll',
  'pullout',
  'manual',
  'precision',
  'canopyTurn',
  'brake',
  'speed',
  'tuck',
  'extend',
  'pump',
  'rebound',
  'flip',
  'twist',
  'pose',
  'stride',
  'wallStep',
  'kick',
  'landing',
  'crawl',
  'breast',
  'butterfly',
  'resurface',
  'entry',
  'difficulty',
  'walk',
  'panorama',
  'lounge',
  'cloudDeck',
  'tea',
  'window',
  'scope',
  'gallery',
  'display',
  'vista',
  'port',
  'dock',
] as const;
export type Move = (typeof moves)[number];
export type Opportunity =
  | 'turn'
  | 'bankLeft'
  | 'bankRight'
  | 'dive'
  | 'recover'
  | 'roll'
  | 'open'
  | 'canopy'
  | 'brake'
  | 'tuck'
  | 'extend'
  | 'trick'
  | 'settle'
  | 'wall'
  | 'swim'
  | 'stroke'
  | 'submerge'
  | 'rise'
  | 'line'
  | 'trimUp'
  | 'trimDown'
  | 'form'
  | 'hold'
  | 'release'
  | 'walk'
  | 'lookout'
  | 'window'
  | 'scope'
  | 'gallery'
  | 'lower'
  | 'vista'
  | 'display'
  | 'port';

export type Breakdown = Partial<Record<Move, { count: number; points: number }>>;

export interface RunStats {
  readonly activity: ParkActivity;
  readonly score: number;
  readonly moves: Breakdown;
  readonly seconds: number;
  readonly distanceM: number;
  readonly topSpeedMps: number;
  readonly bestChain: number;
  readonly mastered: boolean;
}

export interface RunResult extends RunStats {
  readonly end: 'complete' | 'early';
}

export interface SkillEvent {
  readonly at: number;
  readonly move: Move;
  readonly points: number;
  readonly chain: number;
}

export interface RunView extends RunStats {
  readonly chain?: number;
  readonly trickAward?: { readonly id: number; readonly points: number };
  readonly started: boolean;
  readonly finished: boolean;
  readonly hint: Opportunity | undefined;
  readonly event: SkillEvent | undefined;
}

export interface AirMotion {
  readonly yaw: number;
  readonly pitch: number;
  readonly brake: number;
  readonly rolls: number;
  readonly rolling: boolean;
  readonly canRoll: boolean;
  readonly manualM?: number;
}

export function mastery(id: ParkActivity, m: Breakdown) {
  switch (id) {
    case 'wingsuit':
      return !!(m.switchback && m.pullout);
    case 'skydive':
      return !!(m.roll && (m.manual || m.precision));
    case 'swing':
      return !!m.pump;
    case 'bungee':
      return !!(m.kick && (m.flip || m.twist || m.pose || m.stride));
    case 'pool':
      return !!(m.crawl && m.breast && m.butterfly);
    case 'dive':
      return (m.entry?.points ?? 0) >= 85;
    case 'promenade':
      return (
        (m.walk?.count ?? 0) >= 2 &&
        [m.panorama, m.lounge, m.cloudDeck, m.tea].filter(Boolean).length >= 2
      );
    case 'quarters':
      return !!(m.scope && m.gallery);
    case 'elevator':
      return !!(m.port && m.display && m.vista && m.dock);
  }
}
