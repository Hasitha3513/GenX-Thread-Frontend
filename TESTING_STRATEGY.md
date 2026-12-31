# HMTP regression strategy

Run from a clean checkout after npm ci. All fixtures must use synthetic information.

```bash
npm run check
python3 -m venv ../hmtp-venv
. ../hmtp-venv/bin/activate
python3 -m pip install playwright
python3 -m playwright install chromium
npm run test:browser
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
| npm run test:browser | Fourteen Playwright scripts at desktop and mobile widths |

npm run check includes every command in the table through bundle analysis. Browser checks run separately in CI and locally. Use the failing command in isolation, then repeat the full suites. Never disable a guardrail to obtain a pass.

## Verifying the production build

After `npm run check`, start `npm run preview -- --host 127.0.0.1 --port 4173 --strictPort`. In another terminal run `HMTP_TEST_PORT=4173 python3 scripts/operations_preview.py`. This additional check logs in with the two fictional company profiles. It checks that the subscriber controls follow the appointed payer across tabs and that approved pay items are visible in Payroll. Stop the preview after the check.

## Browser coverage

- Operations controls, price CSV import and historical pricing, independent review, pending reorder proposal, workpaper follow-up, role filters, HR case visibility and layout.
- ERP Standard regression paths for entitlements, procurement, privacy, warehouses, workpapers, inventory quality holds, fixed assets, recruiting, messaging and trade discrepancies.

- GenX Tread subscription deep link, invalid company code, manager and Accounts separation, live payer appointment, timeout recovery after refresh, partial and final payment, add-on acceptance, revocation and sales denial. The subscription journey includes an axe scan of the billing panel. Use [the reference check](SUBSCRIBER.md) to validate exported invoice JSON against the pinned Revision 9 schema.

- Direct ERP entry, sign-in by keyboard, Settings return, modal Escape and focus recovery. Check employee sorting, columns, selected-row download and mobile overflow.
- HR directory, eligibility, permissions preview, account changes, audit records and cross-tab revocation.
- Customer and ERP transactions across the existing workspace panels, catalogue and stock workflows, receipt, cart, hold and release.
- Tyre care, OCR, attachments, assisted buying, workshop and planning.
- Attendance, payroll, payslips, contributions and employee self-service.

The architecture journey runs axe-core against the login and staff access pages at 1280 and 390 px with reduced motion. It checks WCAG A and AA tags through 2.2 where supported. These scans cannot establish whole-site conformance. [UNCONFIRMED] Screen-reader use, keyboard traversal of every workflow, other browser engines, maximum zoom, live Google consent and real server behaviour require separate validation.

## Comparing builds

Build each commit with the same runtime and installed lockfile. Run node scripts/bundle.mjs with the path of each dist directory. Aggregate JS includes optional chunks. For entry references, sum distinct JavaScript src and modulepreload URLs in each HTML file with the same compression settings. Neither metric includes media, fonts or OCR data. Confirm actual network and interaction timing separately on real hardware.

TASKS.md records the measured baseline, current result and follow-up work. Recheck failure and recovery with a copy of a prior workspace before changing a schema.
