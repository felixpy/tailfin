import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile, mkdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve, join } from 'node:path';
import { once } from 'node:events';
import {
  applyFrameDirector,
  connectCDP,
  launchChrome,
  sleep,
} from './record-showcase/browser-recorder.mjs';
import { compilePlanTracks } from './record-showcase/profiles.mjs';
import { parsePlan } from './record-showcase/plan.mjs';

const origin = new URL(process.env.PREVIEW_BASE_URL ?? 'http://127.0.0.1:4173/');
assert(
  ['127.0.0.1', 'localhost', '[::1]'].includes(origin.hostname) && origin.protocol === 'http:',
);
const report = resolve(process.env.TAILFIN_REPORT ?? 'exports/airspace');
await mkdir(report, { recursive: true });
const profileDir = await mkdtemp(join(tmpdir(), 'tailfin-airspace-'));
const chrome = launchChrome({ profileDir, width: 1440, height: 820, cdpPort: 0 });
const errors = [];
let cdp;
async function wait(fn, label, timeout = 30000) {
  const end = Date.now() + timeout;
  do {
    if (chrome.exitCode !== null) throw Error('Chrome exited during ' + label);
    const result = await fn();
    if (result) return result;
    await sleep(160);
  } while (Date.now() < end);
  throw Error('Timeout waiting for ' + label);
}

