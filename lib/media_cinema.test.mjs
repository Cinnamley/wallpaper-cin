import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractYtIdFromUrl,
  getYtThumbCandidates,
  upgradeArtworkUrl,
  isValidThumbDimensions,
  shouldUpgradeThumb,
  computeNoLyricsMediaLayout,
  detectYtFramingCrop,
  computeNoLyricsDirectorShot,
  formatCinemaTimecode,
  resolveNoLyricsStageState,
  isLyricPositionInGap,
  resolveNoLyricsLayerMode,
  computeSpecularSheen,
  computeAdaptiveParticleBudget,
} from './media_cinema.mjs';

test('extractYtIdFromUrl and getYtThumbCandidates prioritize HD 16:9 YouTube thumbnails', () => {
  assert.equal(extractYtIdFromUrl('https://i.ytimg.com/vi/9UrT1iIihnI/hqdefault.jpg'), '9UrT1iIihnI');
  assert.equal(extractYtIdFromUrl('https://music.youtube.com/watch?v=9UrT1iIihnI&list=RD'), '9UrT1iIihnI');
  assert.equal(extractYtIdFromUrl('https://youtu.be/9UrT1iIihnI'), '9UrT1iIihnI');
  assert.equal(extractYtIdFromUrl('https://example.com/cover.jpg'), '');

  const cands = getYtThumbCandidates('https://i.ytimg.com/vi/9UrT1iIihnI/hqdefault.jpg');
  assert.deepEqual(cands, [
    'https://i.ytimg.com/vi/9UrT1iIihnI/maxresdefault.jpg',
    'https://i.ytimg.com/vi/9UrT1iIihnI/hq720.jpg',
    'https://i.ytimg.com/vi/9UrT1iIihnI/sddefault.jpg',
    'https://i.ytimg.com/vi/9UrT1iIihnI/hqdefault.jpg',
  ]);
});

test('upgradeArtworkUrl upgrades iTunes, Deezer, NetEase, Google, and YouTube cover URLs to HD', () => {
  assert.equal(
    upgradeArtworkUrl('https://is1-ssl.mzstatic.com/image/thumb/Music126/v4/aa/bb/cc/source/100x100bb.jpg'),
    'https://is1-ssl.mzstatic.com/image/thumb/Music126/v4/aa/bb/cc/source/1200x1200bb.jpg'
  );
  assert.equal(
    upgradeArtworkUrl('https://e-cdns-images.dzcdn.net/images/cover/abc123/250x250-000000-80-0-0.jpg'),
    'https://e-cdns-images.dzcdn.net/images/cover/abc123/1000x1000-000000-80-0-0.jpg'
  );
  assert.equal(
    upgradeArtworkUrl('https://p1.music.126.net/xyz/12345.jpg?param=130y130'),
    'https://p1.music.126.net/xyz/12345.jpg?param=1200y1200'
  );
  assert.equal(
    upgradeArtworkUrl('https://lh3.googleusercontent.com/abc123=w120-h120-l90-rj'),
    'https://lh3.googleusercontent.com/abc123=w1200-h1200-l90-rj'
  );
  assert.equal(
    upgradeArtworkUrl('https://i.ytimg.com/vi/9UrT1iIihnI/hqdefault.jpg'),
    'https://i.ytimg.com/vi/9UrT1iIihnI/maxresdefault.jpg'
  );
});

test('isValidThumbDimensions rejects YouTube 120x90 placeholder and tiny icons', () => {
  assert.equal(isValidThumbDimensions(120, 90, 'https://i.ytimg.com/vi/abc12345678/maxresdefault.jpg'), false);
  assert.equal(isValidThumbDimensions(32, 32, 'https://example.com/icon.png'), false);
  assert.equal(isValidThumbDimensions(1280, 720, 'https://i.ytimg.com/vi/abc12345678/maxresdefault.jpg'), true);
  assert.equal(isValidThumbDimensions(1000, 1000, 'https://e-cdns-images.dzcdn.net/images/cover/x/1000x1000.jpg'), true);
});

