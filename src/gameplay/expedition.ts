import type { Direction } from '@/config/flight-controls';

export type Viewpoint = 'first' | 'third';
export type CharacterCommand =
  | 'light'
  | 'perspective'
  | 'technique'
  | 'trickLeft'
  | 'absorb'
  | 'back'
  | Direction;
export type CharacterButton = (command: CharacterCommand, pressed: boolean) => boolean;
export interface HabitatStatus {
  readonly place: 'room' | 'gallery' | 'lift';
  readonly interaction?: 'scope' | 'lift';
  readonly x: number;
  readonly z: number;
  readonly heading: number;
  readonly scope?: number;
  readonly floor?: string;
  readonly floors?: readonly string[];
  readonly closing?: number;
}
