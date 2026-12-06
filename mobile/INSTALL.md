# Mobile installation

The mobile app uses Expo SDK 57. Android and iOS native projects are generated
with Expo prebuild and are ignored by Git. Run commands from `mobile/`.

## Prerequisites

- Node.js 20.19+, 22.13+, or 24+
- A backend on port 8082 only when explicitly using `--env local`
- Android: Android Studio, SDK 35, platform tools, an emulator or USB-debug-enabled device, and JDK 17
- iOS: macOS, Xcode, CocoaPods, and an installed simulator runtime
- Physical iOS: Apple Development signing identity, Team ID, trusted device, and Developer Mode

Check the local toolchains:

```bash
npm run setup:check
```

Install dependencies and generate native projects:

For a clean JavaScript install, run `npm ci` from `mobile/`. The checked-in
`.npmrc` enables `legacy-peer-deps`, matching the resolution used for the
lockfile and native setup scripts. Keep this configuration with the lockfile
so local installs and GitHub Actions use the same dependency tree.

```bash
npx expo prebuild --platform ios
npx expo prebuild --platform android
npm run setup:android
npm run setup:ios
```

## Choosing a backend: local or AWS

All install scripts accept an `--env local|aws` flag (default `aws`) that
selects which backend API URL gets embedded in the build:

- `--env local` — targets a backend running on your machine (or LAN, for
  physical devices).
- `--env aws` — targets the deployed AWS backend
  (`https://transport.bakaroo.com/api` by default, override with
  `AWS_API_BASE_URL`).

An explicit `--api-url <url>` always takes precedence over `--env`.

## Quick profiles: --dev and --prod

Install scripts now support profile flags:

- `--dev` -> uses the AWS backend by default, `NODE_ENV=development`, and debug builds where applicable.
- `--prod` -> uses AWS backend defaults, `NODE_ENV=production`, and release builds where applicable.

Use `--env local` to explicitly target a local backend. `--env` is still
supported; if both are provided, the last flag in the command wins.

If resource files are provided, profile-specific files are auto-selected:

- Android: `google-services.dev.json` or `google-services.prod.json`
- iOS: `GoogleService-Info.dev.plist` or `GoogleService-Info.prod.plist`

These are optional and fallback to existing defaults when absent.

## Push notifications

Ride tracking notifications for drivers, riders, and guardians require:

- a physical iOS or Android device
- an Expo project ID exposed to the app build through `EXPO_PUBLIC_EAS_PROJECT_ID`
  or `EAS_PROJECT_ID`
- backend push delivery enabled with:
  - `APP_PUSH_ENABLED=true`
  - `APP_PUSH_PROVIDER=expo`
  - `EXPO_ACCESS_TOKEN=...`

Simulator and emulator builds can still test in-app ride flows, but native push
delivery should be validated on a real device.

```bash
# Native emulator/simulator builds against the AWS backend
npm run android
npm run ios
npm run web

# Development/debug builds against AWS
npm run android:dev
npm run android:prod
npm run ios:dev
npm run ios:prod

# Explicitly use the local backend from development builds
npm run android:dev -- --env local
npm run ios:dev -- --env local

# Physical device development builds use AWS by default; opt into local with --env local
LOCAL_API_BASE_URL=http://YOUR_COMPUTER_LAN_IP:8082/api npm run android:device:dev -- --env local
LOCAL_API_BASE_URL=http://YOUR_COMPUTER_LAN_IP:8082/api npm run ios:device:dev -- --env local

# Physical device development builds against the deployed AWS backend
npm run android:device:dev
npm run ios:device:dev

# Physical device against the deployed AWS backend
npm run android:device -- --env aws
npm run ios:device -- --env aws
npm run android:device:prod
npm run ios:device:prod
```

## Android emulator

Start an Android Studio emulator, then run:

```bash
npm run android
```

This builds, installs, and launches the standalone app on a running emulator
against the AWS backend by default. To use Expo's development client instead:

```bash
npm run expo:android
```

The native install flow automatically uses `http://10.0.2.2:8082/api` for
`--env local` or the AWS backend for `--env aws`, detects the emulator CPU
architecture, builds a standalone APK, installs it, and launches it.

The installer requires at least 512 MiB free on the selected Android device's
`/data` partition before it starts a build. If the preflight fails, free device
storage or wipe and recreate the emulator before retrying.

## Physical Android device

The phone and computer must be on the same network. The backend must listen on a non-loopback interface and its CORS/security settings must allow the mobile client.

```bash
LOCAL_API_BASE_URL=http://YOUR_COMPUTER_LAN_IP:8082/api npm run android:device -- --env local
```

Use `ANDROID_SERIAL=...` or `--serial ...` when several devices are connected.

To build a release against the deployed AWS backend, install it on the connected
physical device, and launch it:

```bash
npm run android:release
```