test('shouldUpgradeThumb upgrades blurry SMTC or legacy 4:3 YT thumbs while keeping true HD covers', () => {
  assert.equal(shouldUpgradeThumb(200, 200, 1200, 1200), true);
  assert.equal(shouldUpgradeThumb(320, 180, 1000, 1000), true);
  assert.equal(
    shouldUpgradeThumb(480, 360, 1280, 720, 'https://i.ytimg.com/vi/9UrT1iIihnI/hqdefault.jpg'),
    true
  );
  // Already true HD 1280x720 or 1000x1000: keep without redundant downgrade/swap
  assert.equal(shouldUpgradeThumb(1280, 720, 1000, 1000), false);
  assert.equal(shouldUpgradeThumb(1000, 1000, 1200, 1200), false);
});

test('computeNoLyricsMediaLayout preserves aspect ratio without stretching across desktop and mobile', () => {
  // 16:9 HD thumbnail on 1440x900 desktop -> fullbleed with horizon visualizer and no vinyl
  const desktop169 = computeNoLyricsMediaLayout({ imgW: 1280, imgH: 720, vpW: 1440, vpH: 900, hasThumb: true });
  assert.equal(desktop169.mode, 'fullbleed');
  assert.equal(desktop169.bgSharpOpacity, 1);
  assert.equal(desktop169.showVinyl, false);
  assert.equal(desktop169.vizStyle, 'horizon');

  // 1:1 album cover on 1440x900 desktop -> showcase with exact 1:1 card, vinyl disc, and radial visualizer
  const desktopSquare = computeNoLyricsMediaLayout({ imgW: 1000, imgH: 1000, vpW: 1440, vpH: 900, hasThumb: true });
  assert.equal(desktopSquare.mode, 'showcase');
  assert.equal(desktopSquare.bgSharpOpacity, 0);
  assert.equal(desktopSquare.showVinyl, true);
  assert.equal(desktopSquare.vizStyle, 'radial');
  assert.ok(Math.abs(desktopSquare.cardW / desktopSquare.cardH - 1) < 0.02, 'square cover keeps 1:1 ratio');
  assert.ok(desktopSquare.cardW >= 360 && desktopSquare.cardW <= 540, 'desktop square card sized cleanly');

  // 16:9 video thumbnail on 390x844 mobile portrait -> showcase with exact 16:9 card, no vinyl
  const mobile169 = computeNoLyricsMediaLayout({ imgW: 1280, imgH: 720, vpW: 390, vpH: 844, hasThumb: true });
  assert.equal(mobile169.mode, 'showcase');
  assert.equal(mobile169.bgSharpOpacity, 0);
  assert.equal(mobile169.showVinyl, false);
  assert.ok(Math.abs(mobile169.cardW / mobile169.cardH - 16 / 9) < 0.04, 'mobile card preserves 16:9 aspect');
  assert.ok(mobile169.cardW <= 390 * 0.84, 'mobile card stays inside viewport');

  // No thumbnail -> editorial typo mode
  const noArt = computeNoLyricsMediaLayout({ imgW: 0, imgH: 0, vpW: 1440, vpH: 900, hasThumb: false });
  assert.equal(noArt.mode, 'typo');
  assert.equal(noArt.showVinyl, false);
});

