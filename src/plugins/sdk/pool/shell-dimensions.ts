import type { VehicleContext } from '../index';

export const waterDatum = -0.072;
export const apertures = [
  [-9.22, -4.96],
  [-4.7, 4.7],
  [4.96, 9.22],
] as const;
export const wingPost = { anchor: -7.119, depth: 0.196, height: 3.91 } as const;
export function wingRake(id: string) {
  return id === 'nadir' ? 0.926 : id === 'corona' ? 0.663 : 1.22;
}
export const sill = 0.108;
export function windowTop(height: number) {
  return height > 10 ? 11.94 : 3.707;
}
export function shellDimensions(ctx: Pick<VehicleContext, 'id'>) {
  return ctx.id === 'selene' ? { height: 14.5, bottom: -5.45 } : { height: 5.3, bottom: -1.45 };
}
