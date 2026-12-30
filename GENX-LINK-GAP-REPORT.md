# GenX Tread and GenX Link · frontend gap report

31 December 2026 · implementation target [TyreShop](https://github.com/Hasitha3513/TyreShop/tree/92e2f70ba8a049ba6840109aa9f8ba61de03792b) · branch `feature/genx-tread-link-alignment`

**නිගමනය** — TyreShop එකේ දැනටමත් මාසික බිල්, අර්ධ ගෙවීම්, HR අනුව ගිණුම් පාලනය සහ ටයර් වෙළඳාම සඳහා විශේෂ පහසුකම් තිබේ. ගෙවීම්වල හිස් මාස හඳුනාගැනීම, ඉදිරි මාසයේ වියදම තක්සේරු කිරීම, එකම ගෙවීම දෙවරක් ඇතුළත් වීම වැළැක්වීම සහ තමන්ගේ කාර්යයට dashboard එක සකසා ගැනීම කෙරෙහි මෙම වැඩ කොටස අවධානය යොමු කරයි. මෙහි බිල HMTP සමාගම GenX වෙත ගෙවන ගාස්තුවයි.

## Evidence and scope

This records the starting state before code changes. TyreShop `92e2f70` includes the earlier SaaS standards work. The reference is [GenX Link `6702103`](https://github.com/Hasitha3513/Genx-Link-Frontend/tree/6702103c4d34dc7c4eb140c1ab6a6f49bb14c32e), one commit beyond [its main branch](https://github.com/Hasitha3513/Genx-Link-Frontend/compare/8b018c953b76b97462e2a63887b2183e5005d65e...6702103c4d34dc7c4eb140c1ab6a6f49bb14c32e). That commit adds billing and renewal logic, login changes and regression tests. Both frontends refer to SAAS-Standards Revision 9.

I inventoried 55 reference files, retrieved 43 source, test, documentation and configuration files and matched their Git blob IDs. Generated distribution assets, hosting metadata, ignore rules and the dependency lock were excluded from the code comparison. I compared the [30-area catalogue](https://github.com/Hasitha3513/Genx-Link-Frontend/blob/6702103c4d34dc7c4eb140c1ab6a6f49bb14c32e/modules.txt) with routes and business code. Catalogue entries describe intent. The specific findings below come from source and test inspection. No GenX Link deployment, private portal or live tenant was tested.

## Implementation decisions

| ID | Evidence in Link | TyreShop baseline and business impact | Acceptance on this branch |
| --- | --- | --- | --- |
| A1 | `billing.js` payment and `tests/subscription.test.ts` | `src/domain/rules/subscription.ts` compares reference strings literally before schema trimming. `src/features/subscription/index.tsx` always generates one. An operator cannot match an external demo reference. | Accept optional normalized references, reserve failed and pending attempts across all periods, reject collisions before mutation and retain generated references. Keep valid previous books readable. |
| A2 | `billing.js` applyCoverage and renew | History is newest first. A paid newer invoice can conceal a missed older month. Tread bills completed service months in arrears. | Show the last contiguous settled month, earliest gap and later paid periods separately. Surface the next closing date, due date and expiring payer authority. Never alter employment expiry or claim to extend a live subscription. |
| A3 | `billing.jsx` balance KPIs and `reports.js` filtering | Only the portfolio total is obvious. An uncertain payment blocks one invoice, even when others are payable. Long histories are hard to reconcile. | Show overdue, applied, unconfirmed and available balances. Search and filter invoices, select a matching document, export the filtered reconciliation and keep the v3 JSON free of references. Pending attempts must survive reload. |
| A4 | `billing.js` monthly quote and `src/ecosystem/model.ts` plan limits | The existing daily seat and Reports logic is useful, but the user cannot model an extra cohort or see the exact following month ahead of acceptance. | Run a read-only date, seat and add-on scenario with actual Tread rates and limits. Compare the current month and the next full month, handle a leap day, and show the difference before accepting the actual HR count. |
| B1 | `src/experience/Controls.tsx` widgets and `preferences.ts` | `src/commerce/erp/ERP.jsx` fixes the dashboard layout. A shared computer serves several desks and branches. | Let each desk hide and restore permitted panels, persist by company, branch and user, handle corrupt preferences safely and keep mandatory alerts visible. |
| B2 | `Controls.tsx` shortcuts and `src/identity/login.ts` permits | Search already handles Ctrl/Cmd K. POS and notifications lack equivalent keyboard paths. Billing alerts are separate from the notification list. | Add permitted keyboard navigation and scoped subscription notices. Avoid hijacking typing or dialogs. Revoke access in another tab and check notifications, workspace search and direct entry. |

## Coverage of the 30 Link areas

| Link modules | TyreShop evidence and fit | Decision |
| --- | --- | --- |
| 01 Company, 02 Branch | `companyLogin.ts`, `services/auth/session.js`, `commerce/context.jsx` route one published company, with browser branch selection. Link has registration templates and a provider directory. | A2, B1. Keep operator provisioning, suspension and company approval private. |
| 03 Identity, 04 RBAC and ABAC | `erp/UserAccess.jsx`, `commerce/access.js` and HR assignment checks cover roles, shifts, expiry and action denials. Link also models temporary password rotation and channel permissions. | Keep HR restrictions. B2 derives actions from visible routes. Trusted identity, first-login reset and recovery belong with the identity service. |
| 05 Ecosystem, 11 Wholesale, 15 Private B2B, 24 Franchise | `advanced/trade.js` and `suite/crm.js` cover local sales, reservations and tyre matching. Link's `trade.js` and `src/platform/Portals.tsx` model partner exchange across businesses. | Defer cross-company discovery and shared orders until both parties, data ownership and approval rules are defined. |
| 06 Product, 07 Inventory, 08 Warehouse, 09 Procurement, 10 Supplier | `commerce/tyres`, `batches.js`, `suite/stock.js` and `advanced/sourcing.js` support tyre specifications, batches and purchasing. | Retain tyre-specific records and controls. Verify inventory dashboards independently. |
| 12 Retail, 13 POS, 14 E-commerce | `suite/Counter.jsx`, `Store.jsx` and `advanced/trade.js` link the counter, orders and catalogue. | B2. Keep the public web experience and sale ledgers intact. |
| 16 CRM, 17 Loyalty, 25 Marketing, 26 Returns | `suite/CRM.jsx`, `rewards.js`, `erp/SeasonalSettings.jsx` and `suite/returnUnits.js` have local workflows. | Preserve them. Link's broader campaign automation needs a separate consent and channel model. |
| 18 Manufacturing, 28 AI assistant | Workshop work orders and existing analytics cover different needs from production runs and AI advice. | No manufacturing or external AI processing in this tyre retail change. |
| 19 Finance, 20 Banking | `books.js`, `erp/Cheques.jsx` and `advanced/treasury.js` handle trading accounts. GenX invoices have an independent book. | A1–A4. Keep the ledgers separate. No provider-issued voids, tax decisions or real bank verification. |
| 21 HR, 22 Logistics, 23 Vehicles | `commerce/hr`, `erp/Dispatch.jsx` and `review/Fleet.jsx` cover staff, deliveries and fleet. | Use the aggregate HR quote only. Do not export names or change expiry dates on payment. |
| 27 Reports, 29 Security and audit, 30 Settings | `erp/reports.js`, `erp/Insights.jsx` and subscription events cover reporting and local history. | A3, B1, B2. Preserve CSV protection, permissions and mandatory notices. Audit evidence is browser-local. |

## Verification plan and boundaries

Run the complete TyreShop check and Chromium journeys at 1280 and 390 pixels, including keyboard and negative role checks. Validate exported invoices against the pinned schema. Verify a clean branch diff and the remote commit SHA. See [TASKS.md](TASKS.md) for delivery evidence and [SUBSCRIBER.md](SUBSCRIBER.md) for the demo workflow.

No live payment, GenX provider tools, server authorization, cross-company data transfer or production rollout is included. One-time fees, five minimum desk seats, zero tax and monthly arrears are the existing synthetic agreement. Link's generic fixed-price, zero-seat and prepaid documents would change that agreement.
