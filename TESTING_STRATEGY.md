# HMTP regression strategy

Run from a clean checkout after npm ci. All fixtures must use synthetic information.

```bash
npm run check
python3 -m venv ../hmtp-venv
. ../hmtp-venv/bin/activate
python3 -m pip install playwright==1.66.1
python3 -m playwright install chromium
npm run test:browser
npm run test:performance
```

With a compatible managed Chromium binary, supply HMTP_CHROMIUM instead of installing a second copy. HMTP_TEST_PORT defaults to 4589. The browser command starts and stops a dedicated Vite server. Keep its source stable during the run.

## Checks and failure diagnosis

| Command | Evidence |
| --- | --- |
| npm run typecheck | Strict TS, unchecked index access, unused symbols and selected JSDoc |
| npm run lint | Imports, undefined JavaScript names, JSX issues, restricted view globals and typed source rules |
| npm run test:architecture | Source resolution, public feature imports, layer boundaries and cycles |
| npm run format:check | TypeScript, typed tests and architecture tooling |
| npm test | Node domain, workspace, access, calculation and guardrail regression cases |
| npm run test:ui | Vitest and Testing Library for forms, route decisions, recovery, tables, access draft, API schemas, errors and cancellation |
| node tests/all-routes.mjs | Render workspace combinations by role and locale |
| npm run build | Vite client and SSR, static generation, links, catalogue and search metadata |
| npm run analyze | Per-file and aggregate raw and gzip application JavaScript |
| npm run test:browser | Seven desktop/mobile journeys plus storage and accessibility regressions |

npm run check includes every command in the table through bundle analysis. Browser checks run separately in CI and locally. Use the failing command in isolation, then repeat the full suites. Never disable a guardrail to obtain a pass.

## Phase 5 recovery checks

In disposable profiles, interrupt the source cleanup after a successful merge or checkout. Reload, verify the original receipt and finish cleanup once. Check that a newer basket survives and an intentional later purchase works. Repeat with a margin approval and confirm one request and zero new invoices. Check missing branches before first use and while an edit is open. Validate invalid root and nested collections without writing. Test malformed delivery queues, wrong operator, unrelated export suppression, valid offline sync and already-synced receipts.

## Concurrent posting checks

Run `scripts/storage_journey.py` through `npm run test:browser`. Each paired scenario uses a fresh synthetic workspace shared by two tabs. Pause a real write while it holds the workspace lock and confirm that the second form cannot mutate storage. Delay the second POS submission until after the winning sale to exercise revision checks. Verify a single stock deduction, cash posting and invoice for the final unit, and a single order for a shared checkout. For partial goods receipts and supplier payments, check the stale dialog after the storage event and reopen the document to post the remaining half. These checks require Web Locks.

## Browser coverage

- The accessibility journey checks keyboard opening and dismissal of public navigation and storefront filters, localized cart names, 44px targets, drawer focus containment, resize recovery and the workspace skip link. It runs axe on the store and open ERP navigation at 320px. The login component tests use a simulated Google response timeout. No live identity is required.

- Storage recovery uses disposable same-origin tabs. Check empty workspace bytes, a malformed guest cart export, stale checkout and guest merge, an overlapping write under a held Web Lock and corruption while ERP is open. The data-safety component tests cover missing keys, quota denial, stale revisions without locks and dry-run backup scope.

- GenX Tread subscription deep link, invalid company code, manager and Accounts separation, live payer appointment, timeout recovery after refresh, partial and final payment, add-on acceptance, revocation and sales denial. The subscription journey includes an axe scan of the billing panel. Use [the reference check](SUBSCRIBER.md) to validate exported invoice JSON against the pinned Revision 9 schema.

- Direct ERP entry, sign-in by keyboard, Settings return, modal Escape and focus recovery. Check employee sorting, columns, selected-row download and mobile overflow.
- HR directory, eligibility, permissions preview, account changes, audit records and cross-tab revocation.
- Customer and ERP transactions across the existing workspace panels, catalogue and stock workflows, receipt, cart, hold and release.
- Tyre care, OCR, attachments, assisted buying, workshop and planning.
- Attendance, payroll, payslips, contributions and employee self-service.

The architecture journey runs axe-core against the login and staff access pages at 1280 and 390 px with reduced motion. It checks WCAG A and AA tags through 2.2 where supported. These scans cannot establish whole-site conformance. [UNCONFIRMED] Screen-reader use, keyboard traversal of every workflow, other browser engines, maximum zoom, live Google consent and real server behaviour require separate validation.

## Performance verification

- Run `npm run check` first to build the current source. `npm run test:performance` starts a local production preview on port 4590 (override with HMTP_TEST_PORT). Use the same Playwright installation as the browser suite.
- Check all five entry points at five widths, wheel requests before the guide, keyboard rotation, exploded view and small film selection on narrow screens and simulated desktop Save-Data.
- The test injects the pinned web-vitals library into isolated Chromium pages. Five fresh contexts per route and width measure the home film dialog and empty sign-in submission. Read LCP and INP in milliseconds and CLS as a unitless score. The fourth sorted sample is the nearest-rank lab p75. Compare runs on the same machine without competing workloads. These are diagnostic samples. Field p75 and real-device performance require separate evidence.
- `node tests/volume.test.js` reports inventory and ledger timings alongside correctness checks. Compare identical fixtures across revisions. The shared table test also checks sorting, pagination and reference search with 5,000 rows. Timings are informational to avoid hardware-dependent failures.

## Release candidate print checks

Build a clean copy with `npm ci` and `npm run check`. Include all intended frontend source and test files. Keep private environment overrides and existing user data outside that copy. Run `npm run test:browser` and `npm run test:performance` sequentially. Use a private `HMTP_SCREENSHOTS` folder for the two subscription JSON exports and validate both with the [invoice reference check](SUBSCRIBER.md).

For A4 checks use the browser suite's Playwright and Chromium plus Poppler's `pdftotext`. Start `npm run preview -- --host 127.0.0.1 --port 4590 --strictPort`. In a second terminal run `python3 scripts/print_journey.py` from the same checkout. It prints the output folder. Set `HMTP_PRINT_DIR` to a fresh private folder to choose a destination. The script uses disposable demo data and checks print actions, line order, document totals, balances, footer pagination and hidden controls. Inspect all PDF pages for clipping, type and layout. These are separate local checks from CI.

Record the source and artifact identities, tool versions, `npm ls --all`, `npm audit` and `npm audit --omit=dev` results with the candidate. Review dependency changes separately and repeat verification on the approved commit.

## Comparing builds

Build each commit with the same runtime and installed lockfile. Run node scripts/bundle.mjs with the path of each dist directory. Aggregate JS includes optional chunks. For entry references, sum distinct JavaScript src and modulepreload URLs in each HTML file with the same compression settings. Neither metric includes media, fonts or OCR data. Confirm actual network and interaction timing separately on real hardware.

TASKS.md records the measured baseline, current result and follow-up work. Recheck failure and recovery with a copy of a prior workspace before changing a schema.
