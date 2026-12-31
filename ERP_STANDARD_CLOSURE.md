# GenX Tread — ERP Standard remediation

For `feature/genx-tread-erp-operations` see the [current operations guide](docs/ERP-OPERATIONS.md) and [256-row trace](docs/ERP-OPERATIONS-TRACE.csv). New purchase orders now require invoice matching. The original register and phase notes below describe the earlier branch and retain their historical counts.

## Historical record for phases 1–10

Review baseline: ERP-Standard `ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98`, TyreShop main `92e2f70ba8a049ba6840109aa9f8ba61de03792b`. Feature branch: `feature/genx-tread-erp-standard-closure`.

## Scope and status

This release improves existing frontend demonstration behavior; it is **not an all-gaps closure, production deployment or ERP Standard certification**. Keep the existing tyre store, ERP catalog, public routes and legacy purchase behavior. Do not merge or deploy. Backend implementation is intentionally held; conditional industry scope has not been confirmed. The original audit covered 39 modules and 256 submodules (76 demo, 107 partial, 50 gap, 23 conditional). Of the 157 prior partial/gap rows, 45 were P0, 92 P1, 20 P2. Local improvements touch 101 requirement rows: 44 operational/demo improvements and 57 workpaper-only rows. Of the original 157 partial/gap rows, 96 have received some improvement and 61 have not yet received remediation (29 P0, 23 P1, 9 P2). The 71 unchanged baseline-demo rows and 23 conditional rows remain separately classified. All improved and workpaper rows retain residual requirements. See [the full traceability register](docs/ERP-STANDARD-GAP-REGISTER.csv). Classifications reflect the original audit, not a recalculated production compliance score.

## Delivered phases
1. **Transaction controls:** optional strict PO recognizes accepted goods into GRNI and independently approved matched supplier invoice into payable. Original tax allocation is snapshotted per approved bill. Historic new document issuer/party snapshots. Local independent till review and employment end revocation separated from recovery.
2. **Local governance:** branch-specific, effective-dated module toggles for route planning, report builder, scheduled reports and supply scenarios; access reviews tied to exact local account revision; document retention and independent hold release, disposal eligibility review without deletion.
3. **Procurement:** independent requisition approval and partial conversion with quantity and unit-price limits; local supplier qualification, effective fixed-price single-SKU agreement and monthly purchase budget with commitment ceiling at order. Strict invoice disbursements reserve the available amount until independently approved and recorded with evidence. Guard legacy paths against duplicate approved bill references and reserve conflicts.
4. **Local compliance and warehouse:** allowlisted privacy access summary with independent approval bound to exact record set, stale review rejection and erasure eligibility only; independent risk mitigation and audit retests; independently approved, branch-local warehouse bins with unit capacities, quarantine placement, sale/pick denial and explicit release.

5. **Supplier settlement and service procurement:** reserved advances, independent allocation/refund, masked beneficiary versions, manual batch evidence with uncertainty/retry controls, certified service invoice and payment without inventory movement.

6. **Standards workpapers:** 64 requirement-specific local calculation and review workflows, with role-filtered navigation, source reference validation, calculation results, draft/submission/independent review, return/revision and archive. Workpapers never alter operational source transactions, permissions, stock or payroll. Scenario rates and business assumptions are explicitly user-entered and provisional.

7. **Operational frontend:** independent clock import into attendance, future single-day roster swap requiring both employee consents, policy-controlled live-stock requisitions, instrument calibration evidence and effective Quality/CAPA batch holds with independent retest release.

8. **Fixed asset lifecycle:** independent capitalization into Equipment and Cash, versioned custody and physical verification, disposal of sold, retired or independently confirmed missing assets with clearing, accumulated depreciation and gain/loss reconciliation. Pending disposal freezes depreciation and disposed assets cannot be charged again. No statutory or external accounting certification.

9. **Controlled recruitment:** optional controlled applicant mode, independently reviewed interview scoring, dated offer and vacancy-reservation checks, manual candidate acceptance evidence, and exact accepted-term matching at hire. Existing legacy applicants still work.

10. **Communication and governance:** versioned multilingual message templates, consented fallback retaining failed attempts, independently reviewed redacted internal articles, policy obligations, fictional accident/incident evidence and trade discrepancy control of open purchase receipts.

