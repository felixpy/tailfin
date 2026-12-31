import assert from 'node:assert/strict';

export async function checkFlightTransitions(cdp, snap) {
  const run = (source) => cdp.eval(`{ const s = window.__STAGE__; ${source} }`);
  const advance = (frames, dt = 0.1) =>
    run(`(async () => {
      let last = s.call('getTelemetry');
      let maxPitchStepDeg = 0;
      for (let i = 0; i < ${frames}; i++) {
        await s.stepFrame(${dt});
        const next = s.call('getTelemetry');
        maxPitchStepDeg = Math.max(maxPitchStepDeg, Math.abs(next.pitchDeg - last.pitchDeg));
        last = next;
      }
      const { aircraft, autopilot, isWebGPU } = s.call('getMetrics');
      const { posY, pitchDeg, vsiFpm, altMode } = last;
      return { aircraft, autopilot, isWebGPU, posY, pitchDeg, vsiFpm, altMode, maxPitchStepDeg };
    })()`);
  const hold = async (code, frames, dt) => {
    const key = code.startsWith('Key') ? code.slice(3).toLowerCase() : code;
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', code, key });
    try {
      return await advance(frames, dt);
    } finally {
      await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', code, key });
    }
  };
  const start = async (aircraft, view) => {
    const location = {
      lat: 68,
      lon: 13,
      headingDeg: 90,
      label: 'Lofoten',
      recommendedAltM: 7000,
      view,
    };
    await run(`s.call('setAircraft', ${JSON.stringify(aircraft)})`);
    await run(`s.call('setShot', 1);
      s.call('teleportToLocation', ${JSON.stringify(location)});
      s.call('setAutopilot', true)`);
    const initial = await advance(1);
    assert.equal(initial.aircraft, aircraft);
    assert.ok(initial.isWebGPU);
  };
  const gear = () => run("s.call('getGearState')");

  await run('s.setManualLoop(true)');
  try {
    await run("s.call('setQuality', 'balanced'); s.call('setWeather', 'sky-clear')");
    await start('sr22t');
    await run("s.call('setTargetAltitude', 12000)");
    const climb = await advance(120, 1 / 60);
    assert.ok(climb.autopilot && climb.pitchDeg > 0 && climb.vsiFpm > 0, JSON.stringify(climb));
    await snap('climb');
    const takeover = await hold('ArrowDown', 1, 1 / 60);
    await snap('takeover');
    const settle = await advance(30, 1 / 60);
    const peak = Math.max(takeover.maxPitchStepDeg, settle.maxPitchStepDeg);
    assert.equal(takeover.autopilot, false);
    assert.ok(peak < 1, 'Pitch jump at takeover: ' + JSON.stringify({ climb, takeover, settle }));

    await start('a350-1000', { yaw: -1.2, pitch: -0.45, zoom: 0.62 });
    assert.deepEqual(await gear(), { down: false, position: 0 });
    await hold('KeyG', 10);
    const extending = await gear();
    assert.ok(
      extending.down && extending.position > 0 && extending.position < 1,
      JSON.stringify(extending),
    );
    await snap('gear-extending');
    await advance(50);
    assert.deepEqual(await gear(), { down: true, position: 1 });
    await snap('gear-down');
    await hold('KeyG', 60);
    assert.deepEqual(await gear(), { down: false, position: 0 });
    await snap('gear-up');

    const manual = await hold('KeyW', 50);
    assert.ok(
      !manual.autopilot && manual.vsiFpm > 0 && manual.altMode !== 'DES',
      JSON.stringify(manual),
    );
    const level = await advance(100);
    assert.ok(Math.abs(level.vsiFpm) < 200, 'Did not level off: ' + JSON.stringify(level));
    await run("s.call('setAircraft', 'sr22t')");
    const switched = await advance(20);
    assert.equal(switched.aircraft, 'sr22t');
    assert.equal(switched.autopilot, false);
    assert.ok(
      Math.abs(switched.posY - level.posY) < 5,
      'Altitude drift after switching: ' + JSON.stringify({ level, switched }),
    );
    console.log('Takeover peak °/frame', peak, 'switch drift m', switched.posY - level.posY);
    return { climb, takeover, settle, extending, manual, level, switched };
  } finally {
    await run('s.setManualLoop(false)');
  }
}

