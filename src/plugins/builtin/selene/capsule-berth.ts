export const freightRail = {
  offset: 930,
  height: -1920,
  centerZ: -5550,
  saddleZ: -290,
  saddleRadius: 581,
  saddleThickness: 18,
  saddleWidth: 186,
} as const;

export const launchSleeve = 13.6;
export const capturePitch = -0.15;
export const sealHeight = 1.84;
export const launchOrigin = [
  -freightRail.offset - freightRail.saddleWidth / 2 + 17,
  freightRail.height - freightRail.saddleRadius - freightRail.saddleThickness / 2 - launchSleeve,
  freightRail.centerZ + freightRail.saddleZ,
] as const;
