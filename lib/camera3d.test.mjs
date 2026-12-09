import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {
  EDITOR_SHOTS,
  GLINT_MAX_ACTIVE,
  GLINT_MIN_DIST,
  GLINT_COOLDOWN_MS,
  computeLensPerspective,
  computeViewport3DMetrics,
  computeLayerDepths,
  computeEditorShotAngles,
  composeCameraGimbal,
  resolveFxMode,
  computeBgOverscanTransform,
  planGlintSpawns,
} from './camera3d.mjs';

test('computeLensPerspective stays distortion-free and never drops into fisheye range', () => {
  assert.equal(computeLensPerspective(0, false), 1240);
  assert.equal(computeLensPerspective(1, false), 820);
  assert.equal(computeLensPerspective(1, true), 1240);
  assert.ok(computeLensPerspective(0.5, false) >= 820);
});

test('computeLayerDepths produces strictly ordered Z planes from far backdrop to foreground', () => {
  const d = computeLayerDepths(1, 1, 820, false);
  assert.ok(d.zFar < d.zEcho, 'far grid plane behind echo plane');
  assert.ok(d.zEcho < d.zMidBack, 'echo plane behind mid-back plane');
  assert.ok(d.zMidBack < d.zUnitDeco, 'mid-back behind deco units');
  assert.ok(d.zUnitDeco < d.zUnitSupport, 'deco behind support units');
  assert.ok(d.zUnitSupport < d.zUnitMain, 'support behind main units');
  assert.ok(d.zUnitMain < d.zUnitHero, 'main behind hero units');
  assert.ok(d.zUnitHero < d.zFore, 'hero units behind foreground parallax layer');
  assert.ok(d.sFar > 1.3 && d.sFar < 1.8, 'far scale compensates perspective cleanly');
  assert.ok(d.sFore > 0.68 && d.sFore < 0.9, 'fore scale compensates perspective cleanly');
});

test('computeLayerDepths collapses cleanly to flat plane when disabled or low-power', () => {
  const flat = computeLayerDepths(0, 1, 820, false);
  assert.equal(flat.zFar, 0);
  assert.equal(flat.zFore, 0);
  assert.equal(flat.sFar, 1);
  assert.equal(flat.sFore, 1);

  const low = computeLayerDepths(1, 1, 820, true);
  assert.equal(low.zFar, 0);
  assert.equal(low.zUnitHero, 0);
});

test('computeEditorShotAngles returns dramatic yet bounded 3D angles across all shots', () => {
  for (const shot of EDITOR_SHOTS) {
    const pose = computeEditorShotAngles({
      shot,
      style: 'editor',
      sec: 'chorus',
      camAngle: 1,
      cinemaK: 1,
      dirX: 1,
      dirY: 1,
      rollDir: 1,
      curRy: 18,
      lineDur: 2.8,
    });
    assert.ok(Number.isFinite(pose.rx) && Math.abs(pose.rx) <= 24, `${shot} rx in bounds`);
    assert.ok(Number.isFinite(pose.ry) && Math.abs(pose.ry) <= 34, `${shot} ry in bounds`);
    assert.ok(Number.isFinite(pose.rz) && Math.abs(pose.rz) <= 20, `${shot} rz in bounds`);
    assert.ok(Number.isFinite(pose.z) && pose.z >= -160 && pose.z <= 140, `${shot} z in bounds`);
  }

  // snapFlip must flip to the opposite horizontal side of curRy
  const flipLeft = computeEditorShotAngles({ shot: 'snapFlip', curRy: 20, camAngle: 1, cinemaK: 1 });
  const flipRight = computeEditorShotAngles({ shot: 'snapFlip', curRy: -20, camAngle: 1, cinemaK: 1 });
  assert.ok(flipLeft.ry < -15, 'flips sharply to negative yaw when currently positive');
  assert.ok(flipRight.ry > 15, 'flips sharply to positive yaw when currently negative');

  // camAngle = 0 suppresses rotation cleanly
  const calm = computeEditorShotAngles({ shot: 'whipBankR', camAngle: 0, cinemaK: 1 });
  assert.equal(calm.rx, 0);
  assert.equal(calm.ry, 0);
  assert.equal(calm.rz, 0);
});

