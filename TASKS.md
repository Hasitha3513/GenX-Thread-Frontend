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
4. Phase 4 covers synthetic inventory and ledger workloads. Collect representative real-device traces before setting budgets.

## GenX Tread tenant subscription · Revision 9

Branch `feature/genx-tread-saas-standards` starts from `9e88d00` on `feature/hmtp-frontend-architecture`. The branch includes the existing HR and shop changes. Review the [HMTP walkthrough and limitations](SUBSCRIBER.md) against [SAAS-Standards](https://github.com/Hasitha3513/SAAS-Standards/tree/60d5cc9adcc272cd8d5c901618c2b5e7f8eed0ff). The standards repository stays independent.

- [x] Resolve the typed HMTP staff suffix before checking credentials. Preserve the customer flow, sample shortcuts and Settings URLs.
- [x] Add a tenant subscription ledger with one company billing group, an explicit payer appointment, daily proration and a separate invoice history. Use live HR-linked counts only to quote capacity. Recheck the roster before saving.
- [x] Add a React view for the head office manager and appointed payer, including notices, invoice details, effective expiry, limit, price acceptance, partial payments, electronic holds and simulated resolution.
- [x] Add a Chapter 43 export validator and regression coverage for stale writes, access, amounts, billing dates and payment replay.
- [ ] Future work requires server authorization, trusted identity verification, durable assignment events, contract publication, isolated database provisioning and independently reconciled provider outcomes. The private operator portal and deployment are outside this branch.

No existing workspace schema changes. The new company-level ledger has its own validated storage key. Review was limited to the HMTP frontend. A successful local check does not satisfy the separate G1, G2 or G3 release approvals.

## Phase 1 · Frontend data safety

Local branch `feature/phase1-data-safety` starts at `92e2f70`. Pending review. No deployment or backend changes.

- F1–F3 preserve invalid values, isolate basket and preference recovery, and suspend stale workspace views.
- F4 rechecks the local transaction under a Web Lock where supported. Overlapping writes require manual review. The existing request IDs and revision checks remain in use.
- F5 identifies exclusions in the all-branch export and keeps the totals preview read-only.
- Verify with `npm run check` and `npm run test:browser`. No storage key or backup schema changes. Use a separate synthetic profile for recovery tests.

## Phase 2 · UI and accessibility

Local branch `feature/phase2-ui-accessibility` carries forward the pending Phase 1 work from `92e2f70`. No publication or backend changes.

- Preserve the brand, five entry points, transaction handlers and workspace keys. Reuse the existing responsive navigation, dialogs, locale dictionary and design tokens.
- Test keyboard focus in the public menu, store filters, ERP drawer, table options and skip link. Confirm Escape returns focus, desktop resize releases the workspace and Ctrl+K still opens search.
- Test English, Sinhala and Tamil labels and narrow touch targets. Keep username and password errors distinct. The optional Google profile check has a 15-second timeout.
- Automated samples do not establish full accessibility conformance. Manual assistive technology and real-device verification remain open.

## Phase 3 · Code quality and incremental TypeScript migration

Local branch `feature/phase3-typescript` carries forward the pending Phase 1 and 2 changes. Frontend review is pending.

- Session lookup, branch-aware sign-in and payslip lines now use strict TypeScript. Keep existing redirects, storage keys and the legacy slip markup.
- Pricing, return allocation, basic earnings and journal impact use checked JavaScript under `src/domain/rules` so Node can still import the commerce modules directly. Sales and returns share the same tax and levy totals.
- Run `npm run check` and `npm run test:browser`. Regression coverage includes partial refunds, leap-month pay, serialized legacy approvals, journal boundaries, session identity and missing or zero earnings.
- The transaction engine, payroll orchestration and ledger posting remain JavaScript. Continue migrating them in small tested slices. No backend, storage schema or dependency changes.

## Phase 4 · Performance and verification

Local candidate on `feature/phase4-performance` based on `92e2f70`, including uncommitted Phases 1–3. Review pending. Node 24.22.0, npm 11.19.1, Python 3.14.4, Playwright 1.66.1 and Chromium 153.0.8010.12. No backend, storage format or CSS changes.

### Measurements

The comparison uses the same synthetic input on the working tree immediately before Phase 4 and after the changes. Times are medians of five fresh Node processes per version, alternating the run order. They exclude fixture generation, DOM rendering and assertions.

| Workload | Before | After |
| --- | ---: | ---: |
| Search, price sort and pattern grouping for 10,000 SKUs | 174.2 ms | 18.3 ms |
| Post and sort 25,000 ledger rows and compute trial balance from 5,000 sales and 10,000 payments | 507.9 ms | 17.0 ms |
| Distinct wheel frames requested on /#world before opening the guide at 390 and 1280 px | 114 | 1 |

Catalogue grouping retains first-seen order and groups by brand and pattern. Ledger indexes are local to each calculation. Earlier receipts still count toward advances when the report starts later. The guide defers its image queue until the wheel transition or interaction. The film dialog uses the existing smaller rendition on narrow screens and with Save-Data. Application JavaScript including optional chunks measured 433,596 gzip bytes, up 106 bytes from Phase 3. Web Vitals runs only in the test browser.

Local Chromium p75 across five unthrottled fresh contexts per cell, with 850 px viewport height. The home action opens the film dialog. The login action submits an empty form to trigger validation.

| Viewport | Page | LCP (ms) | INP (ms) | CLS |
| --- | --- | ---: | ---: | ---: |
| 390 | Home | 184 | 72 | 0.01240 |
| 390 | Login | 372 | 16 | 0.00386 |
| 1280 | Home | 192 | 112 | 0.00030 |
| 1280 | Login | 424 | 16 | 0.00023 |

### Verification and limits

- `npm run check` passed with 222 Node cases, 50 Vitest cases, 145 route and locale renders, 113 generated pages, five static checks and zero architecture errors. The shared grid sorted, paged and searched 5,000 synthetic ledger rows. Vite still reports ignored module directives in dependencies.
- All nine browser scripts passed. The production preview passed five entry checks at 320, 360, 768, 1280 and 1920 px. Firefox spot checks found no document overflow on those entries at 320, 768 and 1920 px. Both synthetic invoice exports matched the Chapter 43 Revision 9 contract at `60d5cc9` and the balance checks.
- An initial desktop automation run sent keys before the guide became interactive. The test now waits for the accessible slider and its first guide frame. Keyboard rotation and exploded view passed on both widths.
- Field p75 remains unknown. The synthetic samples do not establish real-device performance, storage capacity, full accessibility conformance or production readiness. WebKit, live identity, live payments and remote CI were not exercised. Recheck field metrics when an approved pilot provides representative data.

## Phase 5 · Critical data integrity and recovery

Branch `feature/phase5-data-integrity` carries forward the uncommitted Phase 1–4 frontend from `92e2f70`. Review pending. No backend or dependency changes in this phase.

- R1 and R5 use a temporary receipt per source basket. A saved order, pending approval or completed merge can finish cleanup without repeating the transaction. A changed source is preserved. If a merge destination changes, review the destination before explicitly discarding the remaining guest copy.
- R2 stops a missing branch before sample initialization, rendering or a transaction. Returning to HQ requires explicit selection.
- R3 validates receipts per operator and branch, pauses unreadable delivery queues and exports only their original contents. A generic render error has no workspace download.
- R4 checks required collections and present optional lists before upgrading the root or branches. Malformed workspace recovery exports the exact failed input. Legacy records with absent optional lists remain supported.
- Run `npm run check`, `npm run test:browser` and `npm run test:performance`. Additional preview checks used the synthetic ee88b7d fixture and a margin approval with an injected cleanup failure. The remaining mobile target work (R6) is outside this phase.

## Phase 6 · Accessibility and UX completion

Branch `feature/phase6-accessibility-ux` carries forward the uncommitted Phase 1–5 frontend from `92e2f70`. Review pending. No backend, storage or dependency changes in this phase.

- R6 restores the internal 44 × 44 CSS pixel minimum for the tested carousel, discovery and order controls. Narrow screens wrap machinery navigation where needed and position the globe playback button above the vehicle row below 367px.
- Keyboard focus pauses carousel rotation. Left and right arrows on film tiles move selection and focus together. Customer order filtering keeps the original status values across English, Sinhala and Tamil.
- `scripts/accessibility_journey.py` checks viewport overflow, target dimensions, focus, hit testing 21px from the centre, selection and order dialog focus recovery at 320px and 390px in all three languages. The six cases passed in development and production preview.
- Verification passed with `npm run check`, `npm run test:browser` and `npm run test:performance`. Manual screen reader and physical touch device checks remain outstanding.

## Phase 7 · Concurrent sales, receipts and checkout

Branch `feature/phase7-concurrency-tests` carries forward the uncommitted Phase 1–6 frontend from `92e2f70`. Review pending. No changes to backend, dependencies, storage format or transaction calculations.

- Reproduced duplicate partial goods receipts and supplier payments. A storage event could refresh the workspace revision while a dialog retained the original quantity or payment. The dialog now disables submission and explains how to reopen the document when its status, receipt count or payment position changes.
- Added two-tab regression checks for the last available POS unit, checkout of the same basket, partial goods receipt and partial supplier payment. Verified that lock denial preserves the original workspace bytes and that the losing tab cannot overwrite the winning transaction. Reopening a document allows a deliberate second receipt or payment.
- Local verification passed with `npm run check`, `npm run test:browser`, `npm run test:performance` and `git diff --check`. Coverage is limited to the local demo in Chromium with Web Locks. Lockless concurrency, cross-device coordination and release approval remain open.

## Phase 8 · Release candidate verification

Branch `feature/phase8-release-verification` carries forward Phase 1–7 from `92e2f70`. The verified snapshot includes 22 untracked files. Review and hosted CI remain pending. No backend, dependency or storage changes.

- Clean offline npm installation and dependency tree validation passed. Local Node 24.22.0, npm 11.19.1 and Python 3.14.4 differ from hosted CI. Build checks, 222 Node tests, 69 Vitest cases, 145 route renders, five static checks and production preview passed.
- After a browser crash and loading failures, isolated each mobile viewport and language in a fresh session. All nine browser journeys passed together without relaxing timeouts or assertions. Both subscription exports passed the Revision 9 reference check at `60d5cc9`.
- The 48-line A4 sales sample had a footer-only third page. Adjusted printed cell spacing and footer pagination. The final short sale, two-page long sale and subscription samples passed automated checks and visual review. See TESTING_STRATEGY.md for reproduction.
- Production hold. npm audit returned 15 affected package entries including one critical development dependency. The runtime subset had two high and two moderate entries. Review dependency remediation and licence obligations, then repeat on a reviewed commit with hosted CI. The local working tree is not an approved release.

## Phase 9 · Final UI, functional review and dependency remediation

Branch `feature/phase9-frontend-remediation` carries forward pending Phases 1–8 from `92e2f70`. Local review complete. Hosted CI and release approval remain pending. No backend, storage format or pricing changes.

- Updated React Router DOM, Zod, Vitest, jsdom, typescript-eslint and ESLint. Removed the two v7 migration flags. Clean install and dependency tree checks passed. The full npm audit fell from 15 affected entries to zero, and the runtime audit from four to zero. ESLint 9 remains deprecated while the React and JSX accessibility plugins declare support through 9.
- Empty quote, bulk and deal identifiers cannot submit the regular basket. Reselecting an active fulfilment mode preserves payment selection and reference. Added missing product guards, accessible zoom labels, translated checkout guidance, order feedback and mobile sizing for Tamil language selection and reward redemption.
- All 223 Node and 69 Vitest tests, 145 route renders and five generated-page checks passed. After an initial 390px HR timeout in Chrome, all nine browser journeys passed in one Chromium headless shell run with unchanged timeouts. The original timeout's cause is unconfirmed. A4 invoices, both subscription exports, eight responsive checkout cases and production preview passed. Storefront screenshot differences from Phase 8 were confined to Tamil language selector text.
- Aggregate application JS grew from 436,463 to 458,684 bytes gzip across lazy and initial chunks. Physical-device and screen-reader review, other engines, approved commit, CI and production integration remain open.

## Phase 10 · Frontend finalization and integration readiness

Branch `feature/phase10-frontend-finalization` carries the pending Phases 1–9 on `92e2f70`. Local demo candidate only. Review and hosted CI pending.

- Validate public API bases and request paths, normalize setup failures and ignore cancelled responses before session callbacks. Added regression coverage for provider startup, stale Google callbacks, transport errors and empty response contracts.
- Documented local configuration, integration prerequisites and rollback in DEVELOPMENT_GUIDE.md. Preserved the existing UI, browser writer, data formats, pricing and dependency lockfile.
- Keep production on hold until the reviewed revision passes hosted checks, real device, assistive technology and cross-engine review. Live auth, tenant isolation and server transactions require approved contracts and separate implementation.
