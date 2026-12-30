import { cap } from './nadir-cap';
import { districts } from './nadir-districts';
import { createPromenadeShell } from './promenade-shell';
import { Frame } from './nadir-frame';
import { shipyards } from './nadir-hangars';
import { lights } from './nadir-lights';
import { needle } from './nadir-needle';
import { pavilions } from './nadir-pavilion';
import { spine } from './nadir-spine';
import { sensor } from './nadir-sensor';
import { suspension } from './nadir-suspension';
import { turbines } from './nadir-lift';
import type { ShipContext, Ship } from './spec';

export function buildShip(ctx: ShipContext): Ship {
  const frame = new Frame(ctx);
  cap(frame);
  districts(frame);
  suspension(frame);
  needle(frame, ctx.layout);
  shipyards(frame);
  spine(frame);
  const rooms = pavilions(ctx, frame);
  const telescope = sensor(ctx, frame);
  const exterior = frame.assemble();
  exterior.add(...rooms, telescope.root, createPromenadeShell(ctx));
  const pulse = lights(ctx, frame, exterior);
  const spin = turbines(ctx, frame, exterior);
  return {
    exterior,
    animate(pose) {
      pulse(pose);
      spin(pose);
      telescope.aim(pose);
    },
  };
}
