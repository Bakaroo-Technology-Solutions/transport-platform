# Bakaroo mobile UX audit

Baseline: `f2b529b` (2026-12-12). Extends the earlier [screen-level pass](docs/mobile-ux-audit.md). Scope is the production Expo 57 app in `mobile/app` and `mobile/src`. `mobile/btransport` is a separate Expo 58 sample scaffold and is excluded. No booking/schedule route, socket connection, rider selector, ETA service, profile editor, or mobile MFA enrollment was found in the active app. API methods alone are not screens.

## Architecture and dependencies

- Roles: exactly one tenant-scoped driver, rider, or guardian role; unsupported/ambiguous roles are rejected.
- Navigation: root Stack → auth Stack or role Tabs → Trips Stack; driver also has Routes Stack. Account/legal gates precede role content. No drawer.
- State: React Query server cache recreated for each tenant/user/role owner; secure session storage; Zustand persisted driver mutation queue; persisted active-tracking owner. Forms use local state.
- APIs: Axios with HTTPS configuration, 10-second request timeout, bounded safe-method retries, single-flight token refresh, account-generation checks. Payload envelopes are checked; nested shapes are not comprehensively validated at baseline.
- Location: foreground/background Expo Location + TaskManager; 15-second foreground screen polling and bounded background sampling. No socket transport to reconnect.
- Notifications: tenant and recipient matching, destination allowlist, expiry checks, response deduplication. Registration is bounded/retried. Invalid taps can silently do nothing at baseline.
- Recovery: secure sign-in restore, consent gate, session expiry callbacks, offline queue replay with idempotency/expected-status conflicts; global/role/auth route error boundaries. JavaScript boundaries do not cover native crashes.
- Design: navy/orange light and dark tokens, Inter/Manrope, shared buttons/inputs/cards/rows/routes/tabs, safe-area root and native modals.
- Language: English UI strings; locale-aware dates/currencies, service timezone. No translation catalog or RTL verification. Portrait phones; iOS tablet support is disabled. Large-width layouts are not a tablet support claim.

## Complete screen inventory

Entry and exit columns include the normal route; invalid parameter recovery and role/session gating apply to every protected route. Dependencies name the actual implementation family. Status refers to this audit's tasks, not a claim of final device acceptance.

