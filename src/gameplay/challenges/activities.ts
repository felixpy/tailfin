import type { AircraftActionStatus } from '../aircraft-action';
import { swimLegM, type Stroke } from '../water-sports';
import type { Move, Opportunity } from './catalog';
import type { Score } from './score';
import { trampolineMarks } from './trampoline';
import { airLine } from './air';

export type Judge = (
  score: Score,
  state: AircraftActionStatus,
  dt: number,
) => Opportunity | undefined;

function swingLine(): Judge {
  let lastAngle: number | undefined,
    pass = 0,
    tucked = false,
    standing = false,
    verdict = 0;
  return (score, { swingArc, rhythm }) => {
    if (rhythm) {
      const hit = rhythm.last;
      if (!hit || hit.id <= verdict) return;
      verdict = hit.id;
      if (hit.trick === 'standBar') standing = hit.grade !== 'miss';
      if (hit.trick === 'catchBar') {
        if (standing && hit.grade !== 'miss') score.award('pump', 180, Infinity);
        standing = false;
      }
      return;
    }
    if (!swingArc) return;
    const arc = swingArc;
    if (lastAngle !== undefined && lastAngle < 0 !== arc.angle < 0) {
      tucked = arc.trim > 0.48;
      if (tucked) score.award('tuck', 100, Infinity);
    }
    if (arc.pass > pass) {
      if (arc.trim < -0.48) {
        score.award('extend', 100, Infinity);
        if (tucked) score.award('pump', 180, Infinity);
      }
      pass = arc.pass;
      tucked = false;
    }
    lastAngle = arc.angle;
    return (arc.pass % 2 === 0 ? arc.angle < 0 : arc.angle >= 0) ? 'tuck' : 'extend';
  };
}

const trampoline: Judge = (score, { trampoline: t, phase }) => {
  if (!t) return;
  for (const [move, count, points] of trampolineMarks(t)) {
    score.award(move, points, count, false, count - score.count(move));
  }
  if (t.figure || phase === 'settling' || phase === 'net' || phase === 'complete') return;
  if (
    score.count('kick') &&
    score.count('flip') + score.count('twist') + score.count('pose') + score.count('stride')
  )
    return 'settle';
  if (phase === 'fall' || phase === 'rebound') return 'trick';
  return;
};

function swimLine(): Judge {
  let mark = 0,
    leg = 0,
    style: Stroke | undefined,
    submerged = false;
  return (score, { travelM = 0, pool, depthM = 0, stroke }) => {
    const delta = Math.max(0, travelM - mark);
    mark = travelM;
    if (!pool?.swimming || !stroke) {
      leg = 0;
      submerged = false;
      return 'swim';
    }
    if (style !== stroke) leg = 0;
    style = stroke;
    leg += delta;
    if (leg >= swimLegM) {
      score.award(stroke, 100, 1);
      leg %= swimLegM;
    }
    if (depthM >= 1.1) submerged = true;
    if (submerged && depthM <= 0.25) {
      score.award('resurface', 90);
      submerged = false;
    }
    if (submerged) return 'rise';
    if (!score.count(stroke)) return 'swim';
    if (!score.count('crawl') || !score.count('breast') || !score.count('butterfly'))
      return 'stroke';
    if (!score.count('resurface')) return 'submerge';
    return;
  };
}

const platform: Judge = (score, { diveScore, divePoints, diveStage, trimDeg, phase }) => {
  if (diveScore !== undefined) {
    score.award('entry', diveScore);
    if (divePoints && divePoints > diveScore) score.award('difficulty', divePoints - diveScore);
  }
  if (diveStage === 'hold' || diveStage === 'release') return diveStage;
  if (phase === 'ready') return 'form';
  if (trimDeg !== undefined)
    return Math.abs(trimDeg) <= 3 ? 'line' : trimDeg > 0 ? 'trimUp' : 'trimDown';
  return;
};

function tour(): Judge {
  let stop: Move | undefined,
    seconds = 0;
  return (score, state, dt) => {
    const { phase, activeView, overlook, travelM = 0, habitat } = state;
    const observe = (view: Move | undefined) => {
      if (view !== stop) seconds = 0;
      stop = view;
      seconds += dt;
      if (view && seconds >= 1.25) score.award(view, 100);
    };
    if (score.activity === 'elevator') {
      if (phase === 'docked') score.award('dock', 150);
      if (phase !== 'ascending' && phase !== 'descending') return;
      observe(
        activeView === 1
          ? 'port'
          : activeView === 2
            ? 'display'
            : activeView === 3
              ? 'vista'
              : undefined,
      );
      return (['vista', 'display', 'port'] as const).find(
        (view) => !score.count(view) && view !== stop,
      );
    }
    if (score.activity === 'promenade') {
      if (travelM >= 8 * (score.count('walk') + 1)) score.award('walk', 50, 4);
      observe(overlook);
      if (!overlook && score.count('walk') < 2) return 'walk';
      if (!overlook && !score.mastered) return 'lookout';
      return;
    }
    if (state.atWindow) score.award('window', 50);
    if (habitat?.scope) score.award('scope', 120);
    if (habitat?.place === 'gallery' || habitat?.place === 'lift') score.award('gallery', 100);
    if (!habitat || habitat.floors || habitat.closing) return;
    if (!score.count('scope')) return state.atWindow ? 'scope' : 'window';
    if (!score.count('gallery')) return habitat.scope ? 'lower' : 'gallery';
    return;
  };
}

export function judgeFor(id: Score['activity']): Judge {
  switch (id) {
    case 'wingsuit':
    case 'skydive':
      return airLine();
    case 'swing':
      return swingLine();
    case 'bungee':
      return trampoline;
    case 'pool':
      return swimLine();
    case 'dive':
      return platform;
    case 'quarters':
    case 'promenade':
    case 'elevator':
      return tour();
  }
}
