import type { PoolControls } from '@/gameplay/water-sports';
import type { poolMotion } from './swim-motion';

export function poolControls(
  motion: ReturnType<typeof poolMotion>,
  { x, z }: { x: number; z: number },
  lounger = false,
): PoolControls {
  const swimming = motion.place === 'swim';
  return {
    swimming,
    rim: swimming && Math.min(3.8 - Math.abs(x), z + 9, 6 - z) < 0.31,
    ...(lounger && { lounger }),
  };
}