export function actionProbe(cdp, waitFor) {
  const run = (source) => cdp.eval(source);
  const call = (method, ...args) =>
    run('window.__STAGE__.call(...' + JSON.stringify([method, ...args]) + ')');
  const key = (code, down) => {
    const name = code.replace(/^(?:Key|Digit)(\w)$/, (_, value) => value.toLowerCase());
    return cdp.send('Input.dispatchKeyEvent', {
      type: down ? 'keyDown' : 'keyUp',
      code,
      key: name,
      windowsVirtualKeyCode: code === 'Escape' ? 27 : name.toUpperCase().charCodeAt(0),
    });
  };
  async function tap(code) {
    await key(code, true);
    await key(code, false);
  }
  const until = (condition, label) => waitFor(() => run(condition), label);
  const closed = () => until("!document.querySelector('dialog[open]')", 'return to flight');
  return {
    call,
    tap,
    step: (dt = 1 / 60) =>
      run(
        `(async()=>{const s=window.__STAGE__; await s.stepFrame(${dt}); return s.call('getAircraftAction')})()`,
      ),
    async quick(label, busy = false, shortcut = !busy) {
      const names = JSON.stringify(Object.values(label));
      await until(
        `(() => {
        const button = document.querySelector('.tf-quick-action, .tf-play-activities[aria-keyshortcuts="F"]');
        return button?.disabled === ${busy}
          && (button.matches('.tf-play-activities') ? button.getAttribute("aria-haspopup") === "dialog" : ${names}.includes(button.getAttribute('aria-label')))
          && button.textContent.includes(button.getAttribute('aria-label'))
          && button.getAttribute('aria-keyshortcuts') === ${shortcut ? "'F'" : 'null'};
      })()`,
        (shortcut ? 'F shortcut for ' : 'No F shortcut for ') + label.en,
      );
    },
    async menu(experiences, index) {
      await tap('KeyF');
      await until(
        `!!document.querySelector('dialog.tf-picker[open] .tf-park')
        && !document.querySelector('dialog[open] [data-destination-tab]')`,
        'F activities menu',
      );
      const items = 'document.querySelectorAll(\'.tf-park-list [role="radio"]\')';
      const titles = await run(`Array.from(${items}, e => e.getAttribute('aria-label'))`);
      assert.equal(titles.length, experiences.length > 1 ? experiences.length : 0);
      titles.forEach((name, i) => assert(Object.values(experiences[i].title).includes(name), name));
      if (titles.length) await run(`${items}[${index}].click()`);
      await until(
        `${JSON.stringify(Object.values(experiences[index].title))}.includes(document.querySelector('.tf-park-details h2')?.textContent)`,
        'chosen activity',
      );
      const preview = await call('getAircraftAction');
      assert(
        !preview.following && !preview.busy && !preview.activeExperience,
        'F must let the player choose first',
      );
      await run("document.querySelector('.tf-park-actions button[type=submit]').click()");
      await closed();
    },
    async descend() {
      await key('KeyS', true);
      try {
        await run('window.__STAGE__.setTimeScale(2)');
        let underCanopy = false;
        for (let batch = 0; batch < 20; batch++) {
          const state = await run(`(async()=>{
            const s=window.__STAGE__;
            for(let i=0;i<64;i++){
              await s.stepFrame(0.1);
              const status=s.call('getAircraftAction');
              if(status.result || !status.following) return status;
            }
            return s.call('getAircraftAction');
          })()`);
          assert(state.following, 'Left the jump before reaching the report');
          if (state.phase === 'canopy') {
            assert(state.busy && !state.canDeploy);
            assert.equal(state.prompt.label.en, 'Under canopy');
            underCanopy = true;
          }
          if (state.result) {
            assert(underCanopy, 'Skipped the canopy phase');
            return state;
          }
        }
        throw Error('No jump report after 256 simulation seconds');
      } finally {
        await key('KeyS', false);
        await run('window.__STAGE__.setTimeScale(1)');
      }
    },
    async report() {
      const dialog = 'dialog.tf-debrief[open]';
      await until(
        `!!document.querySelector('${dialog} .tf-jump-profile polyline') && !!document.querySelector('${dialog} .tf-return[aria-keyshortcuts="F"]')`,
        'jump report and return shortcut',
      );
      const heights = await run(
        `Array.from(document.querySelectorAll('${dialog} dd'),e=>e.textContent).filter(s=>s.endsWith('AGL')).map(s=>Number(s.replace(/[^0-9]/g,'')))`,
      );
      assert.deepEqual(heights, [1000, 200]);
      await tap('Escape');
      assert(
        await run(`!!document.querySelector('${dialog}')`),
        'Escape dismissed the jump report',
      );
      await tap('KeyF');
      await closed();
    },
  };
}