test('composeCameraGimbal handles lock mode vs additive offset mode', () => {
  const locked = composeCameraGimbal(
    { rx: 12, ry: -20, rz: 8, z: 40 },
    { rx: -15, ry: 28, rz: -12, z: 90, lock: true }
  );
  assert.deepEqual(locked, { rx: -15, ry: 28, rz: -12, z: 90 });

  const additive = composeCameraGimbal(
    { rx: 10, ry: -15, rz: 5, z: 30 },
    { rx: 5, ry: 10, rz: -3, z: 20, lock: false }
  );
  assert.deepEqual(additive, { rx: 15, ry: -5, rz: 2, z: 50 });

  const clamped = composeCameraGimbal(
    { rx: 30, ry: 40, rz: 25, z: 200 },
    { rx: 30, ry: 40, rz: 25, z: 200, lock: false }
  );
  assert.deepEqual(clamped, { rx: 32, ry: 42, rz: 28, z: 220 });
});

test('resolveFxMode strictly isolates Femtanyl extreme overdrive from normal tracks', () => {
  assert.equal(resolveFxMode('auto', 'CALL THE DOCTOR', 'PISSGOBLIN', false), 'cinematic');
  assert.equal(resolveFxMode('auto', 'Midnight Frame', 'Kinetic Cinema', false), 'cinematic');
  assert.equal(resolveFxMode('auto', 'Đêm Mưa Thành Phố', 'Cin Studio', false), 'cinematic');
  assert.equal(resolveFxMode('auto', 'Preview Mode', 'Kinetic Lyrics', false), 'cinematic');
  assert.equal(resolveFxMode('auto', 'KATAMARI', 'femtanyl', false), 'extreme');
  assert.equal(resolveFxMode('auto', 'PUSH UR T3MPRR', 'Femtanyl', false), 'extreme');
  assert.equal(resolveFxMode('cinematic', 'KATAMARI', 'femtanyl', false), 'cinematic');
  assert.equal(resolveFxMode('extreme', 'Midnight Frame', 'Kinetic Cinema', false), 'extreme');
  assert.equal(resolveFxMode('auto', 'KATAMARI', 'femtanyl', true), 'off');
  assert.equal(resolveFxMode('off', 'KATAMARI', 'femtanyl', false), 'off');
});

test('computeBgOverscanTransform keeps bgWrap covering all 4 viewport corners at extreme angles', () => {
  const vw = 1920;
  const vh = 1080;
  const halfW = (vw * 1.36) / 2;
  const halfH = (vh * 1.36) / 2;
  const bg = computeBgOverscanTransform({
    px: 650,
    py: -420,
    rx: 34,
    ry: 44,
    roll: 30,
    sc: 0.78,
    vw,
    vh,
  });
  const rad = (bg.rotDeg * Math.PI) / 180;
  const c = Math.cos(-rad);
  const s = Math.sin(-rad);
  // Check every viewport corner transforms strictly inside the bgWrap box
  for (const [vx, vy] of [[-vw / 2, -vh / 2], [vw / 2, -vh / 2], [vw / 2, vh / 2], [-vw / 2, vh / 2]]) {
    const dx = vx - bg.tx;
    const dy = vy - bg.ty;
    const lx = (dx * c - dy * s) / bg.scale;
    const ly = (dx * s + dy * c) / bg.scale;
    assert.ok(Math.abs(lx) < halfW, `corner (${vx},${vy}) x=${lx} inside bgWrap halfW=${halfW}`);
    assert.ok(Math.abs(ly) < halfH, `corner (${vx},${vy}) y=${ly} inside bgWrap halfH=${halfH}`);
  }
});

test('index.html, studio.html, and project.json parse cleanly with 3D camera properties', () => {
  for (const file of ['../index.html', '../studio.html']) {
    const html = fs.readFileSync(new URL(file, import.meta.url), 'utf8');
    const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
    assert.ok(scripts.length >= 1, `${file} contains inline script`);
    for (const s of scripts) {
      new vm.Script(s);
    }
  }
  const pj = JSON.parse(fs.readFileSync(new URL('../project.json', import.meta.url), 'utf8'));
  const props = pj.general && pj.general.properties;
  assert.ok(props, 'project.json has general.properties');
  assert.equal(props.camstyle.value, 'editor');
  assert.equal(props.camangle.value, 100);
  assert.equal(props.camlayers.value, 100);
  assert.equal(props.fxfilter.value, 'auto');
});

