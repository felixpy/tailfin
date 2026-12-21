/** Physical paint colors. The simulator and hangar use the same recipes. */
export interface PaintScheme {
  readonly name: string;
  readonly base: string;
  readonly shadow: string;
  readonly stripe: string;
  readonly trim: string;
  readonly foil: string;
  readonly motif: 'sweep' | 'ribbon' | 'chevron';
}

export const LIVERIES = {
  // A350-1000 image liveries (src/aircraft/models/a350/paint.ts). Colours here only draw the picker swatch;
  // they are sampled from each body atlas by tailfin-contrib/integ/tools/swatch.py.
  airbus: {
    name: 'Airbus House',
    base: '#ffffff',
    shadow: '#04216f',
    stripe: '#0d4790',
    trim: '#5383b3',
    foil: '#000000',
    motif: 'sweep',
  },
  'tailfin-original': {
    name: 'Tailfin Midnight Gold',
    base: '#f5f8f7',
    shadow: '#122a45',
    stripe: '#e0d3c0',
    trim: '#2d4359',
    foil: '#0a1e39',
    motif: 'sweep',
  },
  'cathay-pacific': {
    name: 'Cathay Pacific',
    base: '#fefefe',
    shadow: '#015b60',
    stripe: '#025258',
    trim: '#bcd1d3',
    foil: '#bcd1d3',
    motif: 'sweep',
  },
  delta: {
    name: 'Delta Air Lines',
    base: '#fefffe',
    shadow: '#271b38',
    stripe: '#871830',
    trim: '#464c64',
    foil: '#464c64',
    motif: 'sweep',
  },
  lufthansa: {
    name: 'Lufthansa',
    base: '#ffffff',
    shadow: '#061634',
    stripe: '#06132e',
    trim: '#545f75',
    foil: '#545f75',
    motif: 'sweep',
  },
  'qatar-airways': {
    name: 'Qatar Airways',
    base: '#cfd3d6',
    shadow: '#ffffff',
    stripe: '#691135',
    trim: '#feffff',
    foil: '#823b5b',
    motif: 'sweep',
  },
  'turkish-airlines': {
    name: 'Turkish Airlines',
    base: '#fefdfd',
    shadow: '#cb1031',
    stripe: '#be0c2c',
    trim: '#e193a1',
    foil: '#e193a1',
    motif: 'sweep',
  },
  bourget: {
    name: 'Le Bourget 1989',
    base: '#e7e6e1',
    shadow: '#1a2331',
    stripe: '#8b211d',
    trim: '#ac2a20',
    foil: '#c39647',
    motif: 'ribbon',
  },
  antonov: {
    name: 'Antonov Airlines',
    base: '#184284',
    shadow: '#0d2958',
    stripe: '#245ba1',
    trim: '#f3bc1d',
    foil: '#ffe789',
    motif: 'sweep',
  },
  ash: {
    name: 'Air Mobility',
    base: '#777f87',
    shadow: '#32393f',
    stripe: '#4d575e',
    trim: '#d19a36',
    foil: '#ebc36c',
    motif: 'chevron',
  },
  cobalt: {
    name: 'Cobalt Sprint',
    base: '#16316b',
    shadow: '#101c37',
    stripe: '#156be1',
    trim: '#ff5621',
    foil: '#ffbc57',
    motif: 'sweep',
  },
  midnight: {
    name: 'Midnight Gold',
    base: '#10243e',
    shadow: '#071832',
    stripe: '#234766',
    trim: '#c9672e',
    foil: '#efc082',
    motif: 'sweep',
  },
  glacier: {
    name: 'Glacier',
    base: '#074657',
    shadow: '#082734',
    stripe: '#107f90',
    trim: '#1bc5c0',
    foil: '#aefff2',
    motif: 'ribbon',
  },
  meridian: {
    name: 'Meridian',
    base: '#76172e',
    shadow: '#3a0b23',
    stripe: '#bc183c',
    trim: '#f24439',
    foil: '#ffc49a',
    motif: 'chevron',
  },
} as const satisfies Record<string, PaintScheme>;

export type LiveryId = keyof typeof LIVERIES;

export interface Marking {
  readonly visible: boolean;
  readonly text: string;
}

export interface Insignia {
  readonly airline: Marking;
  readonly github: Marking;
  readonly x: Marking;
}

export interface AircraftFinish extends Insignia {
  readonly livery: LiveryId;
}

export const CREATOR: Insignia = {
  airline: { visible: true, text: 'FELIX YANG' },
  github: { visible: true, text: 'felixpy' },
  x: { visible: true, text: 'gofelixpy' },
};

export const TAILFIN_MARKS: Insignia = {
  airline: { visible: true, text: 'TAILFIN' },
  github: { visible: false, text: CREATOR.github.text },
  x: { visible: false, text: CREATOR.x.text },
};
