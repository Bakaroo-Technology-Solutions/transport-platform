const { expo } = require('./app.json');
const withIosAutomaticSigning = require('./plugins/withIosAutomaticSigning');
const withOptionalAndroidHardware = require('./plugins/withOptionalAndroidHardware');
const fs = require('fs');
const { execFileSync } = require('child_process');
function releaseId() {
  try { return process.env.APP_RELEASE_ID || process.env.GITHUB_SHA || execFileSync('git', ['rev-parse', '--short=12', 'HEAD'], { cwd: __dirname, encoding: 'utf8' }).trim(); }
  catch { return 'development'; }
}
const path = require('path');

function getExpoProjectId() {
  const candidate =
    process.env.EXPO_PUBLIC_EXPO_PROJECT_ID ||
    process.env.EXPO_PUBLIC_EAS_PROJECT_ID ||
    process.env.EAS_PROJECT_ID ||
    expo.extra?.eas?.projectId ||
    '';

  const normalized = candidate.trim();
  return normalized.length > 0 ? normalized : undefined;
}

function resolveAndroidGoogleServicesFile() {
  const candidates = [
    process.env.EXPO_ANDROID_GOOGLE_SERVICES_FILE,
    process.env.GOOGLE_SERVICES_JSON,
    './google-services.json',
    './android/app/google-services.json',
  ];

  for (const candidate of candidates) {
    if (!candidate) {
      continue;
    }

    const normalizedCandidate = candidate.trim();
    if (!normalizedCandidate) {
      continue;
    }

    const absoluteCandidate = path.isAbsolute(normalizedCandidate)
      ? normalizedCandidate
      : path.resolve(__dirname, normalizedCandidate);

    if (fs.existsSync(absoluteCandidate)) {
      return path.relative(__dirname, absoluteCandidate);
    }
  }

  return undefined;
}

function resolveIosGoogleServicesFile() {
  const candidates = [
    process.env.EXPO_IOS_GOOGLE_SERVICES_FILE,
    process.env.GOOGLE_SERVICES_INFO_PLIST,
    './GoogleService-Info.plist',
    './ios/GoogleService-Info.plist',
  ];

  for (const candidate of candidates) {
    if (!candidate) {
      continue;
    }

    const normalizedCandidate = candidate.trim();
    if (!normalizedCandidate) {
      continue;
    }

    const absoluteCandidate = path.isAbsolute(normalizedCandidate)
      ? normalizedCandidate
      : path.resolve(__dirname, normalizedCandidate);

    if (fs.existsSync(absoluteCandidate)) {
      return path.relative(__dirname, absoluteCandidate);
    }
  }

  return undefined;
}

function normalizeApiBaseUrl(value) {
  const resolved = (value || '').trim();
  if (!resolved) {
    return 'https://transport.bakaroo.com/api';
  }
  return resolved.endsWith('/') ? resolved.slice(0, -1) : resolved;
}

module.exports = () => {
  const googleMapsApiKey = (process.env.GOOGLE_MAPS_API_KEY || '').trim();
  const apiBaseUrl = normalizeApiBaseUrl(
    process.env.EXPO_PUBLIC_API_BASE_URL ||
      process.env.API_BASE_URL ||
      expo.extra?.apiBaseUrl ||
      'https://transport.bakaroo.com/api',
  );
  const simulatorSessionStorage =
    (process.env.EXPO_PUBLIC_SIMULATOR_SESSION_STORAGE || '').trim().toLowerCase() === 'true'
      ? 'true'
      : 'false';
  const projectId = getExpoProjectId();
  const appleTeamId = (
    process.env.EXPO_APPLE_TEAM_ID ||
    expo.ios?.appleTeamId ||
    ''
  ).trim();
  const androidGoogleServicesFile = resolveAndroidGoogleServicesFile();
  const iosGoogleServicesFile = resolveIosGoogleServicesFile();

  return {
    ...expo,
    ios: {
      ...(expo.ios || {}),
      ...(appleTeamId ? { appleTeamId } : {}),
      ...(iosGoogleServicesFile
        ? { googleServicesFile: iosGoogleServicesFile }
        : {}),
    },
    android: {
      ...(expo.android || {}),
      ...(androidGoogleServicesFile
        ? { googleServicesFile: androidGoogleServicesFile }
        : {}),
    },
    plugins: [
      ['expo-build-properties', {
        ios: { enableSceneSupport: true },
        android: { usesCleartextTraffic: process.env.TRANSPORT_ALLOW_CLEARTEXT === 'true' },
      }],
      ...(expo.plugins || []),
      ...(googleMapsApiKey
        ? [[
            'react-native-maps',
            {
              iosGoogleMapsApiKey: googleMapsApiKey,
              androidGoogleMapsApiKey: googleMapsApiKey,
            },
          ]]
        : []),
      withIosAutomaticSigning,
      withOptionalAndroidHardware,
    ],
    extra: {
      ...(expo.extra || {}),
      releaseId: releaseId(),
      apiBaseUrl,
      localBackendEnabled: process.env.TRANSPORT_LOCAL_BACKEND === 'true',
      simulatorSessionStorage,
      eas: {
        ...((expo.extra && expo.extra.eas) || {}),
        ...(projectId ? { projectId } : {}),
      },
    },
  };
};
