# Frontend architecture migration

## Audit and impact before editing application code

Measured at `786d4b4` using Node 24.24.0 and npm 11.21.3. React 19.2.9 and Vite 7.3.8 served five HTML entry points. The public application also rendered catalogue pages at build time. The workspace used Context, local state, browser storage, local transaction rules, hand-written navigation and CSS. There were 65 JS and 73 JSX source files with 38,740 lines. No TypeScript or lint gate was configured.

The original checks passed 214 business tests, 144 route and locale renders, 5 generated-page tests and 10 browser journeys over two viewport widths. Production generated 113 pages. The 10 application JS files under dist/assets totalled 1,099,409 bytes and 365,571 bytes compressed individually by Node at gzip level 6. This aggregate includes lazy chunks and excludes OCR binaries.

Two cyclic groups contained five files each. The profit calculator imported the transaction engine for a sum function. Page markup lived inside the ERP operations implementation, creating reverse imports through tables, tyre screens and documents. Other risks include a 1,352-line transaction engine, mixed session and UI code, repeated storage reads and client-only access control.

## Staged plan

1. Establish this baseline and preserve the previous branch.
2. Trace cycles, browser storage dependencies, identity flows and route assumptions.
3. Keep the existing static renderer, schema and browser demo. Slice out independent capabilities behind public interfaces. Roll back by returning to the previous branch without clearing browser data.
4. Add strict TS, incremental JS support, aliases, dependency checks and reproducible tooling.
5. Extract session, persistence, route protection and authentication. Remove the observed import cycles.
6. Standardize tokens, feedback and accessible table capabilities without replacing approved visual design.
7. Isolate network operations and client preferences. Gate dependencies and imports in CI.
8. Run functional, structural, accessibility and bundle comparisons. Record outstanding work.

## Migration record

Phases 1–3 established the original behaviour, dependency risks and scope in this file, SPEC.md and AGENTS.md. The implementation on feature/hmtp-frontend-architecture followed the plan.

| Phase | Outcome |
| --- | --- |
| 4 | Strict TS, Vite aliases, reproducible dependencies, lint, formatter and source graph checks |
| 5 | Protected route shell, lazy screen entry, schema-validated login, storage and session services, public commerce interface and shared rules. Both import cycles removed. |
| 6 | Semantic CSS, navigation breadcrumbs, accessible dialog and feedback, responsive login, shared search, sort, selection, export and column preferences |
| 7 | Explicit demo configuration, typed API transport, Google identity contract, query provider, table preference store, typed staff draft, shared access-window validator and negative boundary tests |
| 8 | Local validation and build comparison below. Follow-ups remain tracked here. |

### Technology choices

Keep React 19, Vite 7, Lucide, CSS and native controls. React Router DOM handles entry, Zustand holds display preferences, TanStack Table supports shared records, React Hook Form and Zod support login and validation, and TanStack Query handles optional identity requests. Use Vitest, Testing Library, existing Node tests, Playwright, axe-core, ESLint and Prettier. Preserve existing graphics and date calculations. There is no new use case for a second style system, animation engine, chart library or date picker. Injected transport covers HTTP tests without inventing a workspace API.

### Validation

| Local check | Previous | This branch |
| --- | ---: | ---: |
| Node tests | 214 | 216 |
| Vitest tests | No suite | 12 |
| Role and locale render checks | 144 | 144 |
| Generated pages | 113 | 113 |
| SEO and static output tests | 5 | 5 |
| Cyclic source groups | 2 | 0 |

The clean install, strict type check, lint with zero warnings, formatting check, browser and SSR production builds passed. The graph scan covered 168 source files and 685 resolved dependencies. ESLint covers applicable JS, JSX, TS and TSX sources. Strict TypeScript covers the new layers, with 24 typed source files and selected JS checks. Legacy JSX is still incremental.

The complete browser suite passed six Playwright scripts at 1280 and 390 px. Login and Users & Access returned zero axe violations at both widths. Keyboard sign-in, Escape and focus return, selected CSV, cross-tab staff changes, customer orders, inventory, tyre care, OCR, HR and payroll were exercised.

An earlier Chromium run lost a renderer in the two-tab tyre scenario. Another browser build timed out during navigation. The successful full run used headless Chromium 158 with GPU compositing disabled and bounded disk and media caches. No assertions were removed. A separate production preview passed ten entry, alias and sitemap HTTP checks and repeated the architecture and tyre journeys at both widths. [UNCONFIRMED] The original browser crash cause and GPU-specific behaviour on physical devices.

### Bundle comparison

Both revisions were measured using Node zlib at gzip level 6. HTML rows count unique JS references in the page source before lazy loads. The four commerce pages share the same shell. The totals include optional modules and are not a per-visit download estimate.

| Bytes | Previous | This branch | Change |
| --- | ---: | ---: | ---: |
| Public HTML JS references, gzip | 149,870 | 150,922 | +1,052 |
| Commerce HTML JS references, gzip | 188,865 | 182,869 | −5,996 |
| All application JS, raw | 1,099,409 | 1,288,186 | +188,777 |
| All application JS, gzip | 365,571 | 423,097 | +57,526 |

Code splitting keeps the optional Google and query code out of the default entry. The new routing, form, validation and table dependencies increase aggregate JS by 15.7% compressed. Prioritize browser measurements of login and large tables before further splitting. [UNCONFIRMED] Field timing, cache hit rates and performance on low-end devices.

