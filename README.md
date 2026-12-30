# Heavy Machinery Tyre Point

[Migration results](TASKS.md) · [Architecture](ARCHITECTURE.md) · [Development](DEVELOPMENT_GUIDE.md) · [Design](DESIGN_SYSTEM.md) · [Tests](TESTING_STRATEGY.md) · [Business contract](SPEC.md) · [Contributor instructions](AGENTS.md)

This React and Vite site presents the Colombo shop's catalogue with a guided finder, product links, size comparisons and a local quote draft. Use Node.js 22.12 or later. Run `npm ci`, `npm run dev`, `npm test`, `npm run build` and `npm run preview` for setup, development, tests, static output and preview respectively.

## GenX Tread · HMTP subscription

See [the subscription walkthrough](SUBSCRIBER.md) for the two-tab manager and payer demo, the Revision 9 mapping, monthly charges and invoice checks. Use the head office branch. Open `/erp/#subscription` as `admin.HMTP`, then appoint `accounts.HMTP` to simulate payments. Only HMTP is configured. Type the company suffix for all staff, employee and agent sign-ins. The customer login stays separate.

### Dashboard and billing improvements

On `feature/genx-tread-link-alignment` see the [GenX Link gap report](GENX-LINK-GAP-REPORT.md). Use **Customize dashboard** on the ERP home screen. Panel choices belong to the current branch and user on this device. **Reset layout** restores the permitted panels. **Ctrl / Cmd K** opens search, **Alt N** opens notifications and **Alt P** opens point of sale where available. Leave text fields and dialogs before using these shortcuts.

Open **Subscription** for the oldest unpaid month, statement CSV, settlement summary and the read-only plan calculator. Use the [two-tab walkthrough](SUBSCRIBER.md) with synthetic references only.

## React store and ERP preview

Open `/` for the original film sequence and tyre guide, `/store/` for the shop and `/login/` for the shared login. Customers return to `/store/#checkout` when they sign in from their basket. Otherwise they open `/account/`. Staff open `/erp/`. The four new routes are client-rendered and excluded from the search sitemap. Deploy the entire built `dist/` folder on a host that serves directory indexes at the domain root.

This is a frontend demonstration. Sample stock, people, LKR prices, order history and payments are fictional. No card numbers are collected and no order, payment, refund, notification or purchase order is sent to an external party. Use sample details only. Role checks exist to demonstrate navigation and workflows. All user-facing code and demo data are accessible to the browser. Do not rely on these checks for authentication or authorisation.

| Demo username | Password | Workspace |
| --- | --- | --- |
| `admin.HMTP` | `Demo123` | Manager, all modules |
| `hr.HMTP` | `Demo123` | HR, attendance, recruitment, leave requests and compensation review |
| `accounts.HMTP` | `Demo123` | Payroll preparation, accounts, journals, collections, credit terms, supplier payments and reports |
| `sales.HMTP` | `Demo123` | Sales, customers, returns, stock lookup |
| `stock.HMTP` | `Demo123` | Inventory, suppliers, transfers and procurement |
| `customer` | `Demo123` | Store, price requests, order history, profile and returns |
| `agent.HMTP`, `agent2.HMTP`, `agent3.HMTP` | `Demo123` | Assigned deliveries and monthly performance |

The role shortcuts open the same demo workspaces. A browser tab remembers its selected role in session storage. The browser keeps its sample business records locally under `hmtp:commerce:1` and refreshes them on storage changes. Each branch has its own cart in the current browser profile. A private browser window starts a fresh demonstration. There is no cross-device synchronisation, secure database, or concurrent transaction guarantee.

### HR & payroll demo

Use fictitious staff data only. Payroll, HR files, exported tables and browser backups may include compensation and contact details. Demo roles operate within one browser profile. Anyone with access to the browser data or manager demo can read it. No server enforces these roles, transfers money, files returns or synchronises separate devices.

1. Sign in as `admin.HMTP` and open HR & payroll at `/erp/#payroll`. An empty head office demo opens with eight fictional staff plus shifts, attendance, example earnings and training tasks. An existing team keeps its records and has an optional Add sample staff action. Branches with no staff can use Create sample team. Demo setup never issues payments or grants access. Use Employees to enter profiles and effective terms. Bank details accept only a label and the last four digits.
2. As `hr.HMTP`, plan a roster, mark attendance once per person per day and check Roster exceptions. A shift ending earlier on the clock rolls into the next day. Approved leave posts to attendance. Only a different manager can approve a request. Initiate staff leave as HR or the employee. Leave limits count calendar days, including the first and last date.
3. Check Pay items for bonuses, arrears and deductions. Check whether each additional earning belongs in each contribution base. The sample bases include basic earnings, fixed allowance and commission. Overtime is separate. APIT requires a reviewed manual amount. Check the current Department of Labour, ETF Board and IRD guidance linked in Settings before assessing any sample figures.
4. Review partial months in Settings. Manual mode assumes full monthly pay and allowance before adjustments. Calendar days mode prorates monthly basic and fixed allowance by employment days in the month. Unpaid time uses the configured divisor. Missing shifts generate review flags and do not directly reduce pay.
5. In `accounts.HMTP` select Payroll and prepare an unpaid run. Use `admin.HMTP` to review it, then record either individual payments or the approved batch. Reprepare after editing inputs. Paid periods lock payroll inputs. A payment records a local sample cash or bank movement, staff advance recovery and liabilities. In Contributions record simulated settlement separately. Use Reports to reconcile payroll and the payment register.
6. In HR files, the manager can enable self service. Sign in with the assigned `staff-` username with the `.HMTP` suffix and `Demo123` in another tab of the same browser profile. Verify the employee's own paid slips, shifts, attendance and leave. Close assigned asset and offboarding tasks, settle advances and resolve outstanding leave before recording an exit. Exit deactivates the linked portal.

