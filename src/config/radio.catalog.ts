export type MusicProgram = 'first-light' | 'salt-air' | 'nocturne' | 'driftwood';
export type RadioStationId =
  | MusicProgram
  | 'off'
  | 'swiss-jazz'
  | 'swiss-classic'
  | 'paradise-mellow'
  | 'paradise-world'
  | 'radio-paradise';

export type RadioPlaybackState = 'off' | 'connecting' | 'playing' | 'error';

export interface RadioStationSpec {
  readonly id: RadioStationId;
  readonly label: string;
  readonly callsign: string;
  readonly freqMhz: string;
  readonly genre: string;
  readonly streamUrl: string | null;
  readonly program?: MusicProgram;
}

export interface RadioStatus {
  readonly stationId: RadioStationId;
  readonly volume: number;
  readonly state: RadioPlaybackState;
}

export const RADIO_STATIONS: readonly [RadioStationSpec, ...RadioStationSpec[]] = [
  {
    id: 'off',
    label: 'Radio Off',
    callsign: 'STBY',
    freqMhz: '121.50',
    genre: 'Standby',
    streamUrl: null,
  },
  {
    id: 'first-light',
    label: 'First Light',
    callsign: 'DAWN',
    freqMhz: '122.10',
    genre: 'Grand piano & strings',
    streamUrl: null,
    program: 'first-light',
  },
  {
    id: 'salt-air',
    label: 'Salt Air',
    callsign: 'TIDE',
    freqMhz: '125.25',
    genre: 'Coastal downtempo',
    streamUrl: null,
    program: 'salt-air',
  },
  {
    id: 'nocturne',
    label: 'Nocturne',
    callsign: 'LUNA',
    freqMhz: '129.45',
    genre: 'Ambient & chamber piano',
    streamUrl: null,
    program: 'nocturne',
  },
  {
    id: 'driftwood',
    label: 'Driftwood',
    callsign: 'COVE',
    freqMhz: '121.85',
    genre: 'Fingerstyle guitar',
    streamUrl: null,
    program: 'driftwood',
  },
  {
    id: 'swiss-jazz',
    label: 'Radio Swiss Jazz',
    callsign: 'JAZZ',
    freqMhz: '118.75',
    genre: 'Alps Jazz',
    streamUrl: 'https://stream.srg-ssr.ch/m/rsj/mp3_128',
  },
  {
    id: 'swiss-classic',
    label: 'Radio Swiss Classic',
    callsign: 'CLSC',
    freqMhz: '124.40',
    genre: 'Classical',
    streamUrl: 'https://stream.srg-ssr.ch/srgssr/rsc_de/mp3/128',
  },
  {
    id: 'paradise-mellow',
    label: 'Mellow Mix',
    callsign: 'SLOW',
    freqMhz: '127.15',
    genre: 'Radio Paradise · Acoustic',
    streamUrl: 'https://stream.radioparadise.com/mellow-128',
  },
  {
    id: 'paradise-world',
    label: 'Global Mix',
    callsign: 'GLOB',
    freqMhz: '131.60',
    genre: 'Radio Paradise · World',
    streamUrl: 'https://stream.radioparadise.com/world-128',
  },
  {
    id: 'radio-paradise',
    label: 'Radio Paradise',
    callsign: 'PRDS',
    freqMhz: '133.90',
    genre: 'Eclectic',
    streamUrl: 'https://stream.radioparadise.com/aac-128',
  },
] as const;

export function getRadioStation(id: RadioStationId): RadioStationSpec {
  for (const station of RADIO_STATIONS) {
    if (station.id === id) return station;
  }
  return RADIO_STATIONS[0];
}