const toggles = {
  sr22t: ['CAPS demo', 'Resume flight', 'extraction'],
  'a350-1000': ['Window to wingtip', 'Return to flight', 'window'],
};

const parkIds = ['wingsuit', 'skydive', 'pool', 'bungee', 'swing'];
const orbitalIds = ['quarters', 'dive', 'elevator'];

async function checkViews({ call, step, tap }, active) {
  assert.equal(await call('selectExperienceView', -1), false);
  const views = active.views;
  assert(
    views?.length > 1 && views.some((v) => v.id === active.activeView),
    'Missing experience views',
  );
  assert.equal(new Set(views.map((v) => v.id)).size, views.length);
  for (const { id, label } of views) {
    assert(label.en);
    assert.equal(await call('selectExperienceView', id), true);
    const state = await step();
    assert.equal(state.activeView, id);
    assert.equal(state.activeExperience, active.activeExperience);
    assert(state.following);
  }
  if (views[0].id === 1) {
    await tap('Digit1');
    const state = await step();
    assert.equal(state.activeExperience, active.activeExperience);
    assert.equal(state.activeView, 1);
  }
}

async function checkElevator({ call, tap, step }) {
  assert.equal(await call('startExperience', 'elevator'), true);
  const cabin = await step();
  assert.equal(cabin.phase, 'boarding');
  assert.equal(cabin.destinations, undefined);
  assert.equal(await call('triggerAircraftAction'), true);
  const boarding = await step();
  assert.equal(boarding.activeExperience, 'elevator');
  assert.equal(boarding.destination, undefined);
  assert.equal(boarding.phase, 'selecting');
  assert.deepEqual(
    boarding.destinations.map((stop) => stop.id),
    ['sky-gate', 'corona', 'nadir'],
  );
  assert.equal(await call('triggerAircraftAction'), false);
  const position = async () => {
    const { posX, posY, posZ } = await call('getTelemetry');
    return [posX, posY, posZ];
  };
  const berth = await position();
  await tap('KeyD');
  assert.equal((await step()).destination, 'sky-gate');
  await step();
  await tap('KeyD');
  assert.equal((await step()).destination, 'corona');
  assert.equal(await call('selectActionOption', 'roll', 1), true);
  assert.equal((await step()).destination, 'nadir');
  assert.equal(await call('triggerAircraftAction'), true);
  const departed = await step();
  assert(departed.busy && departed.following && !departed.transferReady);
  assert.equal(await call('selectActionOption', 'roll', 0), false);
  assert.equal(await call('triggerAircraftAction'), false);
  assert.deepEqual(await position(), berth);
  await call('endExperience');
}