Run `npm run check` and `npm run test:browser` for calculation, permission, integration and desktop/mobile journeys. Production use requires authenticated backend access, validated labour and tax policies, secure personal data handling, reconciled payments and audit controls.

### HR-linked staff accounts

Open Settings → Users & access at `/erp/#settings/access` as the manager. Demo shortcuts remain available. Only fictional data belongs in this browser simulation.

1. In HR directory, select Grant access on an eligible employee. Use a unique short username. For example, entering `maya` creates `staff-maya.HMTP` with the shared demo password `Demo123`. Existing accounts created with a free-text name need Link HR record before they can sign in. Confirm the identity yourself. No name matching or automatic reassignment occurs.
2. Choose Sales, Inventory, Accounts or HR. Each employee can have one named ERP account and a separate employee portal login. Use HR files for the portal. Role determines screen access. Changing roles starts in view-only mode. Select Read and write to adjust individual allowed actions. Linked actions can depend on other permitted operations.
3. Set optional department and site locks, validity dates, weekdays and Colombo shift hours. Both dates are inclusive. End times are exclusive. Overnight hours follow the starting weekday. Preview access at a chosen date and time before saving. Changes require a reason and appear under History.
4. Sign in using another tab in the same browser profile and branch. The application rechecks active employment, current terms, the account rules and the selected branch. Updating access ends the previous session. Employee exit disables both linked logins. Use Edit ABAC to adjust the policy or disable a named account.

All access checks and the clock run in the browser. Demo credentials are public. Real deployments need server-side identity, authorisation, trusted time and independent audit records.

### Local sync

Use `main` for the reviewed release, `feature/genx-tread-link-alignment` for the billing and dashboard changes or `feature/hmtp-operations-suite` for the six-phase operations preview. Run `bash scripts/sync-local.sh` for a single fast-forward or add `--watch` in a second terminal to check every minute while running. On the feature branch, add `--push` only to publish **all** locally committed work when ahead. On `main`, sync is pull-only. The watcher pauses on local edits, exits on divergent histories or switching branches, and never stages files, auto-commits, force-pushes or deploys. Site publication is separate. Install dependencies again if the lockfile changes.

### Operations preview guide

Open `/login/` and choose **Manager** to explore all six phases. Use **Customer** in a separate tab of the same browser and branch to see the customer side. Sign out before switching roles in a single tab. The following menu names match the ERP sidebar. The numbers refer to the 50 requested features.

| Phase | Features | Menu or page | What to try |
| --- | --- | --- | --- |
| 1 | 3 | Point of sale | Scan or enter a SKU or serial. Hold a bill, resume it, split the tender and print the invoice. |
| 1 | 4, 10 | Cash control | Count a shift, review differences and settle agent COD collections in parts. |
| 1 | 5 | Bank matching | Paste a statement with date, reference and signed amount. Match, review or reverse a match. |
| 1 | 6 | Supplier ledger | Trace received orders, payments, returns and the running balance. |
| 2 | 1, 2 | Tyre passports and Warranty claims | Link a serial and DOT week to a batch or delivered invoice. Print a QR, open a claim, inspect the tyre and handle replacement and recovery. |
| 2 | 8, 9, 30 | Stock control | Count by serial, review a variance, receive a prepaid import at landed cost and check stock ageing. |
| 3 | 7 | Returns & exchanges and Supplier ledger | Review customer credits and supplier debits under Financial planning. A credit return offsets outstanding debt before a cash refund. |
| 3 | 11–17, 19 | Financial planning | Review the balance sheet, payable ageing, fixed assets and depreciation, department budgets, cash forecasts, margin breakdowns and year-end balances. |
| 3 | 18, 20 | Spending limits | Set expense and purchase thresholds and minimum margin. Try an above-limit request from another staff role. |
| 4 | 21–29 | Fleet & workshop and `/account/#garage` | Register vehicles, choose axle positions, fit serials, log readings and inspections, review cost per km or operating hour, record retreads, book workshop or mobile jobs and issue a buyback credit for the POS. |
| 5 | 31–39 | Sales & CRM and `/account/#services` | Track leads and follow-ups, manage company buyers, dealer and contract prices, reminders, backorders, quotation reservations, support tickets and referral points. |
| 5 | 40 | Homepage, store and customer account | Choose English, Sinhala or Tamil for the main shopping journey. Product specifications, some detailed forms, messages and staff screens remain in English. |
| 6 | 41, 48 | Owner dashboard | Add a branch from Colombo, switch to it and compare results across branches. New branches copy the catalogue, contacts and initial settings with zero stock and no transactions. |
| 6 | 42–45 | Business insights | Review demand estimates, slow stock, supplier performance and sales by territory. |
| 6 | 46 | HR & payroll | Check terms, attendance and earnings. Prepare, approve and record monthly payments. |
| 6 | 47 | Route planning | Select an agent, suggest a stop order, reorder it and save the run for that agent. |
| 6 | 49 | Report builder | Save a selection of columns, filters and grouping, inspect the chart and download a CSV. |
| 6 | 50 | Approval centre | Review pending spending, purchases, discounts, returns, stock counts, shifts, journals and petty cash requests. |