| ID / source | Role / purpose | Entry → exit | Primary; secondary actions | Dependencies | Finding / recommendation | Priority / task |
| --- | --- | --- | --- | --- | --- | --- |
| S01 [mobile/app/(auth)/change-password.tsx](mobile/app/(auth)/change-password.tsx) | Auth: Replace required password | Auth gate → Sign in after password update | Update password; sign out | authApi, AuthContext | Async sign-out failure; repeated submissions | High; UX-03 |
| S02 [mobile/app/(auth)/forgot-password.tsx](mobile/app/(auth)/forgot-password.tsx) | Auth: Recover access | Sign-in recovery link → Confirmation → sign in | Send reset link; return | authApi | Duplicate request window; preserve email on failure | High; UX-03 |
| S03 [mobile/app/(auth)/legal-consent.tsx](mobile/app/(auth)/legal-consent.tsx) | Auth: Review required legal documents | Auth gate / legal-version denial → Role home or sign out | Accept both; retry; sign out | legalApi, AuthContext | Acceptance repeat window; native acceptance not exercised | High; UX-03 |
| S04 [mobile/app/(auth)/login.tsx](mobile/app/(auth)/login.tsx) | Auth: Sign in | Login, expired session → Role home / required account step | Sign in; recover password | authApi, AuthContext | Rapid submission; credential error placement | High; UX-03 |
| S05 [mobile/app/(auth)/mfa-required.tsx](mobile/app/(auth)/mfa-required.tsx) | Auth: Resolve required MFA setup | Auth gate → Sign out → administrator → sign in | Sign out | AuthContext | Needs external administrator; no mobile enrollment exists | Medium; B-03 |
| S06 [mobile/app/(auth)/reset-password.tsx](mobile/app/(auth)/reset-password.tsx) | Auth: Set password from link | Reset deep link → Success → sign in; request fresh link | Update password; new link | authApi, password policy | Duplicate request window; expired-link recovery | High; UX-03 |
| S07 [mobile/app/(driver)/compliance.tsx](mobile/app/(driver)/compliance.tsx) | Driver: Review and submit required documents | Driver Manage / profile → Prior tab; metadata modal → document list | Choose document; submit metadata; retry | driverPortalApi, DocumentPicker | Long historical metadata; draft cancellation; duplicate upload | High; UX-04 |
| S08 [mobile/app/(driver)/index.tsx](mobile/app/(driver)/index.tsx) | Driver: Review assigned transportation | Sign-in, Home tab → Trip details / role destinations | Open current or next trip; manage | role portal API, QueryClient | Operational hierarchy; active work must precede statistics | High; UX-06 |
| S09 [mobile/app/(driver)/notifications.tsx](mobile/app/(driver)/notifications.tsx) | Driver: Read provider and trip alerts | Alerts tab / header / push → Authorized trip or prior screen | View trip; mark read; load more | notificationsApi, push hook | Duplicate destination instances; invalid destinations lack feedback | High; UX-02 |
| S10 [mobile/app/(driver)/payments.tsx](mobile/app/(driver)/payments.tsx) | Driver: Review earnings and payouts | Driver Earnings tab → Prior tab / home | Read earnings; refresh | driverPortalApi | Missing payload collections; summary density | Medium; UX-01 |
| S11 [mobile/app/(driver)/profile.tsx](mobile/app/(driver)/profile.tsx) | Driver: Read identity and account settings | Profile tab / account header → Prior tab / sign out | Appearance; support; sign out; delete account | role profile API, AuthContext | Back history; safe errors and sign-out; data reflow | Medium; UX-02 |
| S12 [mobile/app/(driver)/rides/[rideId].tsx](mobile/app/(driver)/rides/[rideId].tsx) | Driver: Operate assigned trip | Home/list / notification / deep link → Contextual trip list / previous screen; map details sheet | Next milestone, navigate, exceptions, note | driverPortalApi, evidence API, location, offline queue | Cold-link exit; draft loss; stale access; operational hierarchy | High; UX-01/02/04/06 |
| S13 [mobile/app/(driver)/rides/index.tsx](mobile/app/(driver)/rides/index.tsx) | Driver: Browse assigned and historical trips | Trips tab / home → Trip detail / prior tab | Filter; open trip; load more; track when permitted | role ride API, infinite query | Client-filtered driver pages; list-state recovery | Medium; UX-06/07 |
| S14 [mobile/app/(driver)/routes/[routeId].tsx](mobile/app/(driver)/routes/[routeId].tsx) | Driver: Read multi-stop manifest | Routes list / deep link → Routes list / prior screen | Read stops; refresh | driverPortalApi, RouteStopCard | Observed blank trip count; current/upcoming stop distinction | High; UX-08 |
| S15 [mobile/app/(driver)/routes/index.tsx](mobile/app/(driver)/routes/index.tsx) | Driver: Select assigned route | Routes tab / Manage → Manifest / prior tab | Open route; refresh | driverPortalApi | 50-record limit; back history | Medium; UX-02/08 |
| S16 [mobile/app/(driver)/vehicle.tsx](mobile/app/(driver)/vehicle.tsx) | Driver: Read assigned and owned vehicles | Driver Manage / profile vehicle tab → Prior tab | Read vehicles; refresh; support | driverPortalApi | Missing arrays; details require large-text checks | Medium; UX-01 |
| S17 [mobile/app/(guardian)/billing.tsx](mobile/app/(guardian)/billing.tsx) | Guardian: Review existing invoices/payments | Rider Billing tab / guardian Manage → Record sheet → billing / prior tab | View invoice/receipt; share record | riderPortalApi, DetailSheet | Nested payload shape; sheet error visibility | High; UX-01 |
| S18 [mobile/app/(guardian)/index.tsx](mobile/app/(guardian)/index.tsx) | Guardian: Review assigned transportation | Sign-in, Home tab → Trip details / role destinations | Open current or next trip; manage | role portal API, QueryClient | Operational hierarchy; active work must precede statistics | High; UX-06 |
| S19 [mobile/app/(guardian)/notifications.tsx](mobile/app/(guardian)/notifications.tsx) | Guardian: Read provider and trip alerts | Alerts tab / header / push → Authorized trip or prior screen | View trip; mark read; load more | notificationsApi, push hook | Duplicate destination instances; invalid destinations lack feedback | High; UX-02 |
| S20 [mobile/app/(guardian)/profile.tsx](mobile/app/(guardian)/profile.tsx) | Guardian: Read identity and account settings | Profile tab / account header → Prior tab / sign out | Appearance; support; sign out; delete account | role profile API, AuthContext | Back history; safe errors and sign-out; data reflow | Medium; UX-02 |
| S21 [mobile/app/(guardian)/riders.tsx](mobile/app/(guardian)/riders.tsx) | Guardian: Identify authorized linked riders | Guardian Riders tab → Trips / home / prior tab | Read relationships and assistance flags; refresh | riderPortalApi | No scoped trip shortcut; mixed-rider view needs explicit context | Medium; UX-07 |
| S22 [mobile/app/(guardian)/rides/[rideId].tsx](mobile/app/(guardian)/rides/[rideId].tsx) | Guardian: Review trip and authorized tracking | Home/list / notification / deep link → Contextual trip list / previous screen; map details sheet | Track; permitted arrival confirmation | riderPortalApi, evidence API, location | Cold-link exit; draft loss; stale access; operational hierarchy | High; UX-01/02/04/06 |
| S23 [mobile/app/(guardian)/rides/index.tsx](mobile/app/(guardian)/rides/index.tsx) | Guardian: Browse assigned and historical trips | Trips tab / home → Trip detail / prior tab | Filter; open trip; load more; track when permitted | riderPortalApi, infinite query | Mixed-rider context; list-state recovery | Medium; UX-06/07 |
| S24 [mobile/app/(rider)/billing.tsx](mobile/app/(rider)/billing.tsx) | Rider: Review existing invoices/payments | Rider Billing tab / guardian Manage → Record sheet → billing / prior tab | View invoice/receipt; share record | riderPortalApi, DetailSheet | Nested payload shape; sheet error visibility | High; UX-01 |
| S25 [mobile/app/(rider)/index.tsx](mobile/app/(rider)/index.tsx) | Rider: Review assigned transportation | Sign-in, Home tab → Trip details / role destinations | Open current or next trip; manage | role portal API, QueryClient | Operational hierarchy; active work must precede statistics | High; UX-06 |
| S26 [mobile/app/(rider)/notifications.tsx](mobile/app/(rider)/notifications.tsx) | Rider: Read provider and trip alerts | Alerts tab / header / push → Authorized trip or prior screen | View trip; mark read; load more | notificationsApi, push hook | Duplicate destination instances; invalid destinations lack feedback | High; UX-02 |
| S27 [mobile/app/(rider)/profile.tsx](mobile/app/(rider)/profile.tsx) | Rider: Read identity and account settings | Profile tab / account header → Prior tab / sign out | Appearance; support; sign out; delete account | role profile API, AuthContext | Back history; safe errors and sign-out; data reflow | Medium; UX-02 |
| S28 [mobile/app/(rider)/rides/[rideId].tsx](mobile/app/(rider)/rides/[rideId].tsx) | Rider: Review trip and authorized tracking | Home/list / notification / deep link → Contextual trip list / previous screen; map details sheet | Track; permitted arrival confirmation; permitted cancellation | riderPortalApi, evidence API, location | Cold-link exit; draft loss; stale access; operational hierarchy | High; UX-01/02/04/06 |
| S29 [mobile/app/(rider)/rides/index.tsx](mobile/app/(rider)/rides/index.tsx) | Rider: Browse assigned and historical trips | Trips tab / home → Trip detail / prior tab | Filter; open trip; load more; track when permitted | riderPortalApi, infinite query | List-state recovery | Medium; UX-06/07 |
| S30 [mobile/app/+not-found.tsx](mobile/app/+not-found.tsx) | All: Recover unknown route | Unknown deep link → Authorized default route | Go home | Router, AuthContext | Device back behavior needs test | Medium; UX-02 |
| S31 [mobile/app/unsupported.tsx](mobile/app/unsupported.tsx) | All: Recover unsupported mobile access | Auth role guard → Sign out / web administration | Sign out | AuthContext, access rules | Rejected sign-out must not become an unhandled promise | High; UX-03 |

