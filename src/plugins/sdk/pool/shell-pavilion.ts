import type { Shell } from './shell-parts';
import { orbitPorts } from './orbit-ports';
import { orbitTerrace } from './orbit-terrace';
import { orbitGallery } from './orbit-gallery';
import { gallery } from './shell-gallery';
import { orbitalRoof, orbitalReturn } from './orbit-envelope';
import { sconces } from './club-sconce';
import { clubVault } from './club-vault';

export function pavilion(
  b: Shell,
  h: number,
  id = 'sky-gate',
  connected = false,
  returnHall = false,
) {
  if (h > 10) {
    orbitPorts(b);
    orbitGallery(b);
    orbitTerrace(b);
    orbitalRoof(b);
    orbitalReturn(b);
    return;
  }
  clubVault(b, id, connected, returnHall);
  gallery(b, connected);
  sconces(b);
}
