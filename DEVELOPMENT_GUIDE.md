# Working on HMTP

Use Node 22.12 or later with npm. The migration was checked locally with Node 24. Run commands at the repository root.

```bash
npm ci
npm run dev
```

Open the URL printed by Vite. Check /, /store/, /login/, /account/ and /erp/. See README.md for fictional sign-ins, roles, stock, transactions and test scenarios. Use a separate browser profile for destructive demo exercises. Preserve existing workspace data.

## Configuration

Copy .env.example to .env.local only when overriding defaults. Restart Vite after a change. All VITE_ variables are public build inputs.

| Variable | Usage |
| --- | --- |
| VITE_DATA_MODE | demo. Other values are rejected until a backend is approved. |
| VITE_API_BASE_URL | /api/ by default. Used by the typed workspace client. There are no live business calls. |
| VITE_GOOGLE_CLIENT_ID | Optional public Google client identifier. Configure the exact origin with the provider before testing it. |

Never put credentials, payroll files or private client secrets into the repository or browser build.

## Adding a capability

- Identify the owning feature. Keep its external API in index.ts or index.tsx. Add folders only when needed. Use existing UI controls and service boundaries.
- Add a failing regression test for the relevant role, invalid input and successful action. Preserve storage formats. Require an explicit migration test for any schema change.
- Write new application logic in strict TypeScript. Reuse pure validation for preview and commit. Keep form drafts local and cross-screen display preferences in their designated store.
- Wrap network operations in a typed service. Validate untrusted responses at runtime, forward cancellation, and test error handling using injected transport. Never use a local fallback after a live failure.
- Run npm run check and npm run test:browser as described in TESTING_STRATEGY.md. Inspect git diff --check, git status and the built output. Preview a successful build with npm run preview.

The existing PR workflow runs both checks for pull requests targeting main. Use a separate feature branch and preserve other changes. scripts/sync-local.sh supports a clean checkout of this branch. Its default operation fetches and fast-forwards. Publishing, merging and deployment require authorization for the target.

## Recovery

If stored data cannot be loaded, keep the raw recovery download private. Diagnose the failing key or migration using a copy. Restore the previous reviewed frontend revision when necessary. Never clear storage as an automatic repair. Keep the static catalogue, store and ERP from the same build together.
