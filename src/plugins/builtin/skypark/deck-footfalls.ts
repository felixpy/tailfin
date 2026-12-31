import { Footfalls } from '@/plugins/sdk/footfalls';

export class DeckFootfalls extends Footfalls {
  private leftUp = false;
  private rightUp = false;
  private readonly strike = { phase: 0, delta: 0, landing: 0 };

  override reset() {
    super.reset();
    this.leftUp = this.rightUp = false;
  }

  track(distance: number, dt: number, left: number, right: number) {
    if (!(dt > 0)) return;
    const hitLeft = this.leftUp && left <= 0.004;
    const hitRight = this.rightUp && right <= 0.004;
    this.leftUp = !hitLeft && (this.leftUp || left > 0.012);
    this.rightUp = !hitRight && (this.rightUp || right > 0.012);
    this.strike.landing = hitLeft ? -1 : hitRight ? 1 : 0;
    this.advance(distance, dt, 'metal', this.strike);
  }
}