test('detectYtFramingCrop trims 4:3 letterbox and 16:9 Topic pillarbox while preserving true 16:9 videos', () => {
  const lb = detectYtFramingCrop({
    w: 480,
    h: 360,
    rawUrl: 'https://i.ytimg.com/vi/9UrT1iIihnI/hqdefault.jpg',
    topLuma: 2,
    botLuma: 3,
    midLuma: 88,
  });
  assert.deepEqual(lb, { kind: 'letterbox', sx: 0, sy: 45, sw: 480, sh: 270 });

  const pb = detectYtFramingCrop({
    w: 1280,
    h: 720,
    rawUrl: 'https://i.ytimg.com/vi/9UrT1iIihnI/maxresdefault.jpg',
    leftVar: 1.4,
    rightVar: 1.6,
    midVar: 42.5,
    wingDiff: 1.2,
    centerWingDiff: 34,
    seamDiff: 28,
  });
  assert.ok(pb && pb.kind === 'pillarbox', 'detects 16:9 Topic pillarbox');
  assert.equal(pb.sw, pb.sh, 'cropped pillarbox artwork is exact 1:1 square');
  assert.ok(pb.sx >= 280 && pb.sw >= 712 && pb.sw <= 720);

  const mv = detectYtFramingCrop({
    w: 1280,
    h: 720,
    rawUrl: 'https://i.ytimg.com/vi/abc12345678/maxresdefault.jpg',
    leftVar: 26.4,
    rightVar: 31.2,
    midVar: 38.0,
    wingDiff: 22.0,
    centerWingDiff: 19.0,
    seamDiff: 9.0,
  });
  assert.equal(mv, null);

  const nonYt = detectYtFramingCrop({
    w: 1280,
    h: 720,
    rawUrl: 'https://example.com/banner.jpg',
    leftVar: 0,
    rightVar: 0,
    midVar: 40,
    wingDiff: 0,
    centerWingDiff: 40,
    seamDiff: 40,
  });
  assert.equal(nonYt, null);
});

test('computeNoLyricsDirectorShot produces dramatic yet bounded 3D angles for showcase, fullbleed, and portrait', () => {
  const deskShow = computeNoLyricsDirectorShot({ shotIdx: 0, mode: 'showcase', portrait: false, isDrop: false, cinemaK: 1, camAngle: 1 });
  assert.equal(deskShow.shot, 'heroOrbit');
  assert.ok(Math.abs(deskShow.ry) >= 10 && Math.abs(deskShow.ry) <= 16.5, 'dramatic desktop showcase yaw');
  assert.ok(deskShow.z >= 20, 'meaningful 3D Z parallax');

  const deskFull = computeNoLyricsDirectorShot({ shotIdx: 3, mode: 'fullbleed', portrait: false, isDrop: true, cinemaK: 1, camAngle: 1 });
  assert.ok(Math.abs(deskFull.rx) <= 5.8 && Math.abs(deskFull.ry) <= 8.2 && Math.abs(deskFull.rz) <= 3.2, 'fullbleed angles stay within safe overscan bounds');
  assert.equal(deskFull.holdMs, 3800);

  const portShow = computeNoLyricsDirectorShot({ shotIdx: 1, mode: 'showcase', portrait: true, isDrop: false, cinemaK: 1, camAngle: 1 });
  assert.ok(Math.abs(portShow.ry) <= 8.2 && Math.abs(portShow.rz) <= 3.2, 'portrait stays centered and calm');
});

test('formatCinemaTimecode formats clean tabular timestamps safely', () => {
  assert.equal(formatCinemaTimecode(74.8, 222), '01:14 / 03:42');
  assert.equal(formatCinemaTimecode(-5, 180), '00:00 / 03:00');
  assert.equal(formatCinemaTimecode(999, 120), '02:00 / 02:00');
  assert.equal(formatCinemaTimecode(65, 0), '01:05');
});

test('resolveNoLyricsStageState prevents kinetic title text transitions on songs without lyrics even during fetch retries', () => {
  // Initial fetch on an instrumental/no-lyrics track: No-Lyrics stage stays active, kinetic title fallback blocked
  assert.deepEqual(
    resolveNoLyricsStageState({ title: 'Spellcaster!', hidden: false, clockMode: false, hasLyrics: false, fetching: true }),
    { noLyricsMode: true, allowKineticTitleFallback: false }
  );
  // After fetch finishes with no lyrics
  assert.deepEqual(
    resolveNoLyricsStageState({ title: 'Spellcaster!', hidden: false, clockMode: false, hasLyrics: false, fetching: false }),
    { noLyricsMode: true, allowKineticTitleFallback: false }
  );
  // Explicitly hidden lyrics
  assert.deepEqual(
    resolveNoLyricsStageState({ title: 'Track', hidden: true, clockMode: false, hasLyrics: true, fetching: false }),
    { noLyricsMode: true, allowKineticTitleFallback: false }
  );
  // Synced lyrics loaded -> exit No-Lyrics mode cleanly
  assert.deepEqual(
    resolveNoLyricsStageState({ title: 'Track', hidden: false, clockMode: false, hasLyrics: true, fetching: false }),
    { noLyricsMode: false, allowKineticTitleFallback: true }
  );
  // Idle clock overrides everything
  assert.deepEqual(
    resolveNoLyricsStageState({ title: 'Spellcaster!', hidden: false, clockMode: true, hasLyrics: false, fetching: false }),
    { noLyricsMode: false, allowKineticTitleFallback: false }
  );
});

