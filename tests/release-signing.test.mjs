import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const { applyReleaseSigning } = require('../plugins/withReleaseSigning.cjs');

const SAMPLE_BUILD_GRADLE = `android {
    signingConfigs {
        debug {
            storeFile file('debug.keystore')
            storePassword 'android'
            keyAlias 'androiddebugkey'
            keyPassword 'android'
        }
    }
    buildTypes {
        debug {
            signingConfig signingConfigs.debug
        }
        release {
            // Caution! In production, you need to generate your own keystore file.
            signingConfig signingConfigs.debug
            minifyEnabled false
        }
    }
}
`;

test('withReleaseSigning wires env-based release signingConfig idempotently with debug fallback', () => {
  const transformed = applyReleaseSigning(SAMPLE_BUILD_GRADLE);
  assert.match(transformed, /signingConfigs\s*\{[\s\S]*release\s*\{[\s\S]*LITTLE_LIGHT_KEYSTORE_PATH/);
  assert.match(transformed, /LITTLE_LIGHT_STORE_PASSWORD/);
  assert.match(transformed, /LITTLE_LIGHT_KEY_ALIAS/);
  assert.match(transformed, /LITTLE_LIGHT_KEY_PASSWORD/);
  assert.match(
    transformed,
    /release\s*\{[\s\S]*signingConfig System\.getenv\("LITTLE_LIGHT_KEYSTORE_PATH"\) \? signingConfigs\.release : signingConfigs\.debug/,
  );

  // Idempotent when applied twice.
  assert.equal(applyReleaseSigning(transformed), transformed);
});

test('app.json and package.json declare version 1.1.0, Android versionCode 2, and release signing plugin', () => {
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  const app = JSON.parse(readFileSync(new URL('../app.json', import.meta.url), 'utf8'));
  assert.equal(pkg.version, '1.1.0');
  assert.equal(app.expo.version, '1.1.0');
  assert.equal(app.expo.android.versionCode, 2);
  assert.ok(app.expo.plugins.includes('./plugins/withReleaseSigning.cjs'));
});

test('release-apk.yml requires release signing secrets, verifies non-debug signature via apksigner, and computes SHA-256', () => {
  const workflow = readFileSync(new URL('../.github/workflows/release-apk.yml', import.meta.url), 'utf8');
  for (const secret of [
    'ANDROID_KEYSTORE_BASE64',
    'ANDROID_STORE_PASSWORD',
    'ANDROID_KEY_ALIAS',
    'ANDROID_KEY_PASSWORD',
  ]) {
    assert.ok(workflow.includes(secret), `workflow must reference ${secret}`);
  }
  assert.match(workflow, /apksigner" verify --print-certs/);
  assert.match(workflow, /CN=Android Debug/);
  assert.match(workflow, /sha256sum/);
  assert.match(workflow, /gh release (create|upload)/);
});
