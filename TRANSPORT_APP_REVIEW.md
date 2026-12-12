# Bakaroo Transport application review

Review date: 2026-12-12. Working tree started clean. Scope: `mobile/` Expo Router application and targeted backend authorization/location/push boundaries. `mobile/btransport/` is a separate nested application; no changes were made there. This report is a reusable implementation checkpoint, **not certification that every requested acceptance criterion is complete**.

## Executive result

Implemented focused reliability, notification navigation and shared navigation UI improvements without backend/API contract changes or new dependencies. Existing navy/orange branding, role assignments, trip transition rules, evidence requirements and server authority remain intact. Native/device verification and remaining work are explicitly separated below.

## Inventory

- 33 route screens; 41 shared component files after remediation (40 at baseline), including four UI primitives. Route wrappers also reuse `GuardianHomeScreen`, `PassengerHomeScreen`, `PassengerTripsScreen`, `BookingScreen` and `NotificationsScreen`.
- Navigation: root auth gate; auth stack; three role tab layouts; nested driver trip/route stacks and passenger trip stacks. `RoleShell` supplies role checks, account/header navigation and a home fallback when no back history exists. Query clients are replaced and cleared when tenant/user/roles change.
- Authentication: SecureStore credentials, serialized writes, refresh single-flight, account-generation checks, mandatory password/MFA/legal-consent gates; explicit logout clears pending actions with a warning.
- APIs: auth, legal consent, runtime capabilities/settings/actions, driver portal, rider/guardian portal, guardian dashboard, notification center, push registration, trip evidence. `apiClient` sets auth/tenant/correlation headers, 10-second network timeouts and bounded safe-method retries. Generated contracts are compile-time types, not comprehensive runtime payload validators.
- Real time: **no mobile WebSocket subscriptions found**. Visible trip screens poll every 15 seconds; location sharing refreshes every 30 seconds; pending actions drain every 15 seconds and on connectivity/foreground changes. Query connectivity/focus listeners clean up on unmount. WebSocket reconnection is therefore inapplicable to the current implementation.
- Background service: `active-trip-location` Expo TaskManager task; native background location plus Android foreground notification. Native start/stop transitions are serialized; user/tenant ownership and active ride/access are checked before sharing. Tracking ownership is restored from SecureStore.
- Offline: Zustand queue persisted through AsyncStorage; owner-scoped operations, original idempotency keys, expected status and occurrence time, bounded retry, per-trip ordering, explicit conflict review and separate pending status. Full active manifests are not durably cached.
- Shared UI: tokens/branding/theme; AppButton/Input/Card/Badge; RoleShell, AuthFrame, FormScrollView, DetailSheet, headers, cards, loading/empty/error/refresh states, OfflineSyncStatus, TripTrackingCard and evidence controls.
- Baseline mobile tests: 46 suites / 209 tests passed. Coverage includes authentication, role access, session storage, offline replay/conflicts, trip readiness/evidence, tracking/map freshness, guardian assignments, billing partial failures, notification registration, keyboard forms and appearance. These are Jest tests, not physical device E2E tests.

## Prioritized findings and acceptance criteria

