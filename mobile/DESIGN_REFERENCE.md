# Mobile styling reference

The supplied composite image is a visual reference only. Its sample services, providers, booking flow, confirmation flow and profile menu are not product requirements.

## Retained application content

Trips are assigned to drivers within the tenant. The original driver dashboard metrics, upcoming assignments, workspace actions, trip statuses, detail fields, route manifests, vehicles, compliance documents, profile fields and role-specific navigation remain in place. Rider and guardian views show their existing trip and account information. No service catalog, service-selection booking flow, booking review or booking confirmation has been introduced.

Legacy mobile ride-request links are removed. Old rider/guardian schedule URLs redirect to their trip list. Existing backend APIs and tenant assignment rules are unchanged.

## Visual treatment

Login and signed-in screens share a neutral off-white canvas, navy signed-in headers with white text and icons, white bottom navigation surfaces, navy body text, orange action and selection colors, modest card corners, subtle borders, and the same typography scale. Only login shows the Bakaroo logo. Signed-in home headers show the transport provider name. Other signed-in screens use white page titles on the same navy header. Greetings sit directly on the canvas with a short role-specific subtitle, and empty states stay compact. Signed-in headers and detail sheets finish with a shallow curved orange ribbon; section headings use a small orange accent. Home summary tiles remain icon-free. Related home destinations share a grouped card, compliance issues expose a direct review action, and active tabs use a muted warm background. Profile, trip, and document summaries share bordered surfaces and the same section heading style. Tenant theme-picker colors apply only to tenant web screens; the mobile app always uses its own fixed navy/orange palette.

The sign-out transition fix prevents the previous account from being restored while credentials are being cleared; it does not change permissions or trip workflows.

## Validation

Run `npm run typecheck` and `npm run test:ci` in `mobile`. Android verification uses synthetic data in an isolated emulator. The release APK targets the production HTTPS backend and excludes local fixture credentials and certificate resources.
