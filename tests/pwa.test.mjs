import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildPwa, CACHE_PREFIX, collectPrecacheFiles } from '../scripts/build-pwa.mjs';

test('public web app manifest declares standalone PWA metadata and valid icons', () => {
  const manifest = JSON.parse(readFileSync(new URL('../public/manifest.webmanifest', import.meta.url), 'utf8'));
  assert.equal(manifest.name, 'Little Light');
  assert.equal(manifest.short_name, 'Little Light');
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.start_url, './');
  assert.equal(manifest.scope, './');
  assert.equal(manifest.background_color, '#0c0a0b');
  assert.equal(manifest.theme_color, '#0c0a0b');

  const sizes = new Set(manifest.icons.map(icon => `${icon.sizes}:${icon.purpose}`));
  assert.ok(sizes.has('192x192:any'));
  assert.ok(sizes.has('512x512:any'));
  assert.ok(sizes.has('192x192:maskable'));
  assert.ok(sizes.has('512x512:maskable'));

  for (const icon of manifest.icons) {
    const iconFile = readFileSync(new URL(`../public/${icon.src.replace(/^\.\//, '')}`, import.meta.url));
    assert.deepEqual([...iconFile.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
  }
});

test('public HTML shell links manifest, Apple touch icon, and standalone viewport', () => {
  const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  assert.match(html, /viewport-fit=cover/);
  assert.match(html, /rel="manifest"\s+href="\.\/manifest\.webmanifest"/);
  assert.match(html, /rel="apple-touch-icon"[^>]*href="\.\/icons\/apple-touch-icon\.png"/);
  assert.match(html, /name="apple-mobile-web-app-capable"\s+content="yes"/);
  assert.match(html, /name="apple-mobile-web-app-status-bar-style"\s+content="black-translucent"/);
});

test('buildPwa generates a content-hashed service worker excluding metadata and updating on edits', () => {
  const dir = mkdtempSync(join(tmpdir(), 'little-light-pwa-'));
  try {
    mkdirSync(join(dir, 'icons'), { recursive: true });
    mkdirSync(join(dir, '_expo/static/js/web'), { recursive: true });
    mkdirSync(join(dir, 'assets/sounds'), { recursive: true });

    writeFileSync(join(dir, 'index.html'), '<!doctype html><title>Little Light</title>');
    writeFileSync(join(dir, 'manifest.webmanifest'), JSON.stringify({
      name: 'Little Light',
      icons: [{ src: './icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
    }));
    writeFileSync(join(dir, 'icons/icon-192.png'), 'png-bytes');
    writeFileSync(join(dir, '_expo/static/js/web/index-111.js'), 'console.log("v1")');
    writeFileSync(join(dir, 'assets/sounds/white.wav'), 'wav-bytes');
    writeFileSync(join(dir, '_headers'), '/sw.js\n  Cache-Control: no-cache\n');
    writeFileSync(join(dir, 'metadata.json'), '{}');
    writeFileSync(join(dir, '_expo/static/js/web/index-111.js.map'), '{}');

    const files = collectPrecacheFiles(dir);
    assert.deepEqual(files, [
      './',
      './_expo/static/js/web/index-111.js',
      './assets/sounds/white.wav',
      './icons/icon-192.png',
      './manifest.webmanifest',
    ]);

    const first = buildPwa(dir);
    assert.ok(first.cacheName.startsWith(CACHE_PREFIX));
    const sw1 = readFileSync(first.swPath, 'utf8');
    assert.ok(sw1.includes(first.cacheName));
    assert.ok(sw1.includes('./assets/sounds/white.wav'));
    assert.ok(!sw1.includes('_headers'));
    assert.ok(!sw1.includes('metadata.json'));
    assert.ok(!sw1.includes('.js.map'));

    // Changing any asset produces a new cache version so deploys replace old caches.
    writeFileSync(join(dir, '_expo/static/js/web/index-111.js'), 'console.log("v2")');
    const second = buildPwa(dir);
    assert.notEqual(second.cacheName, first.cacheName);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