async function checkJump(driver, deck, full) {
  const { call, step, quick } = driver;
  assert.equal(deck.phase, 'deck');
  assert.equal(deck.canJump, false);
  assert.ok(deck.prompt.label.en);
  assert.equal(deck.wingsuit, !full);
  assert.equal(await call('selectActionOption', 'roll', 1), true);
  for (const pitch of [0, 1]) {
    assert.equal(await call('selectActionOption', 'pitch', pitch), true);
    const state = await step();
    assert.equal(state.activeExperience, pitch ? 'skydive' : 'wingsuit');
    assert.equal(state.wingsuit, !pitch);
    assert.deepEqual(
      state.prompt.choices.map((c) => [c.axis, c.selected]),
      [
        ['roll', 1],
        ['pitch', pitch],
      ],
    );
  }
  assert.equal(await call('triggerAircraftAction'), true);
  let free = await step(0.1);
  for (let i = 0; i < 25 && free.phase === 'deck'; ++i) free = await step(0.1);
  if (free.phase === 'flight') free = await step(0.1);
  assert(free.following && !free.busy && free.canDeploy && free.elapsedSeconds > 0);
  assert.equal(free.phase, 'flight');
  assert.equal(free.prompt.label.en, 'Open canopy');
  await quick(free.prompt.label);
  assert.equal(await call('selectActionOption', 'pitch', 0), false);
  assert.deepEqual(await step(0), free);
  if (!full) {
    assert.equal(await call('triggerAircraftAction'), true);
    await step(0.1);
    const opening = await step(0.1);
    assert(opening.busy && opening.following && !opening.canDeploy);
    assert.equal(opening.phase, 'opening');
    assert.equal(opening.prompt.label.en, 'Opening canopy');
    await quick(opening.prompt.label, true);
    assert.equal(await call('triggerAircraftAction'), false);
    return;
  }

  const complete = await driver.descend();
  assert(complete.following && !complete.busy && !complete.canDeploy);
  assert.equal(complete.phase, 'complete');
  assert.equal(complete.prompt.label.en, 'Return to aircraft');
  const result = complete.result;
  assert(result?.automatic && !result.wingsuit && result.exit === 1);
  assert.equal(result.deploymentM, 1000);
  assert(result.deploymentS > 0 && result.deploymentS < result.durationS);
  assert.equal(result.durationS, complete.elapsedSeconds);
  assert(result.durationS < 160, 'Holding S did not accelerate the descent from 1800 m');
  const finish = result.profile.at(-1);
  assert.equal(finish[0], result.durationS);
  assert(Math.abs(finish[1] - 200) < 0.001);
  assert(result.profile.some(([t, h]) => t === result.deploymentS && h === 1000));
  for (const metric of [result.distanceM, result.dropM, result.maxSpeedMps]) {
    assert(Number.isFinite(metric) && metric > 0);
  }
  assert.equal(await call('startExperience', 'pool'), false);
  assert.deepEqual((await step(0)).result, result);
  await driver.report();
  console.log('PASS automatic deployment at 1000 m AGL, jump report at 200 m and F return');
}