## Overlays, forms, and shared states

| Surface | Entry / exit | Primary controls and dependencies | Audit focus |
| --- | --- | --- | --- |
| LiveTripLayout + DetailSheet | Track → map; View trip details → native sheet; Close/Android back → map | Tracking queries, route/rider details | Camera, stale time, reduced motion, tab visibility, map-load alternative |
| Billing sheets | Invoice/receipt action → sheet; Close/back → list | Detail queries, receipt sharing | Missing data and explicit retry; no payment initiation exists |
| Document type modal | Upload document → type picker; Cancel/back → compliance | DocumentPicker PDF/JPEG/PNG, 10 MB limit | Safe-area, repeat taps, cancellation |
| Document metadata modal | Selected file → form; submit → confirmation; Cancel/back → compliance | Number, issuer, issue/expiry dates, native date picker | Field-level errors, duplicate submission, unsaved draft |
| Submission confirmation | Successful upload → receipt modal; Done/back → documents | Filename and review status | Keep submitted state separate from verified status |
| Signature modal | Optional signature → pad; Use → local confirmation draft; Back → evidence | Bounded strokes; drawing controls | Safe cancellation, accessible alternative, no mandatory signature |
| Native action alerts | Driver milestone, rider cancellation, arrival attestation, discard updates, deletion/sign-out | Explicit confirm/cancel | Preserve business rules; never execute operational actions merely for visual QA |
| Appearance card | Account → local preference | Light/Dark/System | Manual scheme contrast and large text |
| ScreenErrorBoundary | Render failure → recovery | Sanitized diagnostics; retry | Provider-independent fallback; not native crash recovery |
| Shared list states | Any list | Loading/empty/error/cached/refresh/pagination | No false empty claim during errors; no blocking background spinner |

