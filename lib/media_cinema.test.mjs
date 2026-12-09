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
  // 16:9 HD thumbnail on 1440x900 desktop -> fullbleed
  const desktop169 = computeNoLyricsMediaLayout({ imgW: 1280, imgH: 720, vpW: 1440, vpH: 900, hasThumb: true });
  assert.equal(desktop169.mode, 'fullbleed');
  assert.equal(desktop169.bgSharpOpacity, 1);

  // 1:1 album cover on 1440x900 desktop -> showcase with exact 1:1 card and zero sharp bg ghosting
  const desktopSquare = computeNoLyricsMediaLayout({ imgW: 1000, imgH: 1000, vpW: 1440, vpH: 900, hasThumb: true });
  assert.equal(desktopSquare.mode, 'showcase');
  assert.equal(desktopSquare.bgSharpOpacity, 0);
  assert.ok(Math.abs(desktopSquare.cardW / desktopSquare.cardH - 1) < 0.02, 'square cover keeps 1:1 ratio');
  assert.ok(desktopSquare.cardW >= 360 && desktopSquare.cardW <= 560, 'desktop square card sized cleanly');

  // 16:9 video thumbnail on 390x844 mobile portrait -> showcase with exact 16:9 card
  const mobile169 = computeNoLyricsMediaLayout({ imgW: 1280, imgH: 720, vpW: 390, vpH: 844, hasThumb: true });
  assert.equal(mobile169.mode, 'showcase');
  assert.equal(mobile169.bgSharpOpacity, 0);
  assert.ok(Math.abs(mobile169.cardW / mobile169.cardH - 16 / 9) < 0.04, 'mobile card preserves 16:9 aspect');
  assert.ok(mobile169.cardW <= 390 * 0.84, 'mobile card stays inside viewport');

  // No thumbnail -> editorial typo mode
  const noArt = computeNoLyricsMediaLayout({ imgW: 0, imgH: 0, vpW: 1440, vpH: 900, hasThumb: false });
  assert.equal(noArt.mode, 'typo');
});

test('detectYtFramingCrop trims 4:3 letterbox and 16:9 Topic pillarbox while preserving true 16:9 videos', () => {
  // 4:3 hqdefault with black top/bottom bars -> clean 16:9 crop
  const lb = detectYtFramingCrop({
    w: 480,
    h: 360,
    rawUrl: 'https://i.ytimg.com/vi/9UrT1iIihnI/hqdefault.jpg',
    topLuma: 2,
    botLuma: 3,
    midLuma: 88,
  });
  assert.deepEqual(lb, { kind: 'letterbox', sx: 0, sy: 45, sw: 480, sh: 270 });

  // 16:9 maxresdefault Topic track (uniform solid dark maroon wings + detailed center square) -> clean 1:1 crop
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

  // True full-frame 16:9 music video (rich detail in side wings) -> kept full-frame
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

  // Non-YouTube 16:9 image -> untouched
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