export async function checkFleetAction(driver, { id, action, shot, primary, category }) {
  const { call, step, quick } = driver;
  const status = () => call('getAircraftAction');
  const toggle = toggles[id];
  const park = category === 'skypark';
  const orbit = id === 'selene';
  const full = id === 'corona';
  if (!action) {
    assert.equal(await status(), null);
    assert.equal(await call('triggerAircraftAction'), false);
    return;
  }
  await call('setAutopilot', true);
  await call('setActionCamera', true);
  if (full) {
    await call('teleportToLocation', {
      lat: 0,
      lon: -35,
      label: 'Atlantic',
      headingDeg: 90,
      exactAltitude: true,
      recommendedAltM: 1800,
    });
    await step();
    assert(Math.abs((await call('getTelemetry')).posY - 1800) < 1);
  }
  const idle = await status();
  assert(idle && !idle.busy && !idle.following && !idle.result);
  const entries = idle.experiences;
  if (park || orbit) {
    assert.equal(idle.prompt.label.en, 'Activities');
    assert.deepEqual(
      entries.map((e) => e.id),
      park
        ? [...parkIds, ...(id === 'nadir' ? ['promenade'] : []), 'bridge', 'quarters', 'elevator']
        : orbitalIds,
    );
  }
  if (toggle) assert.equal(idle.prompt.label.en, toggle[0]);
  if (idle.prompt) await quick(idle.prompt.label);

  if (entries?.length) {
    assert.equal(await call('startExperience', 'missing-activity'), false);
    const selected = full ? 'skydive' : entries[0].id;
    await driver.menu(
      entries,
      entries.findIndex((e) => e.id === selected),
    );
    const active = await step();
    assert.equal(active.activeExperience, selected);
    assert(active.following && !active.busy && active.prompt.label.en);
    await quick(active.prompt.label, false, !orbit);
    if (park || orbit || active.views?.length) await checkViews(driver, active);
    if (park) {
      await checkJump(driver, active, full);
      if (id === 'nadir') {
        assert.equal(await call('startExperience', 'promenade'), true);
        const walk = await step();
        assert.equal(walk.phase, 'promenade');
        assert.equal(walk.activeExperience, 'promenade');
        await checkViews(driver, walk);
        assert.equal(await call('triggerAircraftAction'), true);
        assert.equal((await step()).following, false);
      }
    } else if (orbit) {
      assert.equal(active.phase, 'quarters');
      assert.equal(active.prompt.label.en, primary.active.en);
      await driver.tap('KeyF');
      assert.equal((await step()).activeExperience, 'quarters');
      await driver.tap('Digit2');
      const window = await step();
      assert.equal(window.habitat.interaction, 'scope');
      await quick(window.prompt.label);
      await driver.tap('KeyF');
      assert((await step()).habitat.scope > 1);
      await call('endExperience');
      assert.equal((await step()).following, false);
      await checkElevator(driver);
    } else await call('endExperience');
  } else {
    assert.equal(await call('triggerAircraftAction'), true);
    const active = await step();
    assert.deepEqual(await step(0), active);
    const repeated = await call('triggerAircraftAction');
    if (!active.prompt) {
      assert(!toggle);
      assert.equal(repeated, false);
      assert.equal(active.following, primary?.follow ?? true);
      assert(active.busy && active.elapsedSeconds > 0);
      assert.deepEqual(await step(0), active);
      await call('setShot', shot);
      const override = await step();
      assert(
        !override.following && override.busy && override.elapsedSeconds > active.elapsedSeconds,
      );
      console.log('PASS', id, action, 'trigger, lockout, pause and camera override');
      return;
    }
    assert(active.following && !active.busy && active.prompt.label.en);
    if (toggle) {
      assert.equal(active.phase, toggle[2]);
      assert.equal(active.prompt.label.en, toggle[1]);
    }
    assert.equal(repeated, true);
    assert.notDeepEqual((await step(0)).prompt, active.prompt);
    assert.equal(await call('triggerAircraftAction'), true);
    const restarted = await step();
    assert(restarted.following);
    await quick(restarted.prompt.label);
  }
  if (full || orbit) {
    const ended = await status();
    assert(!ended.following && !ended.busy && !ended.result && !ended.activeExperience);
  }
  await call('setShot', shot);
  await step(0.1);
  const restored = await step(0.1);
  assert(!restored.following && !restored.busy && !restored.result && !restored.activeExperience);
  assert.deepEqual(restored.prompt.label, idle.prompt.label);
  await quick(restored.prompt.label);
  console.log(
    'PASS',
    id,
    action,
    entries
      ? 'activity menu, controls, views and return'
      : 'action labels, pause, toggle and return',
  );
}
