const { withAppBuildGradle } = require('expo/config-plugins');

const RELEASE_SIGNING_BLOCK = `        release {
            if (System.getenv("LITTLE_LIGHT_KEYSTORE_PATH")) {
                storeFile file(System.getenv("LITTLE_LIGHT_KEYSTORE_PATH"))
                storePassword System.getenv("LITTLE_LIGHT_STORE_PASSWORD")
                keyAlias System.getenv("LITTLE_LIGHT_KEY_ALIAS")
                keyPassword System.getenv("LITTLE_LIGHT_KEY_PASSWORD")
            }
        }`;

const RELEASE_SIGNING_ASSIGNMENT =
  'signingConfig System.getenv("LITTLE_LIGHT_KEYSTORE_PATH") ? signingConfigs.release : signingConfigs.debug';

/**
 * Pure transformer that wires optional env-var-driven release keystore signing
 * into Expo's generated android/app/build.gradle. When LITTLE_LIGHT_KEYSTORE_PATH
 * is unset (e.g. local dev or PR builds), Gradle falls back to debug signing;
 * release CI strictly requires the release keystore and verifies via apksigner.
 */
function applyReleaseSigning(buildGradle) {
  let contents = buildGradle;

  if (!contents.includes('LITTLE_LIGHT_KEYSTORE_PATH')) {
    const debugConfigPattern = /(signingConfigs\s*\{\s*debug\s*\{[\s\S]*?\n\s*\})/m;
    if (!debugConfigPattern.test(contents)) {
      throw new Error('Could not locate signingConfigs.debug block in android/app/build.gradle');
    }
    contents = contents.replace(debugConfigPattern, `$1\n${RELEASE_SIGNING_BLOCK}`);
  }

  const releaseBuildTypePattern =
    /(buildTypes\s*\{[\s\S]*?release\s*\{[\s\S]*?)signingConfig\s+signingConfigs\.debug/m;
  if (releaseBuildTypePattern.test(contents)) {
    contents = contents.replace(releaseBuildTypePattern, `$1${RELEASE_SIGNING_ASSIGNMENT}`);
  } else if (!contents.includes(RELEASE_SIGNING_ASSIGNMENT)) {
    throw new Error('Could not locate buildTypes.release signingConfig in android/app/build.gradle');
  }

  return contents;
}

function withReleaseSigning(config) {
  return withAppBuildGradle(config, (mod) => {
    if (mod.modResults.language !== 'groovy') {
      throw new Error(`Unsupported build.gradle language: ${mod.modResults.language}`);
    }
    mod.modResults.contents = applyReleaseSigning(mod.modResults.contents);
    return mod;
  });
}

module.exports = withReleaseSigning;
module.exports.applyReleaseSigning = applyReleaseSigning;
