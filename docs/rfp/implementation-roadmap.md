# RFP Implementation Roadmap

## Planning basis and limits

This is a staged roadmap for turning the current technical baseline into a verifiable RFP delivery plan. The Cumberland County RFP main document and Functional Requirements workbook were not present in the repository or session attachments, so no Cumberland-specific requirement IDs, contractual priorities, or feature commitments are inferred here. The work below is platform-level readiness and evidence preparation, not a claim that it satisfies RFP #27-4-ITS.

The current `develop` ref is `4925adb`, identical to the requested historical comparison baseline. The November 13 production review examined an earlier source revision, `ea96b44`; substantial changes exist between that review source and the current baseline. See [`production-readiness-assessment.md`](./production-readiness-assessment.md) for the finding-by-finding reassessment.

## Phase 0 - Obtain and normalize procurement requirements

**Priority:** Gate before RFP status/priority decisions  
**Complexity:** Small to medium, depending on addenda and workbook quality

1. Obtain the official main RFP, Functional Requirements workbook, addenda, amendments, Q&A, and any referenced exhibits.
2. Identify the authoritative ID, wording, category, source document, page/sheet/row, mandatory/optional designation, and acceptance evidence for every requirement.
3. Resolve duplicate, conflicting, or ambiguous requirements with the procurement/business owner. Keep the original text and record the resolution rather than silently normalizing it.
4. Populate the traceability Markdown and CSV from those source records. Assign only the five permitted implementation statuses and cite source evidence.

**Exit criteria:** all source files are versioned or referenced by immutable hashes; every requirement and amendment is enumerated; all ambiguities and business decisions have owners and dispositions.

## Phase 1 - Close known platform release blockers

These are carried forward from the existing production review. They are not represented as RFP requirements.

| Work item | Priority | Complexity | Scope and acceptance |
|---|---|---|---|
| Verify finance serialization in MySQL | P0 verification gate | Medium | Run the existing financial readiness integration tests against disposable MySQL/Testcontainers. Confirm concurrent payment apply/void/invoice changes preserve exact ledger totals, idempotency, and audit history. Reconcile any data before release; do not infer safety from source alone. |
| Enforce tenant ride-policy settings end to end | P1 | Small to medium | Audit every create path, including admin, portal, recurring-generation, and alternate APIs. Settings that appear configurable must affect all applicable server paths, or be removed/clearly marked platform-mandated. Test each tenant setting with both enabled and disabled states. |
| Complete refresh overlap behavior | P1 | Medium | Verify two browser tabs with simultaneous restore/refresh, a lost response, stale replay outside the grace window, and an independent mobile session. Preserve replay protection while ensuring ordinary overlap does not invalidate the successful session. |
| Close trip workflow verification | P1 | Large | Verify round-trip leg lifecycle, return-leg access and notifications, offline queue state/conflicts, online-only evidence milestones, and location stop/restart on physical Android and iOS devices. Document the supported offline boundary and dispatcher fallback. |
| Approve location map data flows | P1 organizational gate | Medium | Identify the native/web map providers and data sent, then obtain privacy, procurement, contract, retention, and disclosure decisions. Exercise map outage behavior. Code inspection alone cannot close this item. |
| Verify production notification providers | P1 operational gate | Medium | Validate actual production profile/provider settings and real email/push delivery, retries, receipts, alerting, and failure recovery in staging. The startup guard is not proof of provider readiness. |
| Refresh supply-chain evidence | P1 | Medium | Run the current web, mobile, Maven, native, and release-artifact security scans. Triage every high/critical result by dependency path and runtime exposure, record owners/expiry for exceptions, and retain the output with the reviewed commit. |
| Complete production telemetry and recovery | P2 | Medium | Confirm client error events reach a retained, access-controlled system with alert ownership and safe release/correlation context. Reproduce post-commit UI/native crashes and ensure support can distinguish an unknown result from a failed mutation. |
| Complete pre-release environment evidence | P1 gate | Large | Run two-tenant role/access scenarios, staged upgrade and rollback, backup-plus-document restore, notification delivery, operational monitoring, mobile signed internal builds, and accessibility/device walkthroughs. Record environment, commit, evidence, and release-owner acceptance. |

**Phase exit criteria:** P0 tests pass against MySQL; all P1 findings are either closed with evidence or have documented, time-bounded acceptance from the authorized release owner; no unreviewed safety, integrity, privacy, or tenant-isolation risk remains.

## Phase 2 - Map RFP gaps to platform capabilities

**Priority:** After Phase 0  
**Complexity:** Medium

For each authoritative RFP requirement:

1. Trace the existing backend, database, web, and mobile behavior; identify tenant boundaries, authorization, privacy, reporting, and integration dependencies.
2. Link code and tests, then distinguish implementation from runtime verification and external commitments.
3. Classify the requirement using the permitted status set. Mark `REQUIRES_BUSINESS_EVIDENCE` for contractual or organizational proof not established by code.
4. Record dependencies, acceptance criteria, risk, estimate, and priority from the actual source wording and procurement owner direction.
5. Group true gaps into backward-compatible, tenant-configurable implementation slices. Do not create Cumberland County-specific branches or defaults unless the RFP explicitly requires configurable behavior and the business owner approves the configuration model.

**Exit criteria:** every source requirement has a trace row, evidence owner, status, acceptance criteria, and approved priority; unresolved interpretations are explicit blockers rather than guessed implementation tasks.

## Phase 3 - Implement approved gap slices

**Priority and complexity:** Set only after Phase 2

For each approved slice:

- Review current implementation and migration/API/mobile compatibility first.
- Produce a bounded implementation plan linked to actual RFP IDs.
- Implement using the feature module, tenant settings, authorization, audit, privacy, and transaction conventions already in the repository.
- Add versioned Flyway migrations for schema changes; keep generated client contracts synchronized from backend API sources.
- Test tenant isolation across reads, writes, searches, exports, caches, jobs, and notifications where applicable.
- Add focused unit/integration/security/regression/E2E tests for introduced behavior. Do not call a mocked UI flow complete.
- Update technical and functional documentation, traceability rows, risks, and evidence.
- Do not deploy to production without explicit approval.

**Exit criteria:** code review, required automated gates, relevant runtime scenario, documentation, traceability update, rollback/data compatibility plan, and evidence review are complete for each approved requirement slice.

## Phase 4 - RFP acceptance and release decision

**Priority:** Contractual release gate  
**Complexity:** Depends on scope and customer environment

Demonstrate the approved acceptance criteria in the agreed environment with representative roles, tenants, data, and integrations. Collect contractual and organizational evidence separately from application test results. Obtain business/procurement acceptance and an explicit release-owner decision. Do not describe the platform as compliant, certified, or fully accepted without that evidence.

## Current dependencies and blockers

- Official RFP main document, Functional Requirements workbook, addenda, amendments, and Q&A are missing.
- Docker/Testcontainers was unavailable in the assessment environment, preventing current execution of MySQL-backed integration tests.
- Production provider credentials/configuration, staging, physical devices, backup restore, vendor/data-processing commitments, and release-owner acceptances were not available as evidence.

## Roadmap change control

When the source RFP becomes available, revise Phase 0-4 priorities and estimates from the actual mandatory language, dates, and acceptance clauses. Keep the November 13 production findings as independent engineering risks unless a direct RFP clause maps to them; do not silently relabel them as RFP requirements.
