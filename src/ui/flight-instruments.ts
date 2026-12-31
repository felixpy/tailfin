import type { FlightProfile } from '@/config/flight-profiles';
import { KT_TO_MPS, METERS_TO_FEET, MPS_TO_FPM } from '@/config/units';
import { formatAltitudeLevelMeters } from '@/navigation/region-presets';

type FormatNumber = (value: number) => string;

export function elapsedSeconds(seconds: number, number: FormatNumber) {
  return number(Math.round(seconds * 10) / 10) + ' s';
}

export function jumpSpeed(mps: number, number: FormatNumber) {
  return number(Math.round(mps * 3.6)) + ' km/h';
}

export function flightInstruments(profile: FlightProfile, number: FormatNumber) {
  const speed = profile.instruments?.speed ?? 'kt';
  const altitude = profile.instruments?.altitude ?? 'm';
  const vertical = profile.instruments?.verticalSpeed ?? 'fpm';
  const speedFactor = { kt: 1, 'km/h': 1.852, 'm/s': KT_TO_MPS, 'km/s': KT_TO_MPS / 1000 };
  function reading(value: number, unit: string, precision = 1) {
    return number(Math.round(value * precision) / precision || 0) + ' ' + unit;
  }
  function height(m: number) {
    if (altitude === 'km') return reading(m / 1000, altitude, 1000);
    return reading(altitude === 'ft' ? m * METERS_TO_FEET : m, altitude);
  }
  function level(m: number) {
    if (profile.model !== 'fixed-wing' || altitude === 'ft') return null;
    return formatAltitudeLevelMeters(m, number);
  }
  return {
    speedLabel: profile.model === 'fixed-wing' ? 'TAS' : 'SPD',
    speedTitle:
      profile.model === 'fixed-wing' ? ('flight.speed' as const) : ('flight.velocity' as const),
    speed: (kt: number) => reading(kt * speedFactor[speed], speed, speed === 'km/s' ? 1000 : 1),
    altitude: height,
    verticalSpeed: (fpm: number) =>
      vertical === 'fpm' ? reading(fpm, vertical, 0.1) : reading(fpm / MPS_TO_FPM, vertical, 10),
    level,
    selection(m: number) {
      const reference = level(m);
      return reference ? height(m) + '   ·   ' + reference : height(m);
    },
  };
}
