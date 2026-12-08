import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractYtIdFromUrl,
  getYtThumbCandidates,
  upgradeArtworkUrl,
  isValidThumbDimensions,
  shouldUpgradeThumb,
  computeNoLyricsMediaLayout,
} from './media_cinema.mjs';

test('extractYtIdFromUrl and getYtThumbCandidates prioritize HD 16:9 YouTube thumbnails', () => {
  assert.equal(
    extractYtIdFromUrl('https://i.ytimg.com/vi/9UrT1iIihnI/hqdefault.jpg'),
    '9UrT1iIihnI'
  );
  assert.equal(
    extractYtIdFromUrl('https://music.youtube.com/watch?v=9UrT1iIihnI'),
    '9UrT1iIihnI'
  );
  const cands = getYtThumbCandidates('https://i.ytimg.com/vi/9UrT1iIihnI/hqdefault.jpg');
  assert.deepEqual(cands, [
    'https://i.ytimg.com/vi/9UrT1iIihnI/maxresdefault.jpg',
    'https://i.ytimg.com/vi/9UrT1iIihnI/hq720.jpg',
    'https://i.ytimg.com/vi/9UrT1iIihnI/sddefault.jpg',
    'https://i.ytimg.com/vi/9UrT1iIihnI/hqdefault.jpg',
  ]);
});

test('upgradeArtworkUrl upgrades iTunes, Deezer, NetEase, and YouTube cover URLs to HD', () => {
  assert.equal(
    upgradeArtworkUrl('https://is1-ssl.mzstatic.com/image/thumb/Music126/v4/ab/cd/100x100bb.jpg'),
    'https://is1-ssl.mzstatic.com/image/thumb/Music126/v4/ab/cd/1200x1200bb.jpg'
  );
  assert.equal(
    upgradeArtworkUrl('https://e-cdns-images.dzcdn.net/images/cover/abc/250x250-000000-80-0-0.jpg'),
    'https://e-cdns-images.dzcdn.net/images/cover/abc/1000x1000-000000-80-0-0.jpg'
  );
  assert.equal(
    upgradeArtworkUrl('https://p2.music.126.net/xyz/123.jpg'),
    'https://p2.music.126.net/xyz/123.jpg?param=1200y1200'
  );
  assert.equal(
    upgradeArtworkUrl('https://i.ytimg.com/vi/9UrT1iIihnI/hqdefault.jpg'),
    'https://i.ytimg.com/vi/9UrT1iIihnI/maxresdefault.jpg'
  );
});

test('isValidThumbDimensions rejects YouTube 120x90 placeholder and tiny icons', () => {
  assert.equal(isValidThumbDimensions(120, 90, 'https://i.ytimg.com/vi/abc/maxresdefault.jpg'), false);
  assert.equal(isValidThumbDimensions(48, 48, 'https://example.com/a.jpg'), false);
  assert.equal(isValidThumbDimensions(1280, 720, 'https://i.ytimg.com/vi/abc/maxresdefault.jpg'), true);
});

test('shouldUpgradeThumb upgrades blurry SMTC or legacy 4:3 YT thumbs while keeping true HD covers', () => {
  assert.equal(shouldUpgradeThumb(0, 0, 1000, 1000), true);
  assert.equal(shouldUpgradeThumb(200, 200, 1200, 1200), true);
  assert.equal(
    shouldUpgradeThumb(480, 360, 1000, 1000, 'https://i.ytimg.com/vi/9UrT1iIihnI/hqdefault.jpg'),
    true
  );
  assert.equal(
    shouldUpgradeThumb(1280, 720, 1000, 1000, 'https://i.ytimg.com/vi/9UrT1iIihnI/maxresdefault.jpg'),
    false
  );
});

test('computeNoLyricsMediaLayout preserves aspect ratio without stretching across desktop and mobile', () => {
  // 16:9 HD video thumbnail on 1440x900 desktop -> fullbleed aspect-matched fill
  const desktopWide = computeNoLyricsMediaLayout({
    imgW: 1280,
    imgH: 720,
    vpW: 1440,
    vpH: 900,
    hasThumb: true,
  });
  assert.equal(desktopWide.mode, 'fullbleed');
  assert.equal(desktopWide.bgSharpOpacity, 1);

  // 1:1 square album cover on 1440x900 desktop -> showcase card with exact 1:1 ratio
  const desktopSquare = computeNoLyricsMediaLayout({
    imgW: 1000,
    imgH: 1000,
    vpW: 1440,
    vpH: 900,
    hasThumb: true,
  });
  assert.equal(desktopSquare.mode, 'showcase');
  assert.equal(desktopSquare.cardW, desktopSquare.cardH);
  assert.ok(desktopSquare.cardW >= 300 && desktopSquare.cardW <= 600);

  // 16:9 HD video thumbnail on 390x844 mobile portrait -> showcase card preserving 16:9 without cropping/stretching
  const mobileWide = computeNoLyricsMediaLayout({
    imgW: 1280,
    imgH: 720,
    vpW: 390,
    vpH: 844,
    hasThumb: true,
  });
  assert.equal(mobileWide.mode, 'showcase');
  assert.ok(Math.abs(mobileWide.cardW / mobileWide.cardH - 16 / 9) < 0.02);
  assert.ok(mobileWide.cardW <= 390 * 0.86);

  // Missing thumbnail -> pure editorial typography mode
  const noThumb = computeNoLyricsMediaLayout({
    imgW: 0,
    imgH: 0,
    vpW: 1440,
    vpH: 900,
    hasThumb: false,
  });
  assert.equal(noThumb.mode, 'typo');
});
