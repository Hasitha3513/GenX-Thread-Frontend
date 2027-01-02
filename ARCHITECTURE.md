# HMTP frontend architecture

## Decisions

HMTP is one deployable frontend. Keep static catalogue pages and React hydration for search visibility. React Router owns the commerce entry points. Customer and staff screens remain lazy modules, and each workspace retains its hash links. Serving the five directory indexes from the domain root preserves bookmarks, refresh, login returns, and the existing tyre finder. The public site keeps its approved media and motion.

| Source | Responsibility | Boundary |
| --- | --- | --- |
| src/app.jsx | Public renderer and hydration | Product URLs and static build |
| src/app/ | Composition, route policy, configuration, providers | Resolves allowed entry, redirect or refusal |
| src/layouts/AdminLayout/ | ERP navigation context | Receives permitted links and labels |
| src/features/auth/ | Login, credentials schema and optional Google identity | Public entry via index.tsx |
| src/features/subscription/ | Tenant-scoped billing, alerts, plan review and invoices | Public entry via index.tsx, independent storage and domain rules |
| src/features/staff-access/ | Typed account form draft and operation builder | Public entry via index.ts |
| src/domain/ | Shared types, totals and access window rules | Pure logic, no UI or persistence |
| src/components/ and src/styles/ | Reusable controls and semantic tokens | Data and actions passed by callers |
| src/stores/ | Shared table display preferences | In-memory per table schema |
| src/services/ | Browser storage, recovery download, session and HTTP adapters | No component dependencies |
| src/commerce/ | Existing ERP, HR, finance, tyre, customer and branch logic | workspace.js exposes domain operations, context.jsx composes the workspace |
| scripts/ and tests/ | Static generation, architecture gates and regression tests | Executed in development and CI |

## Ownership and flows

1. Route policy reads the current session. ERP navigation also checks module access. HR scope, date, shift, branch, employment and command checks remain in the existing action path. A customer cannot select an ERP role by URL.
2. The browser repository loads and upgrades the saved workspace or creates the existing demo seed on first use. Branch selection scopes reads and writes. The provider checks session, branch and revision inside a Web Lock where available. A busy workspace rejects the second transaction for review. Browsers without Web Locks use revision checks alone, which cannot guarantee atomic writes across tabs. Storage events and commits read existing records without seeding. Removing or corrupting the active workspace stops the view. Basket and preference failures have their own record-specific downloads.
3. Staff provisioning uses an eligible HR identity, the current assignment and an access draft. Switching roles clears prior action exclusions and returns to view-only mode. A changed employee resets assignment locks. The draft and transaction share a time-window rule. Submission rechecks HR, permissions and version. Saved access changes invalidate stale staff sessions.
4. Keep temporary controls in React, login inputs in React Hook Form, and shared column visibility in Zustand. The existing workspace owns demo records. Never mirror these records into Zustand or the query cache.
5. The optional Google flow lazy-loads its provider. A non-retried mutation uses a dedicated identity endpoint, cancellation and a Zod response contract. A Google customer remains a customer. The OAuth token is transient. The existing demo login remains available.

## HTTP boundary

The application constructs workspaceClient from the configured base. A request supplies a scoped path, signal, response schema and optional JSON body. A caller can inject a token source, unauthorized handler and transport. Requests refuse cross-origin or path escapes, omit cookies and reject redirects. Errors distinguish cancellation, network, HTTP, configuration and invalid payloads. An already cancelled request skips credential lookup. A cancelled response cannot trigger the unauthorized handler. Empty 204 responses require a schema accepting undefined. Only transient reads can retry once. Mutation retries are off.

The workspace remains in demo mode. Unsupported live configuration stops startup. No workspace endpoints or simulated production contracts were invented. [UNCONFIRMED] Server authentication, expiry, tenant keys, paging, validation errors, idempotency and cache invalidation require an approved backend contract. When available, scope query keys to identity and branch, invalidate only affected keys on successful mutation and clear private cache on session change. Exercise those contracts with fixtures before enabling a live provider.

## Dependency rules

Use @/ for source-root paths or relative paths within nearby modules. Import other features through their index. The domain may use types and utilities. Shared components may use other shared modules and UI stores. Features may consume the commerce facade and context. Services may depend on business logic but cannot import screens. The graph scan follows static imports, re-exports and literal dynamic imports. Computed imports, hidden global access and semantic duplication still need review.

## Migration boundaries

Strict mode covers TypeScript and opted-in JavaScript. Legacy JS and JSX stay executable for the Node tests and existing renderer. Migrate the transaction engine by extracting one tested rule family at a time. Maintain one implementation for preview and save. Keep UI redesigns and data migrations separate from extraction. Public demo identities and mutable browser records provide no production security boundary. Only fictional data is appropriate.

## Subscriber boundary

The staff form resolves `Username.HMTP` before local credential matching. Other company codes have no matching tenant in this public preview. A successful company lookup grants no module permissions. The role shortcuts are still available for demonstrations.

The subscription panel derives eligibility from the head office branch, principal and payer grant on navigation, search, rendering and write. A separate browser adapter checks the current session and revision before saving. The billing domain calculates from dated quantities and payment evidence. The operator service is external to the frontend. See [SUBSCRIBER.md](SUBSCRIBER.md) for the supported part of the Revision 9 contract and remaining server work.

## Basket and delivery recovery

The browser keeps the existing basket arrays. For regular checkout and guest merge only, a temporary `hmtp:cleanup:` key followed by the source basket key records the exact source and either the order/approval reference or the destination basket key and proposed contents. It contains no payment or address form fields. The receipt is saved before committing. A failed destination write cancels the receipt. Successful cleanup removes it. A matching receipt blocks another submission and allows cleanup of the same snapshot. Treat a missing or changed destination as unresolved. No client-side mechanism guarantees a transaction across devices or independent storage keys.

An agent outbox is separate from workspace backup. An unreadable queue stays in place and cannot sync. Only a workspace decode failure offers the raw workspace export. Keep all exported demo files private.