| ID | Severity | Finding | Disposition / acceptance |
| --- | --- | --- | --- |
| R1 | High | Native GPS promise could indefinitely block foreground refresh | Implemented 20-second acquisition deadline; timeout releases polling and late result cannot upload. Regression test covers recovery. Native GPS work itself cannot be cancelled through this promise API. |
| R2 | High | Stale/invalid/future GPS samples and malformed timestamps could be uploaded or appear fresh | Shared coordinate/time validation; reject native samples >=2 minutes old or >30 seconds in future. Unknown timestamps display unavailable, stale pins identify last known location. Tests cover invalid/future/stale data. |
| R3 | Medium | Concurrent/background samples could duplicate or regress uploads | Serialized sends; per-generation timestamp watermark; select newest batched sample. Original owner/generation gates retained. Test verifies duplicate/out-of-order rejection. Watermark is in memory, not durable across process restart. |
| R4 | High | Push deep links trusted any path beneath a role prefix | Known static/dynamic destination allowlist, positive safe IDs, role restriction, rejection of encoded paths/query/hash/traversal; optional expiry validation and MFA gate. Resource access remains enforced by destination APIs. |
| R5 | Medium | Only last notification request ID was remembered; cold-start response remained stored | Bounded account-scoped set of server notification IDs (request ID fallback), clear consumed cold-start response. Tests cover repeated server deliveries and cross-tenant rejection. |
| R6 | High | Response helper assumed valid envelope and exposed raw failure-envelope messages | Validate envelope shape, boolean success and presence of data; safe actionable failure text; allow valid null snapshots. Endpoint-specific deep validation remains incomplete. |
| R7 | Medium | Three role tab layouts duplicated presentation and fixed height at all font sizes | Shared `useRoleTabOptions`; enlarged text gets additional vertical room; minimum 48-point items; compact token radii and existing branding. Native large-text visual validation remains outstanding. |
| R8 | Medium | TaskManager errors were silently discarded | Visible background-location recovery warning and fixed diagnostic event without SDK error details. Tests verify warning. |
| R9 | High | Operational queue metadata is persisted in unencrypted AsyncStorage | Open. Contains ride/user/tenant IDs, statuses, action timestamps and idempotency keys, not addresses. Requires encrypted storage migration, atomic persistence/failure recovery and restart tests. Do not replace with one oversized SecureStore value. |
| R10 | High | Full route/assignment details not securely cached for offline restart | Open. Current restoration covers tracking identity and queued milestones; manifests still need server fetch. Define expiry, revocation handling and secure cache lifecycle before adding persistence. |
| R11 | Medium | Booking/notes do not have a comprehensive unsaved-navigation guard | Open. Review tab switching, gestures, hardware back, successful submission reset and logout together. |
| R12 | Medium | Root-only error recovery could replace the whole application for a nested render failure | Implemented shared recovery boundary in auth/role layouts and nested trip/route stacks. Uses theme, sanitized crash fingerprints and retry with uncertain-write guidance. Boundary component test added; router integration/native crash tests remain. |
| R13 | Medium | Device battery/memory/startup and all responsive layouts lack current measurements | Open. Do not claim performance improvement from source inspection or unit tests. |

No new Critical defect was established by the inspected source and targeted tests; this does not rule out untested critical defects.

## Screen inventory and findings

Every route below is inventoried. This session traced shared guards, API/state entry points and affected tracking/notification flows; it did **not** manually execute every completion/cancellation/failure path. Earlier visual review is in `mobile/UX_REVIEW.md` and is historical evidence only.

