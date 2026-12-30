import { readFileSync } from 'node:fs';

const [, , gait, moco] = process.argv;
if (!gait || !moco)
  throw new Error('Usage: node scripts/measure-walk.mjs subject01_walk1.trc markers_walk.trc');

const degrees = 180 / Math.PI;
const samples = 128;
const difference = (a, b) => a.map((x, i) => x - b[i]);
const range = (a) => Math.max(...a) - Math.min(...a);
const rounded = (v) => Number(v.toFixed(3));

function trial(path, start, end) {
  const lines = readFileSync(path, 'utf8').trim().split(/\r?\n/);
  if (lines[2].trim().split(/\s+/)[4] !== 'mm') throw new Error('Expected TRC data in millimetres');
  const names = lines[3].trim().split(/\s+/).slice(2);
  const data = lines
    .slice(5)
    .filter((l) => l.trim())
    .map((l) =>
      l
        .trimEnd()
        .split('\t')
        .map((value) => (value.trim() ? Number(value) : NaN)),
    );
  const shoulder = names.includes('R.Acromium') ? 'Acromium' : 'Shoulder';
  let i = 1;
  const poses = Array.from({ length: samples }, (_, n) => {
    const t = start + ((end - start) * n) / samples;
    while (i < data.length && data[i][1] < t) i++;
    const a = data[i - 1],
      b = data[i];
    if (!b || !(a[1] <= t && t <= b[1] && a[1] < b[1]))
      throw new Error('Incomplete stride in ' + path);
    const mix = (t - a[1]) / (b[1] - a[1]);
    function marker(name) {
      const offset = 2 + 3 * names.indexOf(name);
      const xyz = [offset, offset + 1, offset + 2].map((j) => a[j] + mix * (b[j] - a[j]));
      if (offset < 2 || !xyz.every(Number.isFinite))
        throw new Error('Missing ' + name + ' at ' + t);
      return xyz;
    }
    const r = marker('R.' + shoulder),
      l = marker('L.' + shoulder),
      e = marker('R.Elbow');
    const w = names.includes('R.Wrist')
      ? marker('R.Wrist')
      : midpoint(marker('R.Wrist.Med'), marker('R.Wrist.Lat'));
    const arm = difference(e, r),
      forearm = difference(w, e);
    const dot = arm.reduce((sum, x, j) => sum + x * forearm[j], 0);
    const cos = dot / (Math.hypot(...arm) * Math.hypot(...forearm));
    if (!Number.isFinite(cos)) throw new Error('Degenerate arm at ' + t);
    return {
      wristMm: w[0] - r[0],
      elbowDeg: degrees * Math.acos(Math.min(1, Math.max(-1, cos))),
      yawDeg: degrees * Math.atan2(r[0] - l[0], r[2] - l[2]),
    };
  });
  return poses;
}

function midpoint(a, b) {
  return a.map((x, i) => (x + b[i]) / 2);
}

const trials = [trial(gait, 0.6233, 1.8567), trial(moco, 0.2705, 1.415)];
function harmonics(key, order) {
  const values = trials[0].map((p, i) => (p[key] + trials[1][i][key]) / 2);
  return order.map((n) =>
    [Math.cos, Math.sin].map((fn) =>
      rounded(
        (2 * values.reduce((sum, v, i) => sum + v * fn((2 * Math.PI * n * i) / samples), 0)) /
          samples,
      ),
    ),
  );
}

console.log(
  JSON.stringify({
    excursions: trials.map((poses) =>
      Object.fromEntries(
        Object.keys(poses[0]).map((key) => [key, rounded(range(poses.map((p) => p[key])))]),
      ),
    ),
    elbowCosSin: harmonics('elbowDeg', [1, 2, 3]),
    yawCosSin: harmonics('yawDeg', [1, 3]),
  }),
);
