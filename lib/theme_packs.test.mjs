import test from 'node:test';
import assert from 'node:assert/strict';
import {
  THEME_PACK_IDS,
  MANAGED_THEME_KEYS,
  THEME_PACKS,
  normalizeThemePackId,
  getThemePack,
  captureThemeSnapshot,
  resolveThemeTransition,
  applyManualOverride,
} from './theme_packs.mjs';

test('THEME_PACKS exposes custom + 4 cohesive aesthetic packs with valid swatches and complete props', () => {
  assert.deepEqual(THEME_PACK_IDS, ['custom', 'y2k', 'pastel', 'noir', 'hyperpop']);
  for (const id of THEME_PACK_IDS) {
    const pack = getThemePack(id);
    assert.equal(pack.id, id);
    assert.equal(Array.isArray(pack.swatches), true);
    assert.equal(pack.swatches.length, 3);
    assert.ok(pack.cssVars && typeof pack.cssVars['--text'] === 'string');
    if (id !== 'custom') {
      assert.ok(pack.cssClass.startsWith('at-'));
      for (const k of MANAGED_THEME_KEYS) {
        assert.notEqual(pack.props[k], undefined, `Theme ${id} missing managed prop ${k}`);
      }
    }
  }
  assert.equal(normalizeThemePackId('Y2K'), 'y2k');
  assert.equal(normalizeThemePackId('unknown-pack'), 'custom');
});

test('resolveThemeTransition captures custom snapshot once and restores it cleanly on return to custom', () => {
  const userCustom = {
    autoaccent: true,
    accent: '1 0.3 0.43',
    filmlook: 'imax',
    fontpack: 'auto',
    geomdeco: true,
    geomdensity: 'balanced',
    geomsize: 100,
    geomambient: true,
    stickers: true,
    stickercut: true,
    stickerbeat: true,
    lightingrig: 'auto',
    atmosphere: 'auto',
    letterbox: 'auto',
    camstyle: 'editor',
    fxfilter: 'auto',
    chaos: 85,
    dim: 68,
    reactivity: 92,
    nolyricsstyle: 'auto',
    unrelatedSetting: 'keep-me',
  };

  // 1. Custom -> Noir (turns off stickers, switches to noir LUT + cinema font + rain)
  const toNoir = resolveThemeTransition({
    prevId: 'custom',
    nextId: 'noir',
    currentState: userCustom,
    snapshot: null,
  });
  assert.equal(toNoir.changed, true);
  assert.equal(toNoir.activeId, 'noir');
  assert.equal(toNoir.cssClass, 'at-noir');
  assert.equal(toNoir.patch.stickers, false);
  assert.equal(toNoir.patch.filmlook, 'noir');
  assert.equal(toNoir.patch.atmosphere, 'rain');
  assert.equal(toNoir.nextSnapshot.stickers, true);
  assert.equal(toNoir.nextSnapshot.autoaccent, true);
  assert.equal(toNoir.nextSnapshot.unrelatedSetting, undefined);

  // 2. Noir -> Pastel (preserves ORIGINAL custom snapshot, not Noir state!)
  const noirLiveState = { ...userCustom, ...toNoir.patch };
  const toPastel = resolveThemeTransition({
    prevId: 'noir',
    nextId: 'pastel',
    currentState: noirLiveState,
    snapshot: toNoir.nextSnapshot,
  });
  assert.equal(toPastel.activeId, 'pastel');
  assert.equal(toPastel.cssClass, 'at-pastel');
  assert.equal(toPastel.patch.filmlook, 'velvet');
  assert.equal(toPastel.patch.stickers, true);
  assert.equal(toPastel.nextSnapshot.filmlook, 'imax');
  assert.equal(toPastel.nextSnapshot.chaos, 85);

  // 3. Pastel -> Custom (restores original user settings & clears snapshot)
  const backCustom = resolveThemeTransition({
    prevId: 'pastel',
    nextId: 'custom',
    currentState: { ...noirLiveState, ...toPastel.patch },
    snapshot: toPastel.nextSnapshot,
  });
  assert.equal(backCustom.activeId, 'custom');
  assert.equal(backCustom.cssClass, '');
  assert.equal(backCustom.nextSnapshot, null);
  assert.equal(backCustom.patch.autoaccent, true);
  assert.equal(backCustom.patch.filmlook, 'imax');
  assert.equal(backCustom.patch.stickers, true);
  assert.equal(backCustom.patch.chaos, 85);
});

test('applyManualOverride lets individual user tweaks persist on top of active theme', () => {
  const noirState = {
    themePack: 'noir',
    ...THEME_PACKS.noir.props,
  };
  const tweaked = applyManualOverride(noirState, { stickers: true, dim: 55 });
  assert.equal(tweaked.themePack, 'noir');
  assert.equal(tweaked.stickers, true);
  assert.equal(tweaked.dim, 55);
  assert.equal(tweaked.filmlook, 'noir');
  assert.equal(tweaked.atmosphere, 'rain');
});

test('captureThemeSnapshot ignores missing keys and returns shallow copy', () => {
  const snap = captureThemeSnapshot({ dim: 60, stickers: false, extra: 123 });
  assert.deepEqual(snap, { dim: 60, stickers: false });
});
