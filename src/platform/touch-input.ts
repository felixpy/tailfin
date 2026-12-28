export interface TouchFlightState {
  roll: number;
  pitch: number;
  throttle: number;
}

class TouchFlightInput {
  private state: TouchFlightState = { roll: 0, pitch: 0, throttle: 0 };

  set(next: Partial<TouchFlightState>) {
    this.state = { ...this.state, ...next };
  }

  sample(): TouchFlightState {
    return this.state;
  }

  reset() {
    this.state = { roll: 0, pitch: 0, throttle: 0 };
  }
}

export const touchFlightInput = new TouchFlightInput();
export const isTouchDevice = () =>
  typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