| Screen | Findings / current disposition |
| --- | --- |
| `(auth)/login` | Shared branded keyboard-aware form; validation/value-preservation tests exist. Role/password/MFA/legal gates reviewed. |
| `(auth)/forgot-password` | Shared form; account recovery remains server controlled. No live recovery email sent. |
| `(auth)/reset-password` | Existing readiness/validation tests; expired-link/device flow still needs native QA. |
| `(auth)/change-password` | Mandatory route guard retained; cannot enter operational shell beforehand. |
| `(auth)/mfa-required` | Mandatory route guard retained; push hook now independently respects MFA requirement. |
| `(auth)/legal-consent` | Server-directed gate pauses tracking/queue; existing pause/resume tests retained. |
| `(driver)/index` | Actual dashboard counters and assignment shortcuts; existing list/readiness tests. |
| `(driver)/rides/index` | Paginated assignment/history UI; existing tests; no list architecture rewrite. |
| `(driver)/rides/[rideId]` | Most consequential operational screen: pending versus server-confirmed states, evidence/confirmation safeguards retained; shared GPS/upload fixes apply. |
| `(driver)/routes/index` | Paginated assigned routes; route assignment tests. Offline restart manifest cache remains R10. |
| `(driver)/routes/[routeId]` | Backend checks assigned driver and tenant; stop completion/failure device walkthrough remains. |
| `(driver)/vehicle` | Real owned/assigned vehicle records; existing vehicle tests. |
| `(driver)/compliance` | Existing document submission/content-type validation tests; no production upload performed. |
| `(driver)/payments` | Existing real earnings/payout API; financial/device walkthrough outstanding. |
| `(driver)/profile` | Shared appearance/account/contact components; sign-out warning and cleanup retained. |
| `(driver)/notifications` | Shared notification center; navigation allowlist now applies to push entry. |
| `(rider)/index` | Shared passenger dashboard and assignment-based shortcuts; existing tests. |
| `(rider)/rides/index` | Upcoming/history split with explicit pagination; existing tests include dropped-off pending final completion. |
| `(rider)/rides/[rideId]` | Authenticated scoped API; tracking quality display fixes apply through shared card. |
| `(rider)/schedule` | Shared policy-driven booking form; idempotency key retained; unsaved guard remains R11. |
| `(rider)/billing` | Existing partial-load/retry and detail-sheet tests; no payment records changed. |
| `(rider)/profile` | Shared appearance/account/support behavior; no unrelated rewrite. |
| `(rider)/notifications` | Shared alert pagination/read actions; existing tests. |
| `(guardian)/index` | Shared passenger home; prioritizes active assigned trip tracking; existing guardian tests. |
| `(guardian)/riders` | Linked riders only; backend resolves active guardian links in tenant scope. |
| `(guardian)/rides/index` | Assigned family trips/history and pagination; existing tests. |
| `(guardian)/rides/[rideId]` | Visible-screen polling and tracking card; stale/unknown timestamp warnings improved. |
| `(guardian)/schedule` | Reuses policy-driven booking form and authorized rider selection; R11 applies. |
| `(guardian)/billing` | Reuses rider billing screen; backend billing scope checks billing-contact links. |
| `(guardian)/profile` | Shared account/appearance/support; retained. |
| `(guardian)/notifications` | Shared alert screen; cross-tenant push navigation test added. |
| `+not-found` | Existing role-aware return route; unknown notification routes now rejected before navigation. |
| `unsupported` | Mobile single-role policy retained; no administrator mobile access introduced. |

## Security and reliability evidence

- Inspected `DriverPortalAccessService`: ride/route loaded by tenant and assigned driver checked.
- Inspected `RiderGuardianPortalAccessService`: profile loaded by tenant, active guardian links used, billing access filtered by billing-contact relationship.
- Inspected `PushDeliveryWorker`: device and notification tenant/user match, delivery access rechecked, generic lock-screen title/body, allowlisted data keys, bounded retry and receipt handling.
- Targeted backend tests: `TenantAuthenticationBoundaryTest` (11), `ApiSecurityEnforcementWebMvcTest` (3), `LocationPrivacyBoundaryTest` (2), `AssignedTripLocationTest` (2), `PortalLocationHistoryTest` (4), `PushDeliveryOwnershipTest` (1): **23 tests passed**, no failures/errors/skips.
- Existing session SecureStore writes serialize mutation; expired requests cannot replay across account generations. No comprehensive penetration test or regulatory-compliance claim is made.
- Offline replay logic was reviewed and its existing tests run. **No offline storage migration or offline behavior improvement is claimed in this change.**

## Implementation files

- `mobile/src/api/client.ts`, `client.test.ts`: envelope validation and safe failure handling.
- `mobile/src/utils/locationQuality.ts`, `locationQuality.test.ts`: shared GPS coordinate/freshness policy.
- `mobile/src/tracking/activeTrip.ts`, `activeTrip.test.ts`: GPS deadline, upload ordering/deduplication, sample validation and visible task error.
- `mobile/src/components/TripTrackingCard.tsx`, `__tests__/TripTrackingMap.test.tsx`: honest time/pin presentation and defensive numeric formatting.
- `mobile/src/hooks/usePushNotifications.ts`, `usePushNotifications.test.tsx`: destination validation, expiry/MFA checks, deduplication and cold-start cleanup.
- `mobile/src/hooks/useRoleTabOptions.ts`, `useRoleTabOptions.test.tsx`, all three role `_layout.tsx` files: shared accessible tab presentation.
- `mobile/src/components/ScreenErrorBoundary.tsx`, its component test, root/auth/role/nested `_layout.tsx` files: isolated safe render recovery.
- This report. No backend Java records/enums/dependencies/schema changed; contract regeneration was not required. Checkout was pre-existing.

## Validation checkpoint

