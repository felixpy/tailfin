export const fans = 3;
export const orbit = 555;
export const sector = (2 * Math.PI) / fans;
export const rotorRadius = 150;
export const fanAngle = (index: number) => sector * index;
