import { ClippingGroup, Plane, Vector3, type Matrix4 } from 'three/webgpu';
import { station } from './plan';

const opening = [
  new Plane(new Vector3(-1, 0, 0), -10.35),
  new Plane(new Vector3(1, 0, 0), -10.35),
  new Plane(new Vector3(0, -1, 0), -0.19),
  new Plane(new Vector3(0, 1, 0), -3.62),
  new Plane(new Vector3(0, 0, -1), 2.56),
  new Plane(new Vector3(0, 0, 1), -station.liftEnd - 0.38),
];

export class CabinHull extends ClippingGroup {
  constructor() {
    super();
    this.enabled = false;
    this.clipIntersection = true;
    this.clipShadows = true;
    this.clippingPlanes = opening.map((plane) => plane.clone());
  }

  openPassage(transform: Matrix4) {
    this.enabled = true;
    for (const [i, plane] of opening.entries())
      this.clippingPlanes[i]!.copy(plane).applyMatrix4(transform);
  }
}