test('computeNoLyricsMediaLayout honors explicit stage styles (vinyl, poster, cinema, minimal) and auto square vinyl', () => {
  // Square 716x716 cover on 1072x900 Studio viewport auto-selects 3D Vinyl Showcase instead of stretching fullbleed
  const studioSq = computeNoLyricsMediaLayout({ imgW: 716, imgH: 716, vpW: 1072, vpH: 900, hasThumb: true, style: 'auto' });
  assert.equal(studioSq.mode, 'showcase');
  assert.equal(studioSq.stageStyle, 'vinyl');
  assert.equal(studioSq.showVinyl, true);

  // Explicit cinema style forces fullbleed even on square cover
  const forcedCinema = computeNoLyricsMediaLayout({ imgW: 716, imgH: 716, vpW: 1072, vpH: 900, hasThumb: true, style: 'cinema' });
  assert.equal(forcedCinema.mode, 'fullbleed');
  assert.equal(forcedCinema.stageStyle, 'cinema');
  assert.equal(forcedCinema.showVinyl, false);

  // Explicit poster style hides vinyl disc while keeping 3D framed poster plate
  const forcedPoster = computeNoLyricsMediaLayout({ imgW: 716, imgH: 716, vpW: 1440, vpH: 900, hasThumb: true, style: 'poster' });
  assert.equal(forcedPoster.mode, 'showcase');
  assert.equal(forcedPoster.stageStyle, 'poster');
  assert.equal(forcedPoster.showVinyl, false);

  // Explicit minimal style turns off canvas radial viz for a clean editorial frame
  const forcedMinimal = computeNoLyricsMediaLayout({ imgW: 716, imgH: 716, vpW: 1440, vpH: 900, hasThumb: true, style: 'minimal' });
  assert.equal(forcedMinimal.mode, 'showcase');
  assert.equal(forcedMinimal.stageStyle, 'minimal');
  assert.equal(forcedMinimal.vizStyle, 'none');
});

test('computeSpecularSheen and computeAdaptiveParticleBudget enforce physical coupling and 60 FPS cap', () => {
  const sheenL = computeSpecularSheen({ rx: 6, ry: -12, bass: 0.8, energy: 0.6, rig: 'studio' });
  const sheenR = computeSpecularSheen({ rx: 6, ry: 12, bass: 0.8, energy: 0.6, rig: 'studio' });
  assert.ok(sheenL.shiftPct < 0 && sheenR.shiftPct > 0, 'sheen shift tracks 3D camera yaw direction');
  assert.ok(sheenL.opacity > 0.2 && sheenL.opacity <= 0.68);
  assert.equal(computeSpecularSheen({ rx: 10, ry: 10, bass: 1, rig: 'off' }).opacity, 0);

  assert.equal(computeAdaptiveParticleBudget({ baseCount: 48, avgFrameMs: 16.5, lowPower: false, rig: 'auto' }), 32);
  assert.ok(computeAdaptiveParticleBudget({ baseCount: 32, avgFrameMs: 28, lowPower: false, rig: 'auto' }) < 20);
  assert.equal(computeAdaptiveParticleBudget({ baseCount: 32, avgFrameMs: 16, lowPower: true, rig: 'auto' }), 0);
});