## Role navigation flows

```mermaid
flowchart LR
  Login[Sign in] --> Gate{Role, password, MFA, legal gates}
  Gate --> DH[Driver Home]
  DH --> DT[Trips list]
  DT --> DD[Trip details and next action]
  DD --> Confirm[Native confirmation]
  Confirm --> DD
  DH --> Routes[Routes list]
  Routes --> Manifest[Manifest]
  DH --> Account[Profile and vehicles]
  Account --> Docs[Compliance and upload modal]
  Docs --> Account
  DH --> Earnings[Earnings]
  Push[Authorized notification] --> DD
  Account --> Logout[Safe sign out]
```

```mermaid
flowchart LR
  Login[Sign in and gates] --> RH[Rider Home]
  RH --> RT[Upcoming / History]
  RT --> RD[Trip details]
  RD --> Map[Authorized live map]
  Map --> Sheet[Details sheet]
  Sheet --> Map
  RD --> Cancel[Permitted cancellation confirmation]
  RD --> Arrival[Permitted arrival confirmation]
  RH --> Billing[Invoices and payment records]
  Billing --> Record[Record sheet]
  RH --> Profile[Profile / appearance / support]
  Push[Authorized notification] --> RD
  Profile --> Logout[Safe sign out]
```

```mermaid
flowchart LR
  Login[Sign in and gates] --> GH[Guardian Home: all linked active trips]
  GH --> Riders[Authorized linked riders]
  GH --> GT[Upcoming / History]
  Riders --> GT
  GT --> GD[Trip details]
  GH --> Map[Selected trip live map]
  GD --> Map
  Map --> Sheet[Details sheet]
  GD --> Arrival[Permitted arrival confirmation]
  GH --> Billing[Invoices / records]
  GH --> Profile[Profile / support]
  Push[Authorized notification] --> GD
  Profile --> Logout[Safe sign out]
```

