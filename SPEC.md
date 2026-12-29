# HMTP frontend contract

## Baseline

The approved reference is commit `786d4b4` on `feature/hmtp-frontend-review`. Preserve the public tyre experience, product URLs, seasonal effects, offline OCR, multilingual store, checkout, customer and agent journeys, HR, payroll, finance, inventory, reporting and manager-controlled access rules. README.md is the existing business workflow guide.

## Invariants

- Keep the static HTML catalogue with React hydration. Keep direct entry to login, store, account and ERP, all existing hash links, checkout and Settings redirects, and browser history.
- Preserve browser keys, formats, branch isolation, version checks, backups and cross-tab access revocation. Never reset user data to resolve parsing or quota errors.
- Keep the demo identities and optional Google customer sign-in. Staff privileges still require the existing local role, attribute and transaction checks. The whole workspace is a frontend demonstration with public credentials and editable local records.
- Keep table search, record actions, CSV safeguards, compact tables, responsive labels and existing print flows. Preserve the gold and dark navy brand, typefaces and reduced motion preferences.
- Backend services, real identity verification, secure server authorization, payroll filing and payment processing remain outside this migration. Their contracts are [UNCONFIRMED].

## Acceptance

Run the baseline business suites plus strict type, import graph, lint, component, API and browser tests. Document exceptions, measured performance and incomplete migration work. Publication requires separate authorization for the specific target.