### Remaining work

1. Migrate remaining transaction, payroll and accounting slices to strict TypeScript in small behaviour-tested changes. Enforce more granular boundaries within legacy commerce after each extraction.
2. [UNCONFIRMED] Agree real API contracts, server identity, authorization, session expiry and synchronization before using private records. No backend work is included.
3. [UNCONFIRMED] Complete assistive technology, device and full-site WCAG 2.2 AA reviews. Extend keyboard coverage to existing drawers and menus.
4. Exercise high-volume inventory and long-ledger sorting. Measure interaction latency and load real-device traces before setting budgets.

## GenX Tread tenant subscription · Revision 9

Branch `feature/genx-tread-saas-standards` starts from `9e88d00` on `feature/hmtp-frontend-architecture`. The branch includes the existing HR and shop changes. Review the [HMTP walkthrough and limitations](SUBSCRIBER.md) against [SAAS-Standards](https://github.com/Hasitha3513/SAAS-Standards/tree/60d5cc9adcc272cd8d5c901618c2b5e7f8eed0ff). The standards repository stays independent.

- [x] Resolve the typed HMTP staff suffix before checking credentials. Preserve the customer flow, sample shortcuts and Settings URLs.
- [x] Add a tenant subscription ledger with one company billing group, an explicit payer appointment, daily proration and a separate invoice history. Use live HR-linked counts only to quote capacity. Recheck the roster before saving.
- [x] Add a React view for the head office manager and appointed payer, including notices, invoice details, effective expiry, limit, price acceptance, partial payments, electronic holds and simulated resolution.
- [x] Add a Chapter 43 export validator and regression coverage for stale writes, access, amounts, billing dates and payment replay.
- [ ] Future work requires server authorization, trusted identity verification, durable assignment events, contract publication, isolated database provisioning and independently reconciled provider outcomes. The private operator portal and deployment are outside this branch.

No existing workspace schema changes. The new company-level ledger has its own validated storage key. Review was limited to the HMTP frontend. A successful local check does not satisfy the separate G1, G2 or G3 release approvals.

## ERP Standard remediation · phase 10 historical record

Branch `feature/genx-tread-erp-standard-closure` starts from reviewed main `92e2f70`. See [remediation summary](ERP_STANDARD_CLOSURE.md) and [256-row gap register](docs/ERP-STANDARD-GAP-REGISTER.csv).

- [x] Phase 1: optional strict receipts, GRNI, independent invoice matching, tax snapshots, issued contact snapshots, separation of employment exit and recovery, independent till review.
- [x] Phase 2: local module gates, assignment-version access recertification, legal hold and independent retention eligibility review.
- [x] Phase 3: purchase requisition, supplier qualification/agreement, monthly purchase commitment ceiling, disbursement request and independent review.
- [x] Phase 4: local privacy access/redaction review, risk mitigation and finding retest, managed warehouse bin capacity and quarantine release.
- [x] Phase 5: supplier advance allocation/refund, approved masked beneficiary, bank batch evidence and uncertainty control, service procurement and AP liability.
- [x] Phase 6: 64 requirement-specific planning, reconciliation and review workpapers, validated inputs and calculated results, independent review and version history. Not operational closure.
- [x] Phase 7: atomic clock import, self-service employee shift swap consent and independent review, live-stock replenishment requisitions, calibration and sampling/CAPA batch holds.
- [x] Phase 8: independent local managed asset acquisition, custody, verification, and sale/retirement/missing write-off with balanced disposal postings.
- [x] Phase 9: controlled recruitment, evaluated interviews, independent dated offer, position reservation, accepted-term and expiry validation at hire.
- [x] Phase 10: reviewed multilingual message templates, consented fallback, redacted knowledge publishing, obligations, incident evidence and independent trade discrepancy receipt holds.
- [ ] Remaining applicable requirements in the 256-row register: 61 untouched partial/gap rows (29 P0, 23 P1, 9 P2); 57 workpaper-only rows still need operational integration and 44 improved local rows retain residual scope. Repeat independent acceptance once implemented.
- [ ] [UNCONFIRMED] Production architecture and backend, verified security and statutory evidence; conditional industry requirements. Do not mark the standard compliant or deploy this branch with these decisions pending.

## Operations and follow-up workflows

Branch `feature/genx-tread-erp-operations` continues the original ten phases at `8268dc3`. Read the [operations guide](docs/ERP-OPERATIONS.md) and [current trace](docs/ERP-OPERATIONS-TRACE.csv) alongside the historical register.

- [x] Require matching on new supplier orders and recognize accepted cash-on-delivery quantities once. Retain historical payment compatibility.
- [x] Add independently reviewed branch controls for finance, tax, personnel, payroll, fleet trips, stock handling, POS, customer balances, evidence and imports.
- [x] Bind role checks, approval limits, local membership changes and subscriber evidence to the corresponding account or source record.
- [x] Add 76 controls and 42 dated workpaper actions covering the 61 open and 57 workpaper-only IDs in the prior register. Keep their residual acceptance requirements visible.
- [x] Pass variable pay through payroll safeguards and supplier reorder proposals through a separate Finance review. Other workpaper actions require manual completion evidence.
- [ ] Validate conditional industry scope, production policies and authoritative server behavior separately. No production data migration, live integration, merge or site deployment in this branch.