Post-action contract: mutations remain on their trip, refresh authoritative state, and retain drafts after recoverable errors; successful password replacement returns to sign-in; document submission returns to compliance confirmation; canceled sheets restore their source; unauthorized/expired sessions exit protected content. Guardian cancellation, on-demand ride requests, ETAs and inferred delay states are not added.

## Initial findings and priorities

See [the implementation tracker](UX_IMPLEMENTATION_TRACKER.md) for task status. High priorities are malformed nested data, authorization-invalid cache display, repeated submissions, lost drafts, unexpected tab back behavior, and driver operational hierarchy. Medium priorities are missing current-stop distinction, dense document history, reduced-motion map recentering, and silent invalid notification destinations. No confirmed backend authorization bypass was found; tenant/resource authorization still requires server-side verification beyond UI tests.

## Scoring method and initial scores

Scale 1–10: 1–3 blocks the task; 4–5 has a major gap; 6–7 is usable with documented gaps; 8 is strong source/test evidence; 9 requires complete workflow/device evidence; 10 requires sustained measured evidence. These are **provisional audit ratings**, not user-study measurements. Category order: U usability (20%), N navigation (15%), V visual consistency (15%), S safety (15%), H hierarchy (10%), R recovery (10%), A accessibility (10%), P performance (5%).

Performance is `?` until measured. The weighted score is therefore an interval: `known weighted sum + 0.05×[1,10]`; it is not a verified final score. Native transport confirmations, GPS transitions, assistive technology, and interruption tests remain unverified even when code guards exist. No critical workflow is certified ≥9.