Verified on the final source:

- `npm --prefix mobile run lint`: passed.
- `npm --prefix mobile run typecheck`: passed.
- `npm --prefix mobile run test:ci -- --silent`: **49 suites, 231 tests passed**, no failures; baseline was 46 suites / 209 tests.
- `git diff --check`: passed.
- `CI=1 npx expo export --platform android ...` and `--platform ios ...`: both passed, production Hermes bundles exported to `/tmp/transport-review-export-android` and `/tmp/transport-review-export-ios`.
- iOS: `xcodebuild -workspace TransportPlatform.xcworkspace -scheme TransportPlatform -configuration Debug -sdk iphonesimulator -destination 'generic/platform=iOS Simulator' -derivedDataPath /tmp/transport-review-ios CODE_SIGNING_ALLOWED=NO build`: **BUILD SUCCEEDED**. Native simulator compilation, not installation/device testing or App Store archive.
- Android: `env JAVA_HOME=/Library/Java/JavaVirtualMachines/microsoft-21.jdk/Contents/Home ./gradlew :app:assembleDebug --console=plain`: **BUILD SUCCESSFUL** (437 tasks; 10m54s). Initial Java 25 attempt failed in native CMake configuration; installed Java 21 retry passed without dependency/source workarounds. Debug compilation/package only, not Play release or physical-device validation.
- Additional `expo export --platform all` attempt failed only at web static rendering because `react-native-web` is absent. Native-specific exports above subsequently succeeded; no web support is claimed.
- Logs are local `/tmp/transport-review-{tests-final,ios,android,export-android,export-ios}.log`. They are ephemeral and are not committed artifacts.

 Android/iOS debug compilation is distinct from production release signing and physical device testing. No screenshots were captured in this session; historical screenshots in `mobile/UX_REVIEW.md` are not evidence for these changes.

## Remaining execution plan

1. R9/R10: encrypted queue/cache storage with migration, persistence-failure UI, hydration sequencing, owner/tenant deletion and crash-interrupted write tests. Keep backend authoritative and retain original idempotency keys.
2. R11: unsaved form protection and router integration validation of isolated render recovery; test all back/gesture/tab/modal dismissal paths, including ambiguous completed writes.
3. Complete endpoint-specific runtime response validation and consistent formatting coverage beyond envelopes and GPS data.
4. Execute every role's route flow on Android/iOS: completion, cancellation, denied access, revoked permissions, disabled GPS, offline/reconnect, killed/restarted app, expired notification and changed assignment. Use authorized test fixtures, not customer writes.
5. Measure lower-end device battery/memory/startup/list behavior before optimizing; verify tablet/small-screen and largest supported text sizes, VoiceOver/TalkBack, contrast and focus.
6. Build signed production packages and run physical device background-location/notification tests. Simulators cannot establish background reliability guarantees.

Model escalation: active model cannot be switched by this agent; no alternate model was invoked. No unresolved implementation attempt required escalation in the changes above. For the remaining secure persistence migration, provide Sonnet only `offlineQueueStore`, `sessionStorage`, auth lifecycle, trip action submission and their tests if concurrency/data-loss design cannot be resolved confidently; use Opus only after a documented unresolved critical defect. Remaining work is not represented as completed or automatically escalated.

Final checkpoint: R1–R8 implemented; R12 render boundaries implemented with router/device integration still untested. R9/R10/R11 and remaining plan are open. No claim of comprehensive end-to-end completion is made. Source changes are uncommitted.

## Follow-up: remove Book screens

Removed rider and guardian Book tabs and their `schedule` route files, plus the now-unused shared `BookingScreen` and its two obsolete route-rendering tests. No other navigation links to these routes were found. The inventory above describes the review checkpoint before this removal; the app now has 31 route screens. Booking-related findings and unsaved booking-form work above are superseded; unsaved trip notes still need review. Backend booking APIs and business policies remain unchanged. Validation results for this follow-up are recorded below.

Book removal validation: lint, TypeScript and `git diff --check` passed; all 48 remaining mobile test suites / 229 tests passed. The two removed tests covered only the deleted booking route wrappers. Native builds were not rerun for this follow-up.