This command defaults to `--env aws`: it verifies
`https://transport.bakaroo.com/api/actuator/health`, embeds
`https://transport.bakaroo.com/api`, and disables Android cleartext traffic. Set
`AWS_API_BASE_URL` only when deploying the mobile app against another production
HTTPS environment. Pass `--env local` to `android:release` (with
`LOCAL_API_BASE_URL` set) to build a release-signed APK against a local backend
instead. The distribution command requires all four `TRANSPORT_UPLOAD_*`
variables and verifies that the configured upload keystore exists before it
builds. Use `android:device:prod` for a non-distributable, debug-signed smoke
test of the production environment; never distribute that artifact through an
app store.

## Android Play Store AAB

To generate a release-signed Android App Bundle for Google Play, pass the
release build number. The script uses Transport's existing
`android/key.properties` when present. Otherwise, configure Transport's Play
upload-keystore environment variables; it refuses to build with a debug signing
key:

```bash
cd mobile
./scripts/playstoreBuild.sh 123
```

If Transport's `android/key.properties` is not present, set the upload key explicitly:

```bash
export TRANSPORT_UPLOAD_STORE_FILE="~/keys/transport-upload.jks"
export TRANSPORT_UPLOAD_STORE_PASSWORD="<store-password>"
export TRANSPORT_UPLOAD_KEY_ALIAS="transport-upload"
export TRANSPORT_UPLOAD_KEY_PASSWORD="<key-password>"

cd mobile
./scripts/playstoreBuild.sh 123
```

The script validates the AWS production health endpoint, injects the release
signing material into `android/key.properties`, sets the Android `versionCode`,
and produces the bundle in:

```text
mobile/artifacts/transport-platform-playstore-123.aab
```

The same flow is available via npm:

```bash
cd mobile
npm run android:playstore -- 123
```

## iOS Simulator

Simulator installs use local ad-hoc signing so Xcode embeds the Keychain identity required by SecureStore. No Apple developer account is required for this simulator build. If sign-in reports a missing Keychain entitlement from an older build, rebuild with `npm run ios` (or `npm run ios:dev`) and retry. Do not set `CODE_SIGNING_ALLOWED=NO`; this removes the simulator Keychain entitlement. Simulator plaintext session fallback is off by default. The installer and native CI check every executable architecture for its embedded Keychain identity and reject unsigned builds before installation.

```bash
npm run ios
```

This builds, installs, and launches the standalone app on an iOS simulator
against the AWS backend by default. To use Expo's development client instead:

```bash
npm run expo:ios
```

That flow boots an available simulator when needed, builds a standalone Release
app using the AWS backend by default or `http://127.0.0.1:8082/api` for
`--env local`, installs it, and launches it. Set `SIMULATOR_UDID` to select a
specific simulator.

## Physical iPhone or iPad

Connect and trust the device, enable Developer Mode, then run. Physical-device
signing uses the Apple team configured in `app.json`:

```bash
LOCAL_API_BASE_URL=http://YOUR_COMPUTER_LAN_IP:8082/api \
npm run ios:device -- --env local
```

Or against the deployed AWS backend:

```bash
npm run ios:device -- --env aws
```

Set `IOS_DEVICE_UDID` if automatic selection does not choose the intended device. Xcode manages development provisioning automatically.
Set `DEVELOPMENT_TEAM` or `EXPO_APPLE_TEAM_ID` only to override the configured team.

## App Store Connect and TestFlight

The generated Xcode project uses automatic signing: Debug uses an Apple
Development identity and Release uses Apple Distribution, with the team ID
configured in `app.json`. To prepare a store build:

1. Generate the native project and install pods:

   ```bash
   npx expo prebuild --platform ios
   npm run setup:ios
   ```
2. Open `ios/TransportPlatform.xcworkspace` in Xcode and select the
   `TransportPlatform` scheme.
3. In Xcode's **Signing & Capabilities** tab, confirm **Automatically manage
   signing** is enabled and the correct Apple Developer team is selected for
   bundle ID `com.bakaroo.transport.app`. Xcode must be able to create or use
   the App Store provisioning profile and required capabilities (including
   Push Notifications if used). Override the configured team for a different
   account with `EXPO_APPLE_TEAM_ID` before running prebuild.
4. Create an App Store Connect app record with that exact bundle ID, then
   choose **Product > Archive** in Xcode and upload the archive through
   Organizer.
5. Before each upload, increment the iOS build number. Complete App Store
   Connect privacy disclosures, support/privacy URLs, age rating, and required
   screenshots before submitting for review.

The location permission strings and background-location mode are configured
for active-trip driver tracking. App Review notes and the App Store privacy
disclosures should describe that behavior and the app's actual data handling.

## Local HTTP networking

Local Android builds permit cleartext traffic so a standalone release can reach
a development backend. Production builds should use HTTPS and pass
`-PtransportUsesCleartextTraffic=false` in the release pipeline. iOS permits
local-network access; use an HTTPS API endpoint for production devices.