| Screen | U | N | V | S | H | R | A | P | Weighted interval | Evidence / gap |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | --- | --- |
| S01 | 7 | 8 | 8 | 7 | 8 | 6 | 7 | ? | 7.00–7.45 | UX-03: Async sign-out failure; repeated submissions; source + existing tests; device coverage below. |
| S02 | 7 | 8 | 8 | 7 | 8 | 6 | 7 | ? | 7.00–7.45 | UX-03: Duplicate request window; preserve email on failure; source + existing tests; device coverage below. |
| S03 | 7 | 6 | 8 | 7 | 7 | 6 | 7 | ? | 6.60–7.05 | UX-03: Acceptance repeat window; native acceptance not exercised; source + existing tests; device coverage below. |
| S04 | 7 | 8 | 8 | 7 | 8 | 6 | 7 | ? | 7.00–7.45 | UX-03: Rapid submission; credential error placement; source + existing tests; device coverage below. |
| S05 | 6 | 7 | 8 | 7 | 8 | 6 | 7 | ? | 6.65–7.10 | B-03: Needs external administrator; no mobile enrollment exists; source + existing tests; device coverage below. |
| S06 | 7 | 8 | 8 | 7 | 8 | 6 | 7 | ? | 7.00–7.45 | UX-03: Duplicate request window; expired-link recovery; source + existing tests; device coverage below. |
| S07 | 7 | 6 | 8 | 7 | 7 | 6 | 7 | ? | 6.60–7.05 | UX-04: Long historical metadata; draft cancellation; duplicate upload; source + existing tests; device coverage below. |
| S08 | 6 | 7 | 8 | 7 | 5 | 7 | 7 | ? | 6.45–6.90 | UX-06: Operational hierarchy; active work must precede statistics; source + existing tests; device coverage below. |
| S09 | 7 | 6 | 8 | 7 | 7 | 6 | 7 | ? | 6.60–7.05 | UX-02: Duplicate destination instances; invalid destinations lack feedback; source + existing tests; device coverage below. |
| S10 | 7 | 6 | 8 | 7 | 7 | 6 | 7 | ? | 6.60–7.05 | UX-01: Missing payload collections; summary density; source + existing tests; device coverage below. |
| S11 | 7 | 6 | 8 | 7 | 7 | 6 | 7 | ? | 6.60–7.05 | UX-02: Back history; safe errors and sign-out; data reflow; source + existing tests; device coverage below. |
| S12 | 6 | 6 | 8 | 7 | 5 | 6 | 7 | ? | 6.20–6.65 | UX-01/02/04/06: Cold-link exit; draft loss; stale access; operational hierarchy; source + existing tests; device coverage below. |
| S13 | 7 | 6 | 8 | 7 | 7 | 6 | 7 | ? | 6.60–7.05 | UX-06/07: Client-filtered driver pages; list-state recovery; source + existing tests; device coverage below. |
| S14 | 6 | 6 | 8 | 7 | 7 | 6 | 7 | ? | 6.40–6.85 | UX-08: Observed blank trip count; current/upcoming stop distinction; source + existing tests; device coverage below. |
| S15 | 7 | 6 | 8 | 7 | 7 | 6 | 7 | ? | 6.60–7.05 | UX-02/08: 50-record limit; back history; source + existing tests; device coverage below. |
| S16 | 7 | 6 | 8 | 7 | 7 | 6 | 7 | ? | 6.60–7.05 | UX-01: Missing arrays; details require large-text checks; source + existing tests; device coverage below. |
| S17 | 7 | 6 | 8 | 7 | 7 | 6 | 7 | ? | 6.60–7.05 | UX-01: Nested payload shape; sheet error visibility; source + existing tests; device coverage below. |
| S18 | 7 | 6 | 8 | 7 | 7 | 6 | 7 | ? | 6.60–7.05 | UX-06: Operational hierarchy; active work must precede statistics; source + existing tests; device coverage below. |
| S19 | 7 | 6 | 8 | 7 | 7 | 6 | 7 | ? | 6.60–7.05 | UX-02: Duplicate destination instances; invalid destinations lack feedback; source + existing tests; device coverage below. |
| S20 | 7 | 6 | 8 | 7 | 7 | 6 | 7 | ? | 6.60–7.05 | UX-02: Back history; safe errors and sign-out; data reflow; source + existing tests; device coverage below. |
| S21 | 7 | 6 | 8 | 7 | 7 | 6 | 7 | ? | 6.60–7.05 | UX-07: No scoped trip shortcut; mixed-rider view needs explicit context; source + existing tests; device coverage below. |
| S22 | 6 | 6 | 8 | 7 | 7 | 6 | 7 | ? | 6.40–6.85 | UX-01/02/04/06: Cold-link exit; draft loss; stale access; operational hierarchy; source + existing tests; device coverage below. |
| S23 | 7 | 6 | 8 | 7 | 7 | 6 | 7 | ? | 6.60–7.05 | UX-06/07: Client-filtered driver pages; list-state recovery; source + existing tests; device coverage below. |
| S24 | 7 | 6 | 8 | 7 | 7 | 6 | 7 | ? | 6.60–7.05 | UX-01: Nested payload shape; sheet error visibility; source + existing tests; device coverage below. |
| S25 | 7 | 6 | 8 | 7 | 7 | 6 | 7 | ? | 6.60–7.05 | UX-06: Operational hierarchy; active work must precede statistics; source + existing tests; device coverage below. |
| S26 | 7 | 6 | 8 | 7 | 7 | 6 | 7 | ? | 6.60–7.05 | UX-02: Duplicate destination instances; invalid destinations lack feedback; source + existing tests; device coverage below. |
| S27 | 7 | 6 | 8 | 7 | 7 | 6 | 7 | ? | 6.60–7.05 | UX-02: Back history; safe errors and sign-out; data reflow; source + existing tests; device coverage below. |
| S28 | 6 | 6 | 8 | 7 | 7 | 6 | 7 | ? | 6.40–6.85 | UX-01/02/04/06: Cold-link exit; draft loss; stale access; operational hierarchy; source + existing tests; device coverage below. |
| S29 | 7 | 6 | 8 | 7 | 7 | 6 | 7 | ? | 6.60–7.05 | UX-06/07: Client-filtered driver pages; list-state recovery; source + existing tests; device coverage below. |
| S30 | 7 | 6 | 8 | 7 | 7 | 6 | 7 | ? | 6.60–7.05 | UX-02: Device back behavior needs test; source + existing tests; device coverage below. |
| S31 | 7 | 6 | 8 | 7 | 7 | 6 | 7 | ? | 6.60–7.05 | UX-03: Rejected sign-out must not become an unhandled promise; source + existing tests; device coverage below. |

