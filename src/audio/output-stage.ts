export function peakCurve() {
  const knee = 0.64,
    span = 0.16;
  const curve = new Float32Array(4097);
  for (let i = 0; i < curve.length; i++) {
    const x = (2 * i) / (curve.length - 1) - 1;
    const excess = Math.abs(x) - knee;
    curve[i] = excess <= 0 ? x : Math.sign(x) * (knee + span * Math.tanh(excess / span));
  }
  return curve;
}

export function outputStage(ctx: AudioContext) {
  const output = ctx.createDynamicsCompressor();
  output.threshold.value = -4;
  output.knee.value = 4;
  output.ratio.value = 18;
  output.attack.value = 0.003;
  output.release.value = 0.16;
  const ceiling = ctx.createWaveShaper();
  ceiling.curve = peakCurve();
  ceiling.oversample = '2x';
  output.connect(ceiling).connect(ctx.destination);
  return { output, ceiling };
}
