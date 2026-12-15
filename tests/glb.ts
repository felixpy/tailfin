export function glbMetadata(raw: Buffer) {
  return JSON.parse(raw.toString('utf8', 20, 20 + raw.readUInt32LE(12))) as {
    nodes: { name?: string; translation?: number[]; extras?: Record<string, unknown> }[];
    extensionsUsed: string[];
    buffers: { uri?: string }[];
  };
}
