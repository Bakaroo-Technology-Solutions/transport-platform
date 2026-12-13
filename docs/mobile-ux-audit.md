# Mobile UX audit

Reviewed the routed screens and their shared cards, fields, buttons, badges, icons, loading states, errors, and empty states. The changes below are implemented in `mobile/`.

## Screen review

| Screen | Finding | Change |
| --- | --- | --- |
| Driver home | Navigation competed with trip actions; generic overview text added little. | Quieter “View all trips” action; consistent trip cards; removed overview subtitle. |
| Rider and guardian home | Active trips lacked identifying context; routes were absent or inconsistently presented. | Trip numbers, labeled pickup/drop-off timelines, readable action placement. |
| Driver trip list | Separate card design from home; filters sat inside excess padding. | Shared trip cards and responsive filters; full addresses; clear navigation affordance. |
| Rider and guardian trip lists | Pickup and drop-off looked interchangeable; filters and errors lacked consistency. | Labeled route timelines; shared filters; clearer empty states and cached-data notices. |
| Driver trip details | Contact cards pushed actions down; repeated back link; crowded status/schedule rows; internal earnings terminology. | Moved contacts below operational information; removed duplicate navigation; wrapping rows; concise action labels and earnings copy. |
| Rider trip details | Track links opened details without a map; section titles lacked padding; fixed label columns squeezed values. | Connected tracking links to the live map; padded sections; responsive detail rows; consistent cancellation copy. |
| Guardian trip details | Unlabeled route addresses and inconsistent participant labels. | Shared route and detail rows; consistent headings and wrapping actions. |
| Live tracking | Polling could reset the camera; a failed trip refresh could replace the map; details action scrolled with names. | Preserve pan/zoom; explicit Recenter; retain map with an error notice; keep details action outside the scrolling summary. Location requests pause when trip status refresh fails. |
| Route list | Tappable cards had no button role or navigation cue; duplicated empty-state copy. | Accessible route buttons, chevrons, trip counts, concise empty state. |
| Route manifest | Duplicate back link; addresses clipped to two lines and lacked stop labels. | Grouped summary; labeled, wrapping stop routes; distinct notes and stops sections. |
| Rider and guardian billing | Amounts squeezed into a 45% column; actions embedded in metadata; support preceded financial records. | Vertical record cards; labeled balances and amounts; full-width record actions; support at the end. |
| Driver earnings | Large amounts competed in narrow columns; the pending amount lacked currency; entries ran together. | Stack summaries on smaller layouts; consistent currency formatting; clearer payout rows and entry spacing. |
| Driver profile | Different filters and fixed-width data labels; abbreviated qualification dates and raw status values. | Shared filters and detail rows; formatted dates; explicit qualification labels; readable status text. |
| Rider and guardian profiles | Three different data-row arrangements; inconsistent section names; raw status values. | Shared responsive rows; consistent Contact, Addresses, and Emergency contact sections. |
| Vehicles | Detail layout differed from profiles; ownership/assignment copy was long. | Shared detail rows; concise assignment text; retained document expiry sections. |
| Linked riders | Raw relationship enums; inconsistent capitalization and pickup terminology; long names could crowd status. | Readable relationships; sentence-case tags; wrapping names; consistent “Authorized pickup.” |
| Alerts | Notification type styled like status; read/unread distinction was weak; row actions had identical accessible names. | Type text separated from a “New” badge; unread border; contextual read-action labels; bell empty state. |
| Compliance | Raw document types; issue titles followed badges; metadata crowded; modal margins ignored safe areas. | Readable types; title-first issue cards; shared metadata rows; safe-area document picker; concise file requirements. |
| Document upload | Hardcoded top padding; filename and document type combined; iOS picker closed on each change. | Safe-area layout; separate type and filename; persistent iOS picker with Done and explicit text colors. |
| Sign-in | Repeated marketing copy and redundant password placeholder. | Retained branding and visible field labels; removed filler and placeholder repetition. |
| Password recovery/reset | Duplicate sign-in actions after success; verbose success text. | One return action on success; concise instructions; retained account-existence privacy wording. |
| Required password change | Vague “Make it yours” title. | Explicit title and brief sign-in-after-change instruction. |
| Legal consent | Oversized checkbox-row targets were not guaranteed; checkmark contrast mismatched manual themes; button label changed while busy. | Minimum touch height; semantic contrast; stable button label. Legal document content and separate acceptance remain intact. |
| MFA setup | Description repeated the title; nested card added extra margin. | Shorter instruction and consistent card spacing. |
| Appearance, account actions, support | Support presentation differed across screens; headings lacked consistent semantics. | Support card with phone/email icons; appearance heading role; retained deletion confirmation and sign-out protection. |
| Offline sync and error states | Mechanical “action(s)” wording and unstructured loading announcements. | Natural pluralization; shorter sync copy; loading accessibility state and clearer error headings. |
| App navigation | Trips and Alerts used different icon metaphors across roles; “tenant” leaked into fallback copy. | Consistent car/bell icons; provider wording; decorative icons excluded from accessibility focus. |
| Unsupported access / not found | Existing recovery actions were clear. | Reviewed; retained existing behavior. |

## Shared layout decisions

- Pickup uses a circle; drop-off uses a pin. Text labels carry the meaning independently of color.
- Details stack at narrow widths or enlarged system text sizes. Addresses are not truncated.
- Filters wrap, remain at least 48 points high, and expose selection state.
- Section headings use sentence case and a consistent size. Removed decorative section bars.
- Buttons retain their label geometry while loading. Press feedback uses opacity without scaling the layout.
- Badges distinguish review, payment, expiry, and severity states with semantic theme colors.
- Currency formatting tolerates missing or malformed values instead of throwing during rendering.
- Long GPS histories no longer expand into function arguments when calculating map bounds.

## Verification scope

Passed: TypeScript, ESLint, 50 test suites (241 tests), and iOS/Android bundle exports.

Automated coverage includes narrow layouts, enlarged text, long addresses, malformed currencies, trip filters, rider tracking links, map retention after failed refresh, preserved cancellation drafts, and the existing authentication, document, billing, and trip-action flows.

Sign-in and password recovery were visually inspected in the iOS simulator. Authenticated screens were reviewed in source and component tests; they have not all been visually exercised with live accounts. Android native interaction, VoiceOver/TalkBack, map gestures, and full device performance still need device checks. Bundle exports do not establish crash-free or jitter-free operation.