For a quick workshop demo, open **Fleet & workshop → Vehicles** on the original branch. Pick a sample customer with a completed tyre sale and no vehicle, then use **Try sample fitment**. This adds a vehicle and links a tyre from the demo invoice. Select its wheel to inspect the history. This changes local demo records.

#### Demo assumptions

- QR codes carry a serial. A keyboard-style scanner or manual input works in the search field. Card, bank and payroll actions record sample entries locally. Bank import expects plain three-column rows without embedded commas.
- Reminders are shown in the app. Route suggestions use approximate area locations and a simple nearest-stop calculation. No road network, traffic, live GPS or external messaging service is connected.
- Review opening balances and policy settings before assessing the sample accounts. Year end records a snapshot and carries cumulative balances. HR & payroll includes illustrative contribution calculations. Legacy employee records retain the original calculation until upgraded. Use fictional data throughout.
- Run `npm test` for business rules and route rendering. Run `npm run build` to build the application, generate the catalogue and validate the static HTML.

### Working across roles

Open two separate tabs at `/login/` on the same origin and browser profile. Choose Customer in one and Manager in the other. Demo data persists in that browser only. Older databases retain their order history and start batch tracking at existing showroom and warehouse balances.

- **Inventory → Stock batches.** Product availability, confirmed sizes, selling prices and quantities feed the store directly. Two initially unverified products need confirmed specifications and a price. The static marketing catalogue is separate. Use a new batch code per receipt and SKU. The showroom sells first, then the warehouse. Each location uses FIFO. A transfer retains the lot and unit cost. A resaleable return goes to its original batch in the showroom.
- **Store → Ask for a better price.** Use the direct phone link to call the business, or choose a contact preference and enter a demo request. The sales desk opens Price requests, replies and offers a unit price with an expiry. In My account, accept to check out the fixed quantity on its own. The lower of the approved and current price applies. Offers do not reserve stock. Chat and call requests stay local.
- **Cash and cheques.** A cash sale posts immediately. A pending or deposited cheque reserves its amount against the invoice. Deposit on or after its date, then clear it to record the receipt. A withdrawal or bounce requires a reason and allows collection again. The register supports partial invoice payments and CSV export.
- **Area deliveries.** The first active agent covering the chosen area receives the order. Other areas remain unassigned for the sales desk. Use the Agent shortcut to accept, prepare and dispatch. Record delivery proof and collect any outstanding balance, or log a failed attempt and retry. Managers can add agents and edit coverage. New agents use their displayed login ID with the same demo password.
- **Agent incentives.** Eligible sales are completed and fully collected. The later of completion and settlement sets the month. Delivery fees are excluded. Approved returns adjust that earning month. The editable example plan uses an LKR 1,000,000 target, 2% commission and LKR 10,000 fuel allowance at target. Cash payouts post an expense and lock the plan. A later overpayment is flagged for manual review.
- **Dashboard → Profit & ROI.** Completed invoices including delivery, less actual batch cost, adjusted for approved returns, exchanges, other income, expenses and write-offs. Period ROI is net profit divided by invested capital times 100. The editable LKR 10,000,000 sample capital applies to all periods. Cash flow is separate. Older costs use saved snapshots where available.

### Accounting, checkout and member benefits

- **Accounts → Accounting.** Filter debit and credit activity by period. Drill into a trial balance account, export CSV or open outstanding invoices. Period activity excludes opening balances. Sales post at handover, earlier cash is an advance and purchases post on full receipt. Submit a manual journal as Accounts and review it as Manager. The author cannot review it. Managers can close earlier dates or reopen them.
- **Manager → Settings → Tax settings.** Rules start off. Set percentages and liable shares or add a sales, input, combined or shop levy rule. The preview uses whole LKR, tax-exclusive prices and merchandise after discounts, excluding freight. Issued quotations, invoices and purchase orders retain their calculations. Returns reverse the original shares. Replacements use current rates. The monthly Tax register separates output, input and shop levies. The sample VAT and SSCL settings need business-specific review. SVAT is historical. These controls do not calculate a statutory return or file it.
- **Customer credit.** Accounts or Manager can set a customer limit and term. The sample customer and Southern Haulage start at LKR 500,000 each for 30 days in new demos. New accounts start without credit. Online checkout checks unpaid balances, overdue credit and the available limit. The same checks apply to new on-account counter sales and converted quotes, including workspaces with the old optional check turned off. Payment options still controls which tenders are offered. POS split tender is paid in full. Choose cash at pickup, cash on delivery, eligible credit, a transfer reference pending verification or a simulated card. Accounts or Manager verifies each bank transfer against received funds before handover. Part payments keep the order pending. Delivery agents collect no cash for bank orders. Cancellation reverses each collected receipt using its original method and withdraws pending cheques.
- **My account.** Review order progress, tyre batches and points. Reorder at current prices and availability. Completed and fully settled orders earn points. Defaults are 1 point per LKR 100, LKR 1 per redeemed point, a 100-point minimum and a 20% discount cap. Tiers use lifetime earned points adjusted for returns. Silver starts at 5,000 and Gold at 15,000. Managers can edit thresholds, bonuses, limits and free Gold delivery under Customer loyalty. Cancellations and returns adjust points. Older browser sales keep their history without retroactive awards.
- **Dashboard.** Choose 7, 14 or 30 days, change the daily trend metric, inspect receipts by method and open category invoices. Business levies reduce profit. Collected sales tax is excluded from revenue.