## Baseline device observations

Driver test account on iPhone 18 Pro / iOS 27.2: signed in, inspected home, assigned trip, route list/manifest, earnings, profile, vehicles, and compliance without changing transport records. Observed: dashboard statistics precede assignments; trip route/rider information follows actions and delivery instructions; manifest has a blank linked-trip count; Back from profile → compliance returned Home instead of Profile. A rider sign-in attempt did not establish a usable session; a system password-storage prompt obstructed the result. No credential was saved through that prompt. Rider/guardian live validation remains pending.

Credentials and sign-in values are excluded from repository reports. Captures are local evidence under ignored `mobile/build/ux-audit/`; only verified test-tenant screenshots should be shared.

## Card, text, icon, and interaction decisions

| Surface | Arrangement and copy | Icon / interaction / remaining check |
| --- | --- | --- |
| Driver assignment | Rider identity, textual lifecycle status, pickup time and route remain together; active trips sort ahead of future assignments | Whole-card destination has an explicit accessible name; status is not color-only |
| Driver trip hero | Rider name replaces generic “Trip summary”; next destination precedes operational controls | Back remains available when tabs are hidden; native gesture and cold-link checks pending |
| Milestone controls | Preserve confirmation, odometer, fresh-location and independent delivery rules; “Use trip controls while stopped.” | No new lifecycle state or optimistic success; operational device acceptance pending |
| Secondary trip content | “Trip details” and “Trip notes” disclosures preserve mounted drafts | Chevron mirrors expanded state; 48-point minimum target; hidden contents excluded from accessibility tree |
| Driver summary | “Today’s summary” disclosure follows current work | Statistics never replace assignments or unresolved status warnings |
| Route manifest | Ordered sequence, real stop count, explicit “Next stop” | Label reflects first unfinished stop, not inferred vehicle position |
| Compliance document | Type, review state, expiry and filename remain visible; historical metadata collapses | Upload metadata has individual error messages; status remains submitted versus verified |
| Map | Reported location, update time and freshness have a textual “Location details” alternative | Recenter and sheets respect reduced motion; tile failure detection and native map accessibility remain unverified |
| Billing | Summary → invoice/receipt list → detail sheet; sharing failure gets an explicit alert | Record sharing does not initiate payment; native share sheet pending |
| Guardian linked rider | Preserve relationship and assistance details with the rider’s name | Per-rider trip selection blocked by missing stable ID/filter contract |
| Notifications | Tenant/recipient checks precede foreground presentation and routing | Invalid tap offers Alerts; repeated responses are cleared; OS-rendered terminated notifications remain backend-controlled |
| Account/settings | Identity, vehicles where applicable, appearance, support, then destructive account actions | Null names do not render “null undefined”; sign-out includes owned offline conflicts |
| Auth inputs | Preserve entered values on recoverable failure; concise authored errors; synchronous submission lock | Inline errors announced; secure fields retain native behavior; password change/reset not submitted during audit |

Shared cards, inputs, tabs, status badges, contact actions, list skeletons, empty states and error states retain the established token system. This pass changes hierarchy and verified failure paths; unchanged elements are source-reviewed, not declared device-approved.
