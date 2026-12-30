const yaw = 0.24;
export const at = (u: number, y: number, x = 0) =>
  [
    832 + u * Math.cos(yaw) - x * Math.sin(yaw),
    799.2 + y,
    -85 + u * Math.sin(yaw) + x * Math.cos(yaw),
  ] as const;

export const gear = [at(-2.91, -5.73, -5), at(-2.91, -5.73, 5), at(19.18, -5.97)];
