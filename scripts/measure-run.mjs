import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const directory = process.argv[2];
if (!directory) throw new Error('Usage: node scripts/measure-run.mjs path/to/HamnerOpt/subject01');

function read(path, fields) {
  const lines = readFileSync(path, 'utf8')
    .split(/endheader\s*/i)[1]
    .trim()
    .split(/\r?\n/);
  const names = lines.shift().split(/\s+/);
  const indices = fields.map((field) => names.indexOf(field));
  if (indices.includes(-1)) throw new Error('Missing columns in ' + path);
  return lines.map((line) => {
    const row = line.trim().split(/\s+/);
    return indices.map((i) => Number(row[i]));
  });
}

const count = 120;
function stride(speed, trial) {
  const run = 'Run_' + speed + '0002';
  const base = join(directory, run, 'Trial_' + trial, run);
  const force = read(base + '_GRF.mot', ['time', 'ground_force_vy']);
  const angles = read(base + '_IK.mot', ['time', 'knee_angle_r', 'elbow_flex_r', 'arm_flex_r']);
  const events = force.filter(([, y], i) => i && y > 30 !== force[i - 1][1] > 30);
  if (events.length !== 2 || events[0][1] <= 30)
    throw new Error('Expected one right stance in ' + base);
  const [[strike], [off]] = events;
  const period = ((force.at(-1)[0] - force[0][0]) * force.length) / (force.length - 1);
  const points = Array.from({ length: count }, (_, i) => {
    let time = strike + (period * i) / count;
    if (time > angles.at(-1)[0]) time -= period;
    const j = angles.findIndex(([t]) => t >= time);
    const low = angles[Math.max(0, j - 1)],
      high = angles[j];
    const fraction = (time - low[0]) / (high[0] - low[0] || 1);
    const sample = (index) => low[index] + (high[index] - low[index]) * fraction;
    return { knee: -sample(1), elbow: sample(2), arm: sample(3) };
  });
  return { period, support: (off - strike) / period, points };
}

const mean = (values) => values.reduce((sum, x) => sum + x, 0) / values.length;
const rounded = (x) => Number(x.toFixed(3));
const strides = [3, 4].map((speed) => [stride(speed, 1), stride(speed, 2)]);
const profile = (pair, key) =>
  pair[0].points.map((_, i) => mean(pair.map(({ points }) => points[i][key])));
const trials = strides.map((pair, i) => {
  const degrees = (key) =>
    profile(pair, key)
      .filter((_, j) => j % 6 === 0)
      .map(Math.round);
  return {
    speed: i + 3,
    period: rounded(mean(pair.map((s) => s.period))),
    support: rounded(mean(pair.map((s) => s.support))),
    knee: degrees('knee'),
    elbow: degrees('elbow'),
  };
});
function curve(key, terms) {
  const y = profile(strides.flat(), key);
  const cosSin = Array.from({ length: terms }, (_, k) =>
    [Math.cos, Math.sin].map((fn) =>
      rounded(2 * mean(y.map((value, i) => value * fn((2 * Math.PI * (k + 1) * i) / count)))),
    ),
  );
  return { centre: rounded(mean(y)), cosSin };
}
console.log(JSON.stringify({ trials, elbow: curve('elbow', 3), arm: curve('arm', 2) }));