test('isLyricPositionInGap and resolveNoLyricsLayerMode bring No-Lyrics to foreground in gaps and blur it behind active lyrics', () => {
  const lines = [
    { t: 12, text: 'First lyric line here' },
    { t: 16, text: '' },
    { t: 30, text: 'Second verse starts now' },
    { t: 52, text: 'After a long solo' },
  ];

  // Intro before line 0 -> instrumental gap -> crisp foreground
  assert.equal(isLyricPositionInGap({ lines, idx: -1, pos: 5 }), true);
  assert.equal(
    resolveNoLyricsLayerMode({ title: 'Track', hasLyrics: true, lyricEmpty: true }).mode,
    'foreground'
  );

  // Active lyric line singing -> NOT in gap -> softly blurred backdrop behind lyrics
  assert.equal(isLyricPositionInGap({ lines, idx: 0, pos: 13.5 }), false);
  const activeState = resolveNoLyricsLayerMode({ title: 'Track', hasLyrics: true, lyricEmpty: false });
  assert.equal(activeState.mode, 'backdrop');
  assert.equal(activeState.backdropMode, true);
  assert.equal(activeState.noLyricsMode, false);

  // Explicit empty line in LRC -> foreground No-Lyrics
  assert.equal(isLyricPositionInGap({ lines, idx: 1, pos: 20 }), true);

  // Long instrumental solo between line 2 (30s) and line 3 (52s)
  assert.equal(isLyricPositionInGap({ lines, idx: 2, pos: 31.5 }), false);
  assert.equal(isLyricPositionInGap({ lines, idx: 2, pos: 41.0 }), true);
  // Hand-off right before next line enters
  assert.equal(isLyricPositionInGap({ lines, idx: 2, pos: 51.7 }), false);

  // Outro well after final line ends
  assert.equal(isLyricPositionInGap({ lines, idx: 3, pos: 54 }), false);
  assert.equal(isLyricPositionInGap({ lines, idx: 3, pos: 64 }), true);

  // Clock mode turns off both foreground and backdrop
  assert.equal(
    resolveNoLyricsLayerMode({ title: 'Track', clockMode: true, hasLyrics: true, lyricEmpty: false }).mode,
    'off'
  );
});

test('computeNoLyricsMediaLayout enables 3D Vinyl on portrait mobile square covers and preserves aspect on compact Studio panes', () => {
  // 1:1 album cover on 390x844 mobile portrait -> Vinyl 3D enabled with safe room for protruding disc
  const phoneSq = computeNoLyricsMediaLayout({ imgW: 1000, imgH: 1000, vpW: 390, vpH: 844, hasThumb: true, style: 'auto' });
  assert.equal(phoneSq.mode, 'showcase');
  assert.equal(phoneSq.stageStyle, 'vinyl');
  assert.equal(phoneSq.showVinyl, true);
  assert.equal(phoneSq.vizStyle, 'radial');
  assert.ok(Math.abs(phoneSq.cardW / phoneSq.cardH - 1) < 0.02, 'portrait vinyl cover stays exact 1:1');
  assert.ok(phoneSq.cardW * 1.4 <= 390 * 0.9, 'sleeve + vinyl disc fits comfortably inside 390px phone width');

  // 1:1 cover inside 390x371 mobile Studio iframe -> Vinyl 3D enabled and sized cleanly without overflow
  const studioMobileSq = computeNoLyricsMediaLayout({ imgW: 1000, imgH: 1000, vpW: 390, vpH: 371, hasThumb: true, style: 'auto' });
  assert.equal(studioMobileSq.mode, 'showcase');
  assert.equal(studioMobileSq.showVinyl, true);
  assert.ok(studioMobileSq.cardW >= 88 && studioMobileSq.cardW <= 130);
  assert.equal(studioMobileSq.cardW, studioMobileSq.cardH);

  // 16:9 cover inside 390x371 mobile Studio iframe -> preserves 16:9 without distortion
  const studioMobile169 = computeNoLyricsMediaLayout({ imgW: 1280, imgH: 720, vpW: 390, vpH: 371, hasThumb: true, style: 'poster' });
  assert.equal(studioMobile169.mode, 'showcase');
  assert.ok(Math.abs(studioMobile169.cardW / studioMobile169.cardH - 16 / 9) < 0.05);
});






