# Working on HMTP

Use Node 22.13+ on the 22.x line or Node 24 LTS with npm. The migration was checked locally with Node 24. Run commands at the repository root.

```bash
npm ci
npm run dev
```

Open the URL printed by Vite. Check /, /store/, /login/, /account/ and /erp/. See README.md for fictional sign-ins, roles, stock, transactions and test scenarios. Use a separate browser profile for destructive demo exercises. Preserve existing workspace data.

## Configuration

Copy .env.example to .env.local only when overriding defaults. Restart Vite after a change. All VITE_ variables are public build inputs.

| Variable | Usage |
| --- | --- |
| VITE_DATA_MODE | demo uses browser fixtures by default. api uses authenticated HTTP data for workspace routes. |
| VITE_API_BASE_URL | Defaults to /api/. Use a single leading slash or an absolute HTTPS URL. Same-origin HTTP is accepted for local use. Omit credentials, whitespace, query and fragment. A trailing slash is added automatically. |
| VITE_GOOGLE_CLIENT_ID | Optional public Google client identifier. Configure the exact origin with the provider before testing it. |

Never put credentials, payroll files or private client secrets into the repository or browser build.

## Frontend handoff

Leave the API base blank for a local demo. Invalid configuration can stop the workspace before sign-in. Correct the public settings and restart Vite or rebuild the static files. Keep the browser records intact. Changing the URL alone never enables server data.

For an isolated rehearsal, start the API on loopback port 4177 with a disposable database, then run `VITE_DATA_MODE=api WORKSPACE_DEV_PROXY=1 npm run dev`. The local proxy sends /api/ to that service. Serve deployed builds behind a same-origin reverse proxy forwarding /api/v1/ and the Authorization, X-Expected-Branch and Idempotency-Key headers. Keep demo builds away from operational users. Use HTTPS and verify the target before signing in.

API mode bypasses the browser workspace on /login/, /erp/, /account/ and /store/. Sessions stay in memory and refresh requires sign-in. A 401 clears the session. Test login, branch switching, customer checkout, staff order readiness, invoicing and collection with synthetic accounts. Confirm that the same order appears across devices and stock is reserved once. If a command result is uncertain, retry from the open form with unchanged details and the same key. After leaving the form, verify the server record before submitting again. The separate public marketing pages and demo-only workflows still require their own release validation.

For a local release rehearsal, run the checks in [TESTING_STRATEGY.md](TESTING_STRATEGY.md) from a clean install. Serve the complete dist directory at the site root with directory index support. Open each entry URL above directly and after refresh. Keep the previous complete build for rollback. Require independent review and a passing hosted workflow on the same revision before promotion.

## Branch workflows in API mode

Use a backend that serves the day, active delivery agents and authorized report catalogue in the workflows field of /api/v1/me/access. Deploy the matching backend first. Sign in again after permissions, billing entitlements or the business day change. The server validates all actions even when a tab is already open. Never use production accounts for a rehearsal.

| Area | Check with separate synthetic accounts |
| --- | --- |
| Payroll | Choose an employee in Inputs, review adjustments and exclusions, then prepare an eligible run. Have an independent reviewer approve or reject it. A separate payer must verify the reviewed net and use a unique payment reference. Compare the employee’s own payslip, salary payments and liability batches before remitting. |
| Delivery | Assign a queued order to an active branch agent. Use the agent account to accept, prepare and dispatch. Test failure and partial deliveries as well as final handoff. Count and remit cash with the settlement account. Check plan versions, monthly earnings and duplicate payout rejection. |
| Reports | Verify entitlements and column permissions. Compare the filtered preview, totals, next page and selected-row preview. CSV comes from the same audited server snapshot. If the source changes, refresh and review again. |
| Subscription | The contracted head-office owner appoints or revokes the payer. The appointed payer accepts the checked seat count, updates the reports add-on and records references. Subscription amounts travel in LKR minor units. Confirmation simulation belongs to sandbox contracts only. Manual payments remain unresolved until independently verified through the backend operator process. |

Retry a write with an uncertain outcome from the same form. If you leave that form, verify the server record before posting again. A frozen cutover allows inspection and disables posting. Payroll data, invoice books and recipient signatures remain in memory. Handle printed and downloaded records according to your access policy.

## Adding a capability

- Identify the owning feature. Keep its external API in index.ts or index.tsx. Add folders only when needed. Use existing UI controls and service boundaries.
- Add a failing regression test for the relevant role, invalid input and successful action. Preserve storage formats. Require an explicit migration test for any schema change.
- Write new application logic in strict TypeScript. Reuse pure validation for preview and commit. Keep form drafts local and cross-screen display preferences in their designated store.
- Wrap network operations in a typed service. Validate untrusted responses at runtime, forward cancellation, and test error handling using injected transport. Never use a local fallback after a live failure.
- Run npm run check and npm run test:browser as described in TESTING_STRATEGY.md. Inspect git diff --check, git status and the built output. Preview a successful build with npm run preview.

The existing PR workflow runs both checks for pull requests targeting main. Use a separate feature branch and preserve other changes. scripts/sync-local.sh supports a clean checkout of this branch. Its default operation fetches and fast-forwards. Publishing, merging and deployment require authorization for the target.

## Recovery

If stored data cannot be loaded, keep the raw recovery download private. Diagnose the failing key or migration using a copy. Restore the previous reviewed frontend revision when necessary. Never clear storage as an automatic repair. Keep the static catalogue, store and ERP from the same build together.