## Using the changes
- Engagement includes approved message templates and internal knowledge articles. Workspace controls includes dated obligations and safety incidents. Supply desk trade discrepancies block receipt when explicitly held until independently cleared.
- HR Recruitment creates controlled applicants by default. Shortlist, schedule, record and independently review interview, propose/approve dated offer, record acceptance, then hire using the exact accepted terms. Legacy applicant mode is retained for earlier workflows.
- Financial planning / Fixed assets includes managed acquisition, custody and count evidence, and disposal; older quick register remains supported.
- Clock imports are in HR attendance; shift swaps in HR roster and employee self service. The new Supply desk Replenishment panel converts live shortage suggestions into normal requisitions (not orders). In Tyre lifecycle, Quality inspection & CAPA controls sampling, calibration evidence, corrective action and hold release.
- Open Standards workpapers from Workspace (HR: HR & payroll tab). Select the module/workflow, complete its specific form, submit for independent review, revise returned workpapers and archive approved evidence. A workpaper is not an authorization to post.
- In Supply desk, use Purchase requisitions, Supplier controls, Purchase budgets, Invoice matching and Supplier payment approvals. Strict purchases require an independently approved matched invoice before payment and an independently approved payment request before local posting. Existing full-receipt POs remain unchanged. New manually created POs can select strict matching; requisition conversion always uses strict matching.
- Manager configures branch-level Workspace controls / Module entitlements. Managers and authorized Accounts users may independently review applicable evidence; local demo identities, not production roles, are used for maker-checker decisions.
- Warehouse bins are defined per branch and independently reviewed. The bin rules apply to location, receipt, metadata changes and stock restoration into a managed bin. New quantities left unassigned remain available for placement; bin capacity is depot unit count only. Quarantine blocks normal allocation and picking, and explicit Manager release does not override separate quality holds or recalls.
- Workspace controls includes Privacy requests, Risk mitigation and Audit findings. Privacy approvals cover a subject-only, allowlisted local summary, not secure data delivery or actual erasure.
- Document control is an evidence register. No file destruction, private document storage, remote session revocation or live banking occurs.
- Local purchase commitment budget applies to ordered documents by cost centre and month. Existing unregistered suppliers retain the baseline policy. Approved suspension/expired qualification prevents new commitments; existing payables remain payable.

## Outstanding and release conditions
- All rows of the register marked open or conditional require additional work or scope approval. Improved rows are not certified closed.
- Production tenant provisioning and isolation; trusted federation, MFA and session management; server-enforced permissions/SoD; transactional durable posting, concurrency and outbox; secure files, external gateway and webhooks, backup/restore, audit, privacy and statutory tax/payroll/filing need backend services and specialist validation. Do not create fake production compliance through browser-only state.
- Additional local workflows not covered by these commits include, among others, full warehouse execution and weight/dimension capacities, offline POS reconciliation, statutory review evidence, additional compliance request types, expanded HR, plans, analytics and integration governance. See each requirement in the register.
- Manufacturing, rentals, projects and recurring customer-contract billing remain conditional; do not assume they belong to tyre retail and service.
- Full independent P0/P1/P2 re-audit and business owner acceptance required before any release.

## Verification
- `npm run check` completed successfully: TypeScript check, lint, architecture, formatting, 245 business/domain tests (phase 10), 21 UI/API tests, 150 route renders with no errors, production client/SSR build and 5 static-site tests.
- Focused `tests/erp-standard.test.js` adds 29 regression scenarios covering the new local safeguards.
- New `scripts/erp_standard_journey.py` passed on Chromium at widths 1280 px and 390 px: entitlement change, requisition approval and conversion, warehouse bin approval and redacted privacy review.
- Phase 6 workpaper browser journey passed independently on Chromium at 1280 and 390 px (create, submit, independent approval, archive and history).
- Phase 7 browser journey passed at 1280 and 390 px for policy-controlled live replenishment and batch hold/retest; clock import and shift swap have focused domain regression coverage.
- Phase 8 fixed asset journey passed at 1280 and 390 px (acquisition, depreciation and independent disposal).
- Phase 9 controlled recruitment journey passed at 1280 and 390 px (interview, approved offer, response and hire).
- Phase 10 browser journey passed at 1280 and 390 px (multilingual versioned template, independent incident correction and document discrepancy clearance).
- No real payments, deployment or production acceptance. The full existing browser suite passed on the stable phase 4 tree. Subsequent phases passed the full non-browser check and their listed focused desktop/mobile browser journeys; the entire unchanged browser suite has not been rerun against the final phase 10 tree.