test('planGlintSpawns enforces cooldown, max cap, wide spatial separation, and pinpoint size', () => {
  // Deterministic PRNG for repeatable assertions
  let seed = 42;
  const rng = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // Cooldown blocks rapid beat spamming
  const blocked = planGlintSpawns([], { now: 1200, lastAt: 1000, count: 6, power: 1.2, rng });
  assert.equal(blocked.length, 0, 'cooldown suppresses spam within GLINT_COOLDOWN_MS');

  // Burst caps at max 2 per event and never attaches rainbow prism
  const first = planGlintSpawns([], { now: 2000, lastAt: 1000, count: 6, power: 1.2, rng });
  assert.equal(first.length, 2);
  for (const g of first) {
    assert.ok(g.sz >= 2.0 && g.sz <= 6.0, `pinpoint glint size ${g.sz} stays delicate`);
    assert.equal('prism' in g, false, 'no cheesy rainbow prism attached to glints');
    assert.ok(g.x >= 0.08 && g.x <= 0.92 && g.y >= 0.1 && g.y <= 0.9);
  }
  assert.ok(
    Math.hypot(first[0].x - first[1].x, first[0].y - first[1].y) >= GLINT_MIN_DIST,
    'glints in same burst stay well-separated'
  );

  // Subsequent spawns stay separated from all active glints and never exceed GLINT_MAX_ACTIVE
  const active = [...first];
  let now = 2000;
  for (let step = 0; step < 5; step++) {
    now += GLINT_COOLDOWN_MS + 50;
    const next = planGlintSpawns(active, { now, lastAt: now - GLINT_COOLDOWN_MS - 50, count: 2, power: 1, rng });
    for (const g of next) {
      for (const prev of active) {
        assert.ok(
          Math.hypot(g.x - prev.x, g.y - prev.y) >= GLINT_MIN_DIST,
          'new glint never clumps onto existing glint'
        );
      }
      active.push(g);
    }
  }
  assert.ok(active.length <= GLINT_MAX_ACTIVE, `active glints (${active.length}) capped at ${GLINT_MAX_ACTIVE}`);
});

test('computeViewport3DMetrics keeps 3D depth ratios and light halo proportional from 1080p PC to 390x844 mobile', () => {
  const pc = computeViewport3DMetrics({ vpW: 1920, vpH: 1080, text3d: 1, camLayers: 1, lowPower: false });
  const phone = computeViewport3DMetrics({ vpW: 390, vpH: 844, text3d: 1, camLayers: 1, lowPower: false });
  const studioMobile = computeViewport3DMetrics({ vpW: 390, vpH: 371, text3d: 1, camLayers: 1, lowPower: false });

  // 1080p PC keeps baseline 820px lens and 960px light halo
  assert.equal(pc.persp, 820);
  assert.equal(pc.lightSize, 960);

  // Mobile portrait scales perspective, Z depths, and light halo down proportionally
  assert.ok(phone.persp >= 320 && phone.persp < 450, `mobile persp=${phone.persp} avoids flat 820px mismatch`);
  assert.ok(phone.lightSize >= 300 && phone.lightSize <= 390, `mobile lightSize=${phone.lightSize} fits viewport width`);
  assert.ok(studioMobile.lightSize <= 360, `mobile studio pane lightSize=${studioMobile.lightSize} fits height`);

  // Perspective-compensated layer scales remain 1:1 invariant between PC and mobile
  assert.ok(Math.abs(pc.depths.sFar - phone.depths.sFar) < 0.02, 'sFar matches 1:1 between PC and mobile');
  assert.ok(Math.abs(pc.depths.sFore - phone.depths.sFore) < 0.02, 'sFore matches 1:1 between PC and mobile');
  assert.ok(Math.abs(pc.depths.zUnitHero / pc.persp - phone.depths.zUnitHero / phone.persp) < 0.01, 'hero Z/persp ratio matches PC 1:1');
});


