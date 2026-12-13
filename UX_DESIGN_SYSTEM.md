# Bakaroo mobile design system

Source of truth: `mobile/src/theme/tokens.ts`, `ThemeProvider.tsx`, and shared components. This document describes the existing system and this audit's acceptance rules; it does not authorize a brand replacement.

## Tokens

- Light: navy primary `#004787`, deep header `#002542`, orange accent `#FF8A00`, canvas `#f7f8fa`, white surface. Dark: canvas `#0b1423`, surface `#111d2e`, primary `#7bbcff`; orange retained. Filled buttons use semantic on-color tokens.
- Text: Inter regular/semibold/bold; Manrope headings. Sizes 12/13/15/16/18/22/28. Screen/identity 22; section 16; main content 15; secondary 13; captions/badges 12. Support Dynamic Type; do not truncate route addresses or critical status.
- Spacing: 4/8/12/16/20/24/32/40. Screen gutters 16 (12 in existing compact lists); content gaps 12–16; related metadata 4–8. Avoid nested cards.
- Radius: 4/8/12/16; card 12, input 10, chip 8; full rounding only for avatars. Flat surfaces, no gradients, zero-elevation shadows.
- Controls: at least 48-point primary touch targets; inputs at least 52 (dense 44 only where noncritical); icons 18–24 inside targets. Text may increase control height. Use platform-safe areas and keyboard-aware form scroll.

## Component rules

| Component | Specification |
| --- | --- |
| AppButton | One visual primary operation per section; outlined/ghost navigation and secondary operations; destructive confirmation; retain label geometry while busy; synchronous mutation guard is separate from disabled appearance |
| AppInput | Visible label, appropriate autofill/keyboard, nearby error, editable values retained on recoverable failure; password visibility has a named target |
| AppCard / DetailRow | Flat bordered surface; primary value/name before metadata; detail rows stack with narrow width/large text; selectable contact values |
| TripRoute / RideCard | Pickup circle and drop-off pin plus visible labels; full addresses; trip identity, rider, confirmed status, service time; no inferred arrival/delay |
| ScreenTabs | 48-point targets, selection state, wrapping/stacking for large text; preserve selection on navigation |
| Disclosure | Expanded state and contextual accessible name; secondary metadata, history and optional notes on demand; never hide the required next operation |
| AppBadge | Text conveys status independently of color; pending/review warning, failed/rejected/expired error, verified/paid success; readable unknown-status fallback |
| DetailSheet | Named header, Close, Android back, safe areas, bounded scrolling; preserve source screen context |
| RequestError / RefreshNotice | Initial failure is a recoverable error, never an empty result; background failure retains only still-authorized cache; concise safe message and contextual recovery |
| LoadingState | Busy state and readable label; background polls do not trigger a global loader or manual-refresh spinner |
| Maps | Reported location plus freshness; manual pan/zoom preserved; explicit motion-aware recenter; readable alternative; no invented ETA or pickup marker without authorized coordinates |

## Navigation and safety

Role Tabs use navigation history. Trip/manifest links validate positive safe-integer IDs; cold-link Back returns to the corresponding list. Push links are allowlisted and tenant/recipient checked. Focused trip/map workflows may hide bottom tabs while keeping explicit/native back paths; restoring a tab must restore its normal styling. Unsaved local drafts require a discard choice; pending mutations require duplicate protection. Operational transitions, odometer, fresh-location verification, independent arrival attestation and queue conflict rules remain authoritative.

## Status catalog

Actual mobile domain statuses: REQUESTED, PENDING_REVIEW, SCHEDULED, ASSIGNED, DRIVER_EN_ROUTE, ARRIVED, PICKED_UP, DROPPED_OFF, COMPLETED, CANCELLED, MISSED, FAILED, RIDER_NO_SHOW. UI labels: Requested, Under review, Scheduled, Assigned, Driver on the way, Arrived, On board, Dropped off, Completed, Cancelled, Missed, Failed, No-show. Pending local operations are labeled separately from confirmed server state. A stale pin is “Last known driver location.” No Delayed or ETA status is synthesized.

## Accessibility / platform acceptance

Text and icons need WCAG contrast checks against actual semantic backgrounds, not color alone. Decorative icons must not receive separate focus. Expanded/selected/busy/disabled states must be announced. Dynamic Type, VoiceOver/TalkBack, reduced motion, focus restoration, cutouts, Android back and iOS gestures require native verification. English is the only implemented UI language; locale-aware formatting is not localization support. App config is portrait and disables iOS tablets; unsupported orientations/tablets are not certified.

API references consulted: [Expo Router SDK 57](https://docs.expo.dev/versions/v57.0.0/sdk/router/), [Expo Router SDK 56+ import migration](https://docs.expo.dev/router/migrate/sdk-55-to-56/), [React Native 0.86 AccessibilityInfo](https://reactnative.dev/docs/0.86/accessibilityinfo). Use installed Expo Router entry points rather than external React Navigation imports.
