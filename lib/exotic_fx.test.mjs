import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  EXOTIC_THEME_IDS,
  EXOTIC_LETTER_THEMES,
  LEGACY_THEME_ALIASES,
  normalizeTransitionTheme,
} from './lyric_engine.mjs';

const MUNDANE_THEMES = [
  'fade', 'wipe', 'rise', 'pop', 'zoom', 'slam', 'drop', 'spin',
  'stretch', 'squash', 'rubber', 'skew', 'split', 'iris', 'curtain',
  'blurin', 'cascade', 'wave', 'strobe', 'glitch', 'flip', 'swing',
  'fly', 'elastic', 'gravity', 'collide', 'shatter', 'vortex', 'scatter', 'orbit',
];

test('EXOTIC_THEME_IDS and LEGACY_THEME_ALIASES exclude mundane transition themes and remap cleanly', () => {
  assert.equal(EXOTIC_THEME_IDS.length, 18);
  assert.ok(EXOTIC_LETTER_THEMES.length >= 6);
  for (const banned of MUNDANE_THEMES) {
    assert.ok(!EXOTIC_THEME_IDS.includes(banned), `EXOTIC_THEME_IDS must not include mundane theme ${banned}`);
  }
  for (const id of EXOTIC_THEME_IDS) {
    assert.equal(normalizeTransitionTheme(id), id);
  }
  for (const mode of ['mixed', 'energetic', 'smooth', 'letters']) {
    assert.equal(normalizeTransitionTheme(mode), mode);
  }
  for (const [legacy, mapped] of Object.entries(LEGACY_THEME_ALIASES)) {
    assert.ok(EXOTIC_THEME_IDS.includes(mapped), `legacy alias ${legacy} -> ${mapped} must map to an exotic theme`);
    assert.equal(normalizeTransitionTheme(legacy), mapped);
  }
  assert.equal(normalizeTransitionTheme('unknown_xyz'), 'mixed');
});

test('index.html uses only exotic transition themes, 3D layouts, 3-strand ribbon, and upgraded emphasisFx', () => {
  const html = fs.readFileSync('index.html', 'utf8');
  assert.match(html, /strandCount:3/);
  assert.match(html, /function compHelix\(/);
  assert.match(html, /function compVortex\(/);
  assert.match(html, /function compConstellation\(/);
  assert.match(html, /function compFracture\(/);
  assert.match(html, /const COMPS=\{helix:compHelix,vortex:compVortex,constellation:compConstellation,fracture:compFracture/);
  assert.match(html, /function spawnKaleidoBurst\(/);
  assert.match(html, /function spawnWordSliceBurst\(/);
  assert.match(html, /%12\);/);

  const scenesBlock = html.match(/const SCENES=\{[\s\S]*?\n\};/);
  assert.ok(scenesBlock, 'SCENES object present in index.html');
  const themeArrays = [...scenesBlock[0].matchAll(/themes:\[([^\]]+)\]/g)];
  assert.equal(themeArrays.length, 4, 'all 4 SCENES define themes');
  for (const m of themeArrays) {
    const entries = [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]);
    assert.ok(entries.length >= 7, 'scene has rich exotic theme pool');
    for (const t of entries) {
      assert.ok(EXOTIC_THEME_IDS.includes(t), `SCENES theme '${t}' must be in EXOTIC_THEME_IDS`);
    }
  }
});

test('project.json and studio.html advertise exotic layouts, 18 transitions, and new camera shots', () => {
  const pj = JSON.parse(fs.readFileSync('project.json', 'utf8'));
  const tVals = pj.general.properties.transition.options.map((o) => o.value);
  for (const m of ['mixed', 'energetic', 'smooth', 'letters']) {
    assert.ok(tVals.includes(m), `project.json transition options include ${m}`);
  }
  for (const ex of EXOTIC_THEME_IDS) {
    assert.ok(tVals.includes(ex), `project.json transition options include exotic ${ex}`);
  }
  for (const banned of MUNDANE_THEMES) {
    assert.ok(!tVals.includes(banned), `project.json must not list mundane transition '${banned}'`);
  }
  const lVals = pj.general.properties.layout.options.map((o) => o.value);
  for (const nl of ['helix', 'vortex', 'constellation', 'fracture']) {
    assert.ok(lVals.includes(nl), `project.json layout options include ${nl}`);
  }

  const studio = fs.readFileSync('studio.html', 'utf8');
  for (const shot of ['corkscrewRoll', 'vertigoDolly', 'kaleidoTilt']) {
    assert.ok(studio.includes(`data-camshot="${shot}"`), `studio.html has camera deck button for ${shot}`);
  }
  for (const ex of EXOTIC_THEME_IDS) {
    assert.ok(studio.includes(`value:'${ex}'`), `studio.html FALLBACK_PJ includes transition ${ex}`);
  }
});
