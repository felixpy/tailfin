import type { Group } from 'three/webgpu';

export function parseGlb(
  raw: Buffer,
  externalResourceFunction?: (uri: string) => Promise<Buffer>,
): Promise<Group>;