try {
  const port = await wait(async () => {
    try {
      return Number(
        (await readFile(join(profileDir, 'DevToolsActivePort'), 'utf8')).split('\n')[0],
      );
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
  }, 'Chrome');
  cdp = await connectCDP(port);
  const run = (source) => cdp.eval(source);
  cdp.on('Runtime.exceptionThrown', ({ exceptionDetails: e }) =>
    errors.push(e.exception?.description || e.text),
  );
  cdp.on('Runtime.consoleAPICalled', ({ type, args }) => {
    const message = args.map((a) => a.value ?? a.description).join(' ');
    if (type === 'error' || message.includes('[airspace]')) errors.push(message);
  });
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Page.addScriptToEvaluateOnNewDocument', {
    source:
      'if(location.origin===' +
      JSON.stringify(origin.origin) +
      ")localStorage.setItem('tailfin:language',JSON.stringify('zh-cn'))",
  });
  const size = (width, height) =>
    cdp.send('Emulation.setDeviceMetricsOverride', {
      width,
      height,
      mobile: false,
      deviceScaleFactor: 1,
    });
  const shot = async (name) => {
    await sleep(260);
    const { data } = await cdp.send('Page.captureScreenshot', { format: 'webp', quality: 95 });
    await writeFile(join(report, name + '.webp'), Buffer.from(data, 'base64'));
    console.log('Captured', name);
  };
  const advance = async (n, dt = 0.1) =>
    run(
      '(async()=>{for(let i=0;i<' +
        n +
        ';i++) await s.stepFrame(' +
        dt +
        ');return s.call("getAirspace")})()',
    );
  const call = (...args) => run('s.call(...' + JSON.stringify(args) + ')');
  const timings = [];
  const live = async (label) => {
    const before = await call('getAirspace');
    await run('s.setManualLoop(false)');
    await sleep(1500);
    const deltas = await run(`new Promise(resolve => {
      const samples = [];
      requestAnimationFrame(start => {
        let last=start;
        function frame(now) {
          samples.push(now-last);
          last=now;
          if(now-start<5000) requestAnimationFrame(frame);
          else resolve(samples);
        }
        requestAnimationFrame(frame);
      });
    })`);
    await run('s.setManualLoop(true)');
    const after = await call('getAirspace');
    assert(after.elapsed > before.elapsed, label + ' did not advance');
    const { backend, drawCalls, triangles, textures, geometries } = await run('s.getStats()');
    const sorted = deltas.toSorted((a, b) => a - b);
    const fps = (deltas.length * 1000) / deltas.reduce((a, b) => a + b, 0);
    const summary = {
      label,
      guests: after.contacts.length,
      backend,
      fps: Number(fps.toFixed(1)),
      p95Ms: Number(sorted[Math.ceil(sorted.length * 0.95) - 1].toFixed(1)),
      drawCalls,
      triangles,
      textures,
      geometries,
    };
    console.log('Live', JSON.stringify(summary));
    timings.push({ ...summary, quality: await call('getQuality'), deltas });
  };
  await size(1440, 820);
  await cdp.send('Page.navigate', { url: origin.href });
  await wait(
    () =>
      run(
        'window.__STAGE__?.call("getMetrics")?.tileStats && !!document.querySelector(".tf-hotspot")',
      ),
    'flight',
    90000,
  );
  await run('window.s=window.__STAGE__;s.setManualLoop(true);s.setControlsOpen(true)');
  await wait(() => run('!!document.querySelector("[data-destination-tab=flight]")'), 'menu');
  await run('document.querySelector("[data-destination-tab=flight]").click()');
  await wait(() => run('!!document.querySelector(".tf-flight-controls")'), 'flight controls');
  await shot('menu');
  assert.equal(await call('getTraffic'), 'normal');
  const toggle = async (index) => {
    await run(
      'Array.from(document.querySelectorAll(".tf-flight-controls .tf-options")).at(-1).querySelectorAll("button")[' +
        index +
        '].click()',
    );
    await sleep(120);
  };
  await toggle(0);
  assert.equal(await call('getTraffic'), 'off');
  await toggle(1);
  assert.equal(await call('getTraffic'), 'low');
  await toggle(3);
  assert.equal(await call('getTraffic'), 'high');
  await size(1024, 660);
  await shot('compact');
  await size(1440, 700);
  await shot('wide');
  await size(1440, 820);
  await cdp.send('Page.navigate', { url: new URL('?clean=1', origin).href });
  await wait(
    () => run('location.search==="?clean=1" && !!window.__STAGE__?.call("getMetrics")?.tileStats'),
    'clean flight',
    90000,
  );
  await run('window.s=window.__STAGE__;s.setManualLoop(true)');
  await call('setQuality', 'balanced');
  assert.equal(await call('getTraffic'), 'high');
  await call('setTraffic', 'off', 0);
  await call('setTraffic', 'high');
  const near = await advance(36);
  assert.equal(near.trafficSeed, 0);
  assert(near.contacts.some((c) => c.source === 'encounter'));
  await wait(
    async () => (await call('getAirspace')).contacts.some((c) => c.visible),
    'ambient model',
  );
  let seen = false;
  for (let i = 1; i <= 10; i++) {
    const state = await advance(20);
    const inFrame = state.contacts.some((c) => c.source === 'encounter' && c.inFrame);
    console.log(
      'Range',
      i,
      state.contacts.map((c) => [c.vehicle, c.mode, Math.round(c.distanceM), c.inFrame]),
    );
    if (inFrame && (!seen || i % 2 === 0)) await shot('traffic-' + i);
    seen ||= inFrame;
  }
  assert(seen, 'No automatic encounter entered the player camera');
  const paused = await call('getAirspace');
  assert.deepEqual(await advance(3, 0), paused);
  await live('Cirrus encounter');
  await call('setTraffic', 'off');
  assert.equal((await call('getAirspace')).contacts.length, 0);
  await live('Cirrus solo');
  const plan = parsePlan(JSON.parse(await readFile('examples/formation.json', 'utf8')));
  const timeline = compilePlanTracks(plan, 10);
  let target = null;
  let group = false;
  for (let frame = 0; frame < timeline.totalFrames; frame++) {
    await applyFrameDirector(cdp, { frame, ...timeline, centerX: 720, centerY: 410 });
    const cues = timeline.instantByFrame.get(frame) ?? [];
    const watch = cues.find((c) => c.call === 'watchActor');
    if (watch) {
      target = watch.args[0];
      group = watch.args[1] === 'group';
    }
    const state = await advance(1);
    assert.equal(state.contacts.length, 7);
    assert(state.contacts.every((c) => c.visible));
    assert.equal(state.watching, target);
    if (group)
      assert(
        state.contacts.every((c) => c.inFrame),
        'cast clipped at ' + frame,
      );
    if (watch || [32, 53, 94, 108, 155].includes(frame)) await shot('cast-' + frame);
  }
  await call('watchActor', 'transport/1', 'group');
  await live('mixed formation');
  await call('setFormations', []);
  await advance(2);
  assert.equal((await call('getAirspace')).contacts.length, 0);
  await live('Vesper solo');
  const encounter = parsePlan(JSON.parse(await readFile('examples/encounter.json', 'utf8')));
  await applyFrameDirector(cdp, {
    frame: 0,
    ...compilePlanTracks(encounter, 10),
    centerX: 720,
    centerY: 410,
  });
  await advance(36);
  const escorts = (state) =>
    state.contacts.filter((c) => c.source === 'encounter' && c.vehicle === 'vesper');
  await wait(async () => {
    const pair = escorts(await call('getAirspace'));
    return pair.length === 2 && pair.every((c) => c.visible);
  }, 'daylight escort');
  let together = false;
  for (let i = 1; i <= 12; i++) {
    const pair = escorts(await advance(20));
    assert.equal(pair.length, 2);
    assert(pair.every((c) => c.mode === 'wingman'));
    if (pair.every((c) => c.inFrame)) {
      if (!together || i % 4 === 0) await shot('escort-' + i);
      together = true;
    }
  }
  assert(together, 'The escort did not enter the camera');
  const leaving = escorts(await advance(155));
  assert.equal(leaving.length, 2);
  assert(leaving.every((c) => c.mode === 'depart'));
  await call('setTraffic', 'off');
  assert.equal((await call('getAirspace')).contacts.length, 0);
  if (process.argv.includes('--with-fixtures')) {
    const place = encounter.cues.find((cue) => cue.call === 'teleportToLocation');
    await call(place.call, ...place.args);
    await call('setTraffic', 'high');
    await advance(1);
    await wait(async () => {
      const { contacts } = await call('getAirspace');
      return contacts.some(
        (c) => c.id === 'provider/south-coast/coastal-1' && c.source === 'traffic' && c.visible,
      );
    }, 'Northern Pass timetable');
    await call('setTraffic', 'off');
    await call('setFormations', [
      {
        id: 'probe-flight',
        vehicle: 'probe',
        count: 2,
        offset: [90, -90, 210],
        pattern: 'staircase',
        spacingM: 150,
        behavior: 'gentle-bank',
      },
    ]);
    const { contacts } = await call('getAirspace');
    assert.equal(contacts.length, 2);
    assert(contacts.every((c) => c.vehicle === 'probe' && c.source === 'formation'));
    const [{ pose: a }, { pose: b }] = contacts;
    assert.equal(b.y - a.y, -60);
    assert(Math.abs(Math.hypot(b.x - a.x, b.z - a.z) - 187.5) < 0.001);
    await call('watchActor', 'probe-flight/1', 'group');
    const flying = await advance(25);
    assert.equal(flying.contacts.length, 2);
    assert(flying.contacts.every((c) => c.visible && c.inFrame));
    assert(flying.contacts[0].pose.x < a.x - 200, 'Probe did not fly west with its leader');
    await shot('plugin-flight');
    await call('setFormations', []);
  }
  await writeFile(join(report, 'timings.json'), JSON.stringify(timings, null, 2));
  await call('reset');
  await advance(1);
  assert.equal((await call('getAirspace')).contacts.length, 0);
  assert.deepEqual(errors, []);
  console.log('Airspace checks passed', report);
} catch (error) {
  console.error(errors.slice(0, 8));
  if (cdp) console.error(await cdp.eval('document.body.innerText.slice(0,420)').catch(() => null));
  throw error;
} finally {
  cdp?.ws.close();
  if (chrome.exitCode === null && !chrome.signalCode) {
    const ended = once(chrome, 'exit');
    chrome.kill();
    await ended;
  }
  await rm(profileDir, { force: true, recursive: true, maxRetries: 4 });
}