IRD references for the demo settings include [VAT](https://www.ird.gov.lk/en/type%20of%20taxes/sitepages/value%20added%20tax%20(vat).aspx), [SSCL](https://www.ird.gov.lk/en/Type%20of%20Taxes/SitePages/Social%20Security%20Contribution%20Levy%20(SSCL).aspx) and the [SVAT transition notice](https://www.ird.gov.lk/en/Lists/Latest%20News%20%20Notices/Attachments/718/PN_SVAT_2025-01_22092025_E.pdf).

### Pickup and credit controls (G01–G02)

In Online orders, confirm a cash pickup and mark it ready. Record payment in full before handover. Pending or deposited cheques do not count as cleared funds. For a credit exception, Accounts (Sales & invoices) or Manager opens the ready order and uses **Approve pickup credit**. This requires counter credit to be enabled, a reason and capacity for the exact remaining balance. It records the operator, original terms, balance and due date without booking a receipt. Sales can complete the handover once credit is valid. An overdue, disabled or over-limit account must be settled or reviewed first.

### Final margin review (G03)

In **Spending limits**, set a minimum line margin from 1 to 99 percent (0 turns the check off). POS, Sales & invoices, converted quotations and store checkout compare each final merchandise line with the actual FIFO cost. Prices include any dealer or negotiated reduction, then allocated points or trade-in discounts. Sales taxes and freight are excluded. A request below the floor waits for review with no payment, stock reservation or points change. The customer can withdraw a pending checkout in My account.

Manager reviews staff and customer requests. Accounts uses Spending limits to review a manager’s own low-margin or discount request. The requester cannot decide it. Approval repeats validation as the original operator. A changed floor, total, line cost, assigned serial or POS till requires rejection and resubmission. A quote or offer uses an estimated discount check before sale, followed by the final invoice check.

### Exact returns (G04)

In **Returns & exchanges** or **Approval centre**, review the return. Scan the tyre QR with a keyboard scanner or select each serial on the physical tyres. Mixed invoice lines require explicit confirmation of any untagged quantity. Fitted tyres, tyres under an open claim, wrong or repeated serials and already returned units cannot be released. Only the selected original lots and costs are restored. The issued invoice retains the original serials and lists the returned tags separately.

### Return quarantine (G05)

An approved return marked inspected and resaleable goes straight back to the showroom. Leave that box clear to quarantine the entire return, including untagged tyres. **Stock control → Quarantine** shows held quantities, original costs and serials. Inventory or Manager records a single decision with inspection findings. Release restores the original batches at the chosen location, and recognizes the cost recovery on the release date. Scrap and supplier dispatch leave stock unchanged. Dispatch records a supplier and reference only, with no automatic supplier credit. Show history lists the reviewer, date and outcome. Previously processed returns are left as recorded.

### Customer ledgers and petty cash

- Open Customer ledgers in the ERP, or choose Ledger beside a customer in Customers or Customer credit. The consolidated view includes By customer. Select a name for a single running balance. Use Sales history, Payments or Returns to open the original invoice. Use the date and sale type filters before printing or exporting. The opening balance includes all prior matching activity. Positive balances are due to the shop.
- The customer ledger tracks issued invoices including open orders. Financial revenue still posts on handover. Payments use the actual collection method and date. The original terms classify the entire order and its later receipts, including credit sales paid by cash. Older data without an original method falls back to the stored method. An approved return and its payout are separate entries. Pending or rejected returns do not change the balance.
- Customers can open My statement for their own account. Manager → Settings controls the default statement period and access for Accounts, Sales and Customer. The payment options for checkout, counter sales and receipt collection are independent. Historical documents keep their terms.
- In Petty cash, Manager starts with Top up. The example float starts empty with a limit of LKR 50,000, a low alert at LKR 5,000, and an expense maximum of LKR 10,000. Accounts expenses above LKR 5,000 need manager approval. These and the custodian, categories, receipt requirement, posting and transfer permissions are editable in Fund settings. Manager vouchers post directly within the limit.
- Money moves between Cash & bank and Petty cash through Top up and Return funds. Only posted expenses and their reversals affect operating expenses. A pending request does not reserve funds. Approval rechecks the available cash and current limits. Counts record differences for investigation without adjusting the book balance. Open a voucher to print it, review a request, or reverse a posting with a reason. The original entry stays visible.

### Access policy for future backend integration

The frontend policy is in `src/commerce/access.js`. Settings previews role permissions (RBAC) and record conditions (ABAC). There is no backend in this implementation.

A future service must derive the actor and role from a trusted session, deny unknown actions, scope lists, detail reads and exports, and check every mutation against current records. Customers own their orders, price requests and point entries. Only active agents assigned to a delivery may update that stop. Accounts manages receipts, journals and credit terms. Managers control tax rules, loyalty settings and period locks. Recheck the author, review status and posting date before approving a journal.

Recompute totals, tax snapshots, batch stock, account credit and reward balances on the server. Commit each order or reversal with its ledger and points entries together. Use idempotency keys, concurrency checks and an immutable audit trail. Verify these independently of the UI using the scenarios in `tests/accounts.test.js`.

### Optional Google customer sign-in

Without configuration, the Google button displays a clearly labelled local customer preview. For a live Google account chooser in development, register a web OAuth client, allow the exact JavaScript origin and provide the public client ID as `VITE_GOOGLE_CLIENT_ID` in an ignored `.env.local`. Restart Vite or rebuild the static site. Never put a client secret in this app. The configured flow uses Google Identity Services and the UserInfo endpoint for the subject ID. The access token stays in memory. A Google profile can only open a customer workspace. Production staff authentication, secure sessions and permission enforcement require a future backend.

### Walkthrough

1. In Store, select an in-stock size, add two tyres and open the basket. Choose Customer at checkout, select delivery or pickup and use the local payment simulator or pay later.
2. Sign out, open the Manager demo in the same browser and find that invoice under Online orders. Record a payment for pay-later orders. Confirm, prepare and complete pickup orders. Use Area deliveries for delivery orders. The matching customer can now request a return or exchange.
3. In Returns & exchanges, review a request. Approving it records a refund or exchange difference. Only checked, resaleable tyres go back into stock.
4. In Inventory, choose a tyre to edit its price or threshold, adjust quantity, transfer between locations or reorder. Procurement supports draft orders, partial receipts and final settlement. A receipt updates the stock count and last unit cost.
5. Generate a quotation, print it or save it as PDF and convert it once into an invoice. To hold inventory for an open quotation, use Sales & CRM → Reservations before conversion. Issuing a sale deducts units from the showroom first, then the warehouse. Cancelling an open order restores the original allocations.
6. Inspect cash movements, invoice balances, low stock and notifications. Reports include sales by item, cash flow, stock valuation, payable and receivable balances, and CSV export. Gross sales include open orders. Refunds and exchanges have separate reports. Cash flow is based on recorded payments.

The transaction rules and fixtures live in `src/commerce/domain.js`, with reporting in `src/commerce/erp/reports.js`. Run `npm test` for the application scenarios and `npm run build` for the production HTML checks.

## Catalogue and contact data

The public Tyre Finder covers 32 vehicle types. The 20 additional categories have 42 reference models and 119 selected variants in `src/vehicleTyres.js`. Each record links to the manufacturer's or supplier's product page. The corresponding WebP images in `public/products/reference/` are product photos from those sources. Model families are browsing examples. Check the exact vehicle, axle, sidewall, load and speed specification with HMTP before placing an order.

Reference tyres can be compared and quoted. They carry no price, quantity or stock promise and never create ERP seed inventory. If the current branch publishes its own product for one of these categories, a filtered catalogue view includes a link to shop that category. The ERP continues to use its previous product IDs, orders and opening balances.

The 37 entries in `src/listings.js` use the five product directories on https://hmtp.lk/ and their linked detail pages. Rows contain the product image key, model name, index into the machine list, source page and the size records. Preserve the model key, size and ply to keep links stable. The HMTP product photos and marks are under `public/products` and `public/brands`. The shop logo is the supplied WebP. Business details come from HMTP's home and about pages.

The original HMTP listings contain 125 distinct model, size and rating combinations plus one enquiry-only model. Repeated identical records were collapsed. The Annaite 302 entry uses its matching title link. The GRI Grip EX R410 listing has no linked specifications. Ascenso SSB330 shows an unusual size on HMTP's detail page, so the site asks for confirmation. Ask the supplier to verify product marks, matching rim, ply and fitment. Machine groupings are browsing aids. Construction and rim fields are interpreted from the listed markings.

The animated catalogue uses the shop’s enquiry process. The separate demonstration checkout uses sample stock and prices. HMTP's WhatsApp number is in `src/catalogue.js`. The buyer chooses to open WhatsApp and confirms sending there. Product selections and comparisons are stored locally in the visitor's browser. Extra notes live only in the open draft.

## Motion

The hero and quarry use a shared clock with pause, slide selection, visibility detection and reduced motion support. The interactive example wheel uses 90 angle views and 24 disassembly frames from the custom Blender model in `art/wheel.py`. The turntable is educational and does not depict a particular product listing. To rebuild its WebP sequence, run `blender -b -t 7 -P art/wheel.py -- 0 114` from this directory with Blender 4.3.

The homepage and Watch film player both repeat one mixed playlist. It opens with a large rotating construction tyre, then alternates between road and field vehicles and worksite machinery. The last sports car wheel leads back to the opening close-up. The thumbnail strip follows the same order. The ten silent edits use stock footage licensed through [Pexels](https://www.pexels.com/license/). They illustrate applications. No ownership of the vehicles, use of any specific listed tyre or endorsement by the drivers is implied. The separate quarry and globe chapters remain illustrated.

The desktop and smaller encodes live in `public/films` and `public/films/small` respectively. The hero and Watch film player use the shared sequence in `src/filmLibrary.js`. The numbers below are asset IDs. Asset 0 leads the rotation. Truck and tractor links use the matching catalogue filters. Unlisted vehicle types open an enquiry with the category selected. The progress indicator follows the actual MP4 duration. Each film uses a WebP still when autoplay is blocked or reduced motion is requested. Small copies in `public/films/thumbs` keep the ten navigation images lightweight. Watch film opens the player with native media controls.

| Film | Source and creator | In point (s) | Cut length (s) |
| --- | --- | ---: | ---: |
| 5 · Road trucks | [Passing semi-trailer, EJ Merl](https://www.pexels.com/video/a-semi-truck-is-driving-down-the-road-17899033/) | 1.82 | 4.65 |
| 5 · Road trucks | [Rolling truck tyres, Chris Flaten](https://www.pexels.com/video/a-close-up-shot-of-truck-tires-4157778/) | 2.40 | 3.90 |
| 6 · Motorcycles | [Sport bike on the highway, Hasan basri Yentekün](https://www.pexels.com/video/motorcyclist-riding-sport-bike-on-open-highway-33109039/) | 0.05 | 7.65 |
| 7 · 4×4s | [Climbing a sandy trail, Connor Scott McManus](https://www.pexels.com/video/car-driving-off-road-11794063/) | 2.35 | 4.10 |
| 7 · 4×4s | [Wheels in soft ground, Connor Scott McManus](https://www.pexels.com/video/car-driving-through-mud-11794068/) | 1.11 | 4.38 |
| 8 · Sports cars | [Steering through a turn, Leo Luna](https://www.pexels.com/video/white-subaru-sports-car-10410753/) | 0.10 | 6.28 |
| 9 · Tractors | [Tractor turning the soil, TUN Photo THAILAND](https://www.pexels.com/video/a-farmer-plowing-the-ground-with-a-tractor-7940607/) | 6.25 | 4.67 |
| 9 · Tractors | [Rear tractor tyre at work, TUN Photo THAILAND](https://www.pexels.com/video/using-massey-ferguson-in-a-agricultural-land-7940545/) | 0.18 | 3.75 |
| 0 · Heavy Duty | [Wheels rolling on a construction site, ad urpina](https://www.pexels.com/video/a-big-wheels-rolling-5759273/) | 0.16 | 3.64 |
| 0 · Heavy Duty | [Tractor in a field, Joey D.](https://www.pexels.com/video/tractor-with-cultivating-machine-on-field-13456748/) | 1.00 | 3.90 |
| 1 · Wheel loaders | [Loader carrying material, TUN Photo THAILAND](https://www.pexels.com/video/a-backhoe-loader-carrying-loads-7172727/) | 6.80 | 8.50 |
| 2 · Haul trucks | [Loaded dump truck, Tamoor Ahmed](https://www.pexels.com/video/truck-fotage-20712739/) | 1.92 | 7.70 |
| 3 · Forklifts | [Transporting a tyre, Tamoor Ahmed](https://www.pexels.com/video/tyre-transporting-20713591/) | 0.72 | 8.45 |
| 4 · Backhoes | [Backhoe loader at work, Ceylon Traveller](https://www.pexels.com/video/a-backhoe-loader-at-work-on-a-beach-8242950/) | 7.42 | 9.50 |

Scroll to `#world` or select a chapter to explore different vehicles. The globe accepts horizontal drags and keyboard input. The route animation is illustrative. The map uses public domain Natural Earth geography from [world-atlas](https://github.com/topojson/world-atlas). To rebuild `src/land.json` from the version 2 dataset, run `node art/atlas.mjs path/to/countries-110m.json`. In the wheel guide, scroll to disassemble the wheel or choose Exploded view, then use the four markers to read about each part.

Request a tyre creates a separate, editable enquiry for sizes and vehicle types beyond the catalogue. Search passes the unmatched query to the enquiry form. The buyer can copy the draft or open WhatsApp and send it themselves. Availability and price require confirmation from the shop.

## A world of tyres

The globe, interactive 3D wheel guide and five tyre changes share a single pinned section and navigation bar. The `#world` link opens the draggable globe. The original HMTP logo stays centred as the map rotates and fades away when the wheel begins to form. Scroll to fold it into the loader wheel, turn the assembly and separate its parts, or use `#guide` to jump to the interactive model. The 3D control returns to the model. Choosing Bike or continuing past the guide reassembles the wheel and opens the motorcycle scene directly. The `#fit` link starts at the motorcycle. The remaining vehicles are the car, tractor, prime mover and mining truck. Choose World to start over. Each vehicle has a preselected enquiry option, and the three heavy vehicles also link to their HMTP catalogue categories.

Each scene combines a generated studio illustration with a separately modelled Blender wheel. The illustrations are examples and do not establish stock availability or compatibility. The tyre and rim design changes for each vehicle. The camera, axle and ground coordinates are defined in `src/fitSequence.js`. The scroll and replay controls share that timeline in `src/useWorldMotion.js`. To regenerate the five wheel sequences using Blender 4.3 and FFmpeg, run `bash art/render-fit.sh` from the project root. For each folder in `public/fit`, the two endpoints are high-resolution WebP files. The other 31 views are packed into a single 6 × 6 WebP sheet. The large sheets load only near this section, with the adjacent vehicles prepared during playback.

### Arrival, fitting and departure

In `src/worldJourney.js`, the shared timeline coordinates the guide, globe, fitting and drive. The opening map folds into the loader tyre. The projected surface in `src/worldMorph.js` and the gold highlights in `src/tyreSurface.js` share its dimensions. Each vehicle drives in and brakes before the replacement tyre rolls in, turns and seats on the axle. The vehicle drives off, revealing a tyre close-up that stays in place until the next scroll interval. The next vehicle arrives directly. The globe only appears at the start of the section. The mining truck ends the range at the tyre finder. The road truck uses `public/fit/highway.webp` and the other four scenes use `public/range.webp`. Vehicle buttons and Replay run the complete sequence. Backward scrolling lets the visitor revisit a chapter. The reduced motion setting shows a stationary fitted vehicle.

The shared studio stays still behind the five moving silhouettes. In `src/fitRigs.js` each silhouette has a direction, axle centres, radii, light and departure time. The renderer in `src/fitRenderer.js` rolls each wheel by the distance travelled divided by its radius. The 24 views in each 6 × 4 `drive.webp` sheet maintain consistent lighting through one revolution. Run `bash art/render-fit.sh drive` to rebuild only these sheets.

## Search and sharing

The production build renders the homepage, the complete catalogue at `/tyres/` and one HTML page per model. Each model has a single canonical URL. A shared link with a `?variant=` parameter selects a specific size and ply. Previous `#tyre/` links still open quick view. The build generates `sitemap.xml`, `robots.txt` and a 404 page, then checks internal links, images, metadata and catalogue coverage in `scripts/check-pages.mjs`. Update the expected page count in that test when adding or removing models.

If the public domain changes, update `origin` in `scripts/metadata.mjs` before rebuilding. Inspect the result using `npm run preview`. The site does not add visitor tracking.

## Customer seasonal animations

The public homepage, catalogue, tyre detail pages and store browsing banner use the visitor’s device clock converted to Sri Lanka time. An open page rolls over at Colombo midnight and checks again when a tab returns to the foreground. The page shows its regular design between events. The calendar does not affect prices, opening hours, order dates, checkout, account pages or financial records.

### Manage the calendar

Open `/erp/#settings/seasons` and choose the **Manager** demo workspace, or go to **Settings → Seasonal animations**. The main switch pauses the whole calendar. Each event also has its own switch. Both take effect immediately and preserve the schedules.

1. Select a year, then use the pencil to edit an event or **Add event** to create one. Start and end dates are inclusive. Use **Repeat every year** for a fixed month and day range. For a range crossing New Year, choose an end date in the following year. Edit moving holidays individually for each year.
2. Choose a theme and select a design from the illustrated thumbnails. Enter optional greetings in English, Sinhala and Tamil. Blank greetings use the theme defaults. The event name stays in the ERP. The editor previews changes before you save them.
3. Use **Preview by date** to see which enabled event wins an overlap. Higher priority wins. The default Christmas Eve, Christmas Day and first fast have priority 60. Use 61–100 to override them. Selecting an event directly previews its artwork even when disabled. Previews leave the customer pages unchanged.
4. Save edits to apply them. Reopen an edited built-in event to restore its defaults, or a custom event to delete it. Both operations ask for confirmation. Changes appear in the workspace history.

This frontend demo stores the shared branch calendar in the current site’s browser storage. Open customer tabs on the same site and browser profile update automatically. Other devices and browser profiles keep the bundled schedule until a shared backend is connected. The Manager role check is a frontend control only.

### Change the animation design

Select an event in the list or preview its date. Choose a thumbnail in **Website preview** to try the animation. **Full preview** opens the artwork on the homepage with the default greeting. **Save design** applies only the artwork to that event, preserving dates, enablement, priority and greetings. **Cancel** discards the preview. The same design picker appears in the event editor, where **Save event** saves the entire draft. Existing events keep their original artwork unless changed.

Christmas includes classic snowfall, a twinkling pine, a moonlit sleigh, snow crystals and golden bells. Each of the other seven themes has three designs. For example, share `/?previewSeason=christmas&previewDesign=sleigh` to demonstrate the sleigh without changing the calendar. The available IDs are in `src/seasons/designs.js`.

### Default calendar

In `src/seasons/calendar.js`, fixed windows cover Christmas (15–31 December), New Year (1–3 January), Sinhala and Tamil New Year (1–16 April) and rain (June). Vesak and Deepavali use five-day windows centred on the listed date. Ramadan runs from the first fast until Eid, which has its own greeting. Christmas Eve and Christmas Day retain snow. The first fast takes priority over the edge of a festive window. Other dated festivals take priority over longer seasonal campaigns.

The moving dates cover 2026–2035. Review the two date lists against the annual Sri Lankan holiday calendar and local moon sightings. Extend the lists for later years. An unlisted year keeps fixed campaigns without repeating the previous year’s moving holidays. References include the [2026 Vesak week notice](https://documents.gov.lk/api/content-file-proxy?file=%2Fextra-gazette-content%2F2485-14_E_1784568143.pdf), [2027 bank holidays](https://www.cbsl.gov.lk/en/about/about-the-bank/bank-holidays-2027), [Ramadan in Sri Lanka](https://www.timeanddate.com/holidays/sri-lanka/ramadan-begins) and [mission holidays](https://www.emb-berlin.gov.lk/zh/mission-holidays). The 2027 first fast is provisional. Later planning dates use [Vesak projections](https://manyfaithscalender.com/festivals/vesak-buddha-purnima/), [Diwali tables](https://www.calendarandpanchang.com/festivals/2029/diwali?loc=colombo) and the Umm al-Qura calendar.

To review artwork, open `/?previewSeason=christmas`, replacing the last value with `deepavali`, `ramadan`, `eid`, `avurudu`, `vesak`, `newyear` or `rain`. Close the preview to restore automatic selection. The setting affects only the current URL. The animation control remembers the visitor’s pause choice on that browser. Reduced-motion mode keeps a still greeting. No scheduler, external API or tracking is required.

### Operations expansion · frontend only

**Workspace controls (G06–10)** provides a till retry and conflict simulation, a shortcut to Settings → Users & access, a before/after history for the last 100 actions, three branch recovery snapshots with isolated restore checks, and simulated card settlement and refund reconciliation. Use fictional records only. Browser storage has a finite quota. Sessions, permissions, event history, snapshots, and duplicate prevention are demonstrations, with no server enforcement or device synchronization. No external payments or messages are sent.

**Supply desk (G11–15)** compares bids, creates purchase drafts, checks partial receipts against supplier bills and allocates prepaid container costs by weight or value. Assign warehouse bins by lot. Managers dispatch and receive branch transfers from Colombo. Short quantities stay in transit.

**Tyre lifecycle (G16–20)** blocks recalled lots, traces sales, configures dual and spare positions in Fleet & workshop, tracks maintenance by vehicle units and records partial warranty decisions. Job-cost estimates use a separate parts register and are not cash expenses.

G21–G25 • Sales fulfilment links variants, verified fitments, quote revisions and customer sign-off. Area deliveries supports split handovers. The local demo records typed signatures or codes and takes COD once, at final handover.

G26–G30 • Collections & close includes promise tracking, bank groups with fee postings, deposit allocations, supplier comparisons and dated tax reviews. Demo rates require approval and are not tax advice.

G31–G35 • Customer programmes covers expiring campaign awards, company CSV requests, communication consent, simulated sends, ticket escalation and reviewed seasonal drafts. Select the branch before drafting. The storefront sees that browser’s published design. Use separate sales and manager logins for review.

G36–G40 • Management planning consolidates branch results using closing capital. A signed-in branch manager processes due schedules in the open app. Under HR & payroll, Accounts prepares the payslip and a separate manager approves before posting. Financial planning retains the legacy payslip view. Agent outbox receipts are queued on the device and replayed while the agent desk is open. All records remain prototype data in this browser.

## Frontend review release

The five implementation commits cover the 50 review items in order. This is a browser-local demonstration. Use sample records. All permissions, accounts, costs, notifications and settlements are simulated in the frontend. Each browser has independent data. No external payment, email, identity or accounting service is required.

| Review items | Where to try them |
| --- | --- |
| 01–10 | Open Tyre lifecycle for recall tracing and workshop restrictions. Test credit holds through Area deliveries, supplier exceptions through Invoice matching, and original tender refunds through Returns. Sales operators cannot approve their own refund. Managers retain override access. |
| 11–20 | Try POS scans, backorder allocation, campaign expiry and workshop booking. Compare partial goods receipts, branch transfers, till reconciliation and dated capital in the reports. |
| 21–30 | In Sales fulfilment, open Catalogue, Fitment, Changes and Store activity. Confirm verified data before publishing. Use the Customer demo to accept a quotation and check out. Standard unpaid cash orders support item changes before confirmation. Local activity counts require opt-in. |
| 31–40 | Under Tyre lifecycle, select Axle & site inspections or Retreads & mobile. In Sourcing use Pick & pack and Imports & returns. Assign an order bin to require scanning. DOT agreements require known, eligible serials. Configure delivery zones before checkout. Manager refusal processing is limited to unpaid standard partial COD orders. Shipment deposits and FX variances are tracking estimates. |
| 41–50 | In Collections & close, open Adjustments, Day end, Chart & journals, Tax simulator or Commission recovery. A different manager handles pending decisions through Approval centre. In Workspace controls, use Access preview or All-branch backup. Owner dashboard includes period comparisons. |

The tax simulator is for comparing sample data only. No tax rules are certified. Full backup files include local contact details and photos. The import screen performs a read-only comparison. It cannot replace live records. UI translations cover the main shopping steps, with some English help text and exceptions.

Run `npm ci` and `npm run check` on Node 22. Browser tests use Python 3 with Playwright and Chromium installed. Run `python3 -m pip install playwright`, `python3 -m playwright install chromium`, then `npm run test:browser`. Use HMTP_CHROMIUM to select an installed Chromium executable. The test starts its own loopback Vite server. Its disposable browser profiles receive sample quotation and draft PO fixtures through the same transaction module used by the UI.
