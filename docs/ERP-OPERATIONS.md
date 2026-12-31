# GenX Tread operations guide

This review branch is `feature/genx-tread-erp-operations`. It continues the [ten earlier phases](../ERP_STANDARD_CLOSURE.md) from [8268dc3](https://github.com/Hasitha3513/TyreShop/commit/8268dc38a92169feb4254f28348d1e3677a00326). It uses the [pinned ERP Standard](https://github.com/Hasitha3513/ERP-Standard/tree/ac9647f08231cf42ae4b9b3428d97e8ea7e3ac98). All examples use fictional branch data in the current browser.

## Where to start

1. Run `npm run dev`. Open `/login/` and use the [demo accounts](../README.md). Use two tabs in the same browser profile and select the same branch.
2. Open **Workspace → Operations controls** at `/erp/#operations`. HR has an **Operations controls** tab in HR & payroll. Search by name or standard ID. Missing inputs point to the required source records.
3. Submit a request with a unique reference and supporting evidence. In the other tab use **For my review** at `/erp/#operations/review`. Review the values and calculated results before deciding. The requester can withdraw a pending request. A different authorized user must approve it. If a source changed, decline the request and submit an updated one.
4. Use **My requests** to find the decision and **Evidence** to see its source values and history. Closing a temporary control releases it. Permanent postings cannot be closed this way.
5. For the 42 workpaper actions, prepare a scenario in **Standards workpapers** and obtain independent approval first. Choose **Request follow-up**, supply a due date and describe the task. After separate approval, the requester uses **My follow-ups** to track deadlines and complete the task with evidence. Archiving the paper while its action is pending changes its version and requires a fresh request.

### Examples

- **Price updates** — In Inventory use M33.03. Paste a CSV with the header `sku,price` and a row for an active SKU using a whole LKR amount. The manager can inspect current and proposed prices. The entire batch is checked again at approval. Existing invoices keep their prices.
- **Stock planning** — In M35.03 choose Supplier and use 2 units daily, a three-day lead, 2 buffer units and a target of 16. Approval of the separate follow-up proposes a reorder point of 8. Finance reviews the pending policy in Supply desk before it becomes effective. Internal transfers remain an assigned task.
- **Payroll** — M16.03 releases new bonus, arrears and recovery items into an open payroll period. Select EPF and ETF inclusion explicitly. Previously posted components, repeated releases and locked periods block the handoff. The regular payroll process handles calculation, review and payment.
- **Buying and deliveries** — Each new purchase order requires independent invoice matching. Historical legacy receipts keep their former payment path. On partial cash-on-delivery handover the accepted units contribute their share of revenue, cost and tax. Completion or refusal reconciles the balance.
- **Point of sale** — Issue a customer gift card under M19.07. Apply it to a sale with cash for the remainder. Returns restore the eligible gift balance. Open disputes and pending till reconciliations restrict the relevant refund and shift closure.
- **Fleet** — Set up fleet documents and driver qualifications before using a controlled trip manifest. Verify an expired credential, overlapping assignment or open safety hold blocks dispatch. A manifest check applies to the controlled fleet flow.

## How to read the coverage

The [current 256-row trace](ERP-OPERATIONS-TRACE.csv) keeps the earlier main review separate from the [phase 10 register](ERP-STANDARD-GAP-REGISTER.csv). Their classifications used different criteria. Each ID points to the same pinned specification in both files.

| Prior branch state | Rows | Effect of this branch |
| --- | ---: | --- |
| Open | 61 | A review, control or evidence workflow for each ID |
| Workpaper only | 57 | 15 controls and 42 follow-up workflows |
| Earlier local improvement | 44 | Existing controls retained, with selected transaction paths strengthened |
| Earlier local demo | 71 | Baseline retained |
| Conditional | 23 | Industry scope still requires a decision |

The 118 linked workflows correspond to 32 P0, 67 P1 and 19 P2 IDs in the prior branch register. These counts describe coverage at the ID level.

The earlier main review identified 37 rows without a corresponding workflow. Fourteen received local improvements in phases 1–10. The other 23 now have a control or review path. This cross-reference records functional coverage only. The standard's 768 acceptance cases still require a separate assessment, including negative access tests against authoritative services.

## Limits and decisions

- The 118 entries below comprise 76 controls and 42 follow-up workflows. Forty follow-ups track an assigned action and its evidence. Only M16.03 and M35.03 can also create payroll items or propose a stock policy. Workpaper approval alone changes no business transaction.
- Managers have access alongside the listed roles unless a special rule applies. The two workpapers for escalation timetables and objective reviews allow Accounts to participate so a separate reviewer is available. This is a provisional demo choice. Subscriber records require head office and either the company manager or an appointed payer. Respondents are excluded from their restricted personnel case.
- The private operator portal remains separate. Onboarding, exit, service identity and support records describe requests or evidence. The app does not create a tenant database, operate a provider console, prove identity or establish a secure session.
- Till reconciliation checks a recorded sale. Captured payment, remittance, webhook and recovery references are local evidence. There is no hardware offline terminal, live bank, gateway, external messaging or durable background worker. A browser profile can lose or alter local data.
- Rate inputs are provisional. Payroll and tax scenarios do not submit filings, execute transfers or certify compliance. Use fictional inputs. The manufacturing, rental, project and recurring-contract scope stays conditional.
- The implementation covers local branch checks and review history. Production authorization, tamper protection, genuine cross-device concurrency, backups, statutory sign-off and tenant isolation remain outside this frontend release.

## Verification

Run `npm run check` and `npm run test:browser` in sequence. Use a local Chromium executable through `HMTP_CHROMIUM` when needed. The [operation tests](../tests/erp-operations.test.js) exercise approvals, stale state, permission failures, replay and transaction outcomes. The [browser journey](../scripts/operations_controls_journey.py) covers price approval, role isolation, stock follow-up, the HR tab and responsive layout at 1280 and 390 pixels. For the additional [production build journey](../scripts/operations_preview.py), follow the [testing guide](../TESTING_STRATEGY.md). It exercises payer appointment and revocation across tabs and reads the resulting payroll items after manager approval.

### Local results on 31 December 2026

- `npm run check` passed 314 domain tests, 21 UI and API tests, 154 role and locale route renders, and five static checks. The client and SSR builds generated 113 pages and a sitemap. Strict typing, lint, formatting and architectural checks passed.
- The 69 tests in `tests/erp-operations.test.js` are included in the 314. Instrumenting the successful review transitions in a temporary copy of that suite yielded 118 distinct approved IDs. Those IDs exactly matched the nonempty workflows in the 256-row trace.
- The production build served the seven preview paths for home, store, login, account, ERP, sitemap and an individual tyre. Their response bodies matched the corresponding build files. Automated axe checks found no violations on the tested Operations screen and CSV request dialog at both widths. These checks cover only those views and states.
- The full browser suite passed all 14 scripts at both 1280 and 390 pixels. The earlier navigation timeout did not recur during the full rerun with the original limits.
- The production preview journey passed at 1280 and 390 pixels. It tested the appearance and removal of the subscriber controls and verified three distinct pay items after approval.

## Operations controls

| Standard | Workflow | Additional roles | Local effect or review task |
| --- | --- | --- | --- |
| [M01.01](../src/domain/operations/governance.ts) | Onboarding evidence | HQ owner and appointed payer | Track the subscriber handoff only. This public frontend cannot provision a tenant database. |
| [M01.03](../src/domain/operations/governance.ts) | Support consent | HQ owner and appointed payer | Control the requested support window and evidence. No provider login or access grant is created. |
| [M01.04](../src/domain/operations/governance.ts) | Exit readiness | HQ owner and appointed payer | Review open commitments and an export receipt before sending an exit request to the private provider. |
| [M01.05](../src/domain/operations/governance.ts) | Configuration release | HQ owner and appointed payer | Apply reviewed changes to the printed business identity. Closing the latest release rolls it back while issued documents keep their snapshots. |
| [M02.01](../src/domain/operations/governance.ts) | Sign-in identity review | HR | Verify a claimed company suffix and capture test identity evidence. Federation stays outside this browser. |
| [M02.02](../src/domain/operations/governance.ts) | Membership suspension | HR | Suspend an HR-linked membership for a dated period. Approval invalidates the prior session version. |
| [M02.04](../src/domain/operations/governance.ts) | Role conflict check | HR | Review live assignment and incompatible duties before a role change in Settings. This does not grant permissions. |
| [M02.05](../src/domain/operations/governance.ts) | Revoke staff sessions | HR | Revoke the active local session version across open tabs. The employee may sign in again if still eligible. |
| [M02.06](../src/domain/operations/governance.ts) | Service identity register | HR, Accounts | Track a responsible employee, limited purpose and key rotation date. Record a key label only. |
| [M03.01](../src/domain/operations/governance.ts) | Legal entity record | Accounts | Keep a branch-local registration and base currency consistent with the LKR trading ledger. |
| [M03.05](../src/domain/operations/posting.ts) | Purchase pack sizes | Inventory | Define base tyres per purchase unit. New orders store the selected conversion even after expiry. |
| [M03.09](../src/domain/operations/governance.ts) | Versioned product attributes | Inventory | Capture typed product attributes without replacing older versions. |
| [M03.10](../src/domain/operations/governance.ts) | Document series | Accounts | Allocate the next reference to a source document. Closing a number voids it permanently and retains its reason. |
| [M03.11](../src/domain/operations/governance.ts) | Duplicate customer resolution | Accounts | Link duplicate accounts to a surviving record for future counter sales. Original invoices retain their party. |
| [M04.01](../src/domain/operations/governance.ts) | Approval threshold | Accounts | Add a stricter branch purchase or expense threshold. Existing lower limits remain in force. |
| [M04.03](../src/domain/operations/governance.ts) | Deputy limits | Accounts | Delegate eligible approvals to an active Accounts colleague for a bounded period. Cannot authorize own transactions. |
| [M04.05](../src/domain/operations/governance.ts) | Approval exception | Accounts | Escalate a pending approval with a reason and deadline. Original review gates still apply. |
| [M05.01](../src/domain/operations/governance.ts) | Document versions | Accounts | Register reference-only evidence after checking the parent document. Only cleared revisions can be signed. |
| [M05.03](../src/domain/operations/governance.ts) | Signature validation | Accounts | Bind a signer to the latest cleared evidence version. A later document revision invalidates the previous sign-off. |
| [M05.05](../src/domain/operations/governance.ts) | Inbound capture | Accounts | Classify incoming evidence against a source document and identify mismatches. |
| [M06.03](../src/domain/operations/governance.ts) | Message receipt | Sales | Apply a verified demo delivery callback to an existing outgoing attempt. Repeated receipts cannot overwrite a success. |
| [M07.02](../src/domain/operations/governance.ts) | Monthly usage samples | HQ owner and appointed payer | Record one dated seat count per event. Compare cumulative samples separately from provider invoices. |
| [M07.04](../src/domain/operations/governance.ts) | Collection follow-up | HQ owner and appointed payer | Review the subscriber invoice deadline and grace period. Only the provider controls service status. |
| [M07.05](../src/domain/operations/governance.ts) | Billing dispute | HQ owner and appointed payer | Record a company billing dispute for provider review. Trading cash and sales stay separate. |
| [M08.01](../src/domain/operations/finance.ts) | Account hierarchy | Accounts | Group ledger accounts and lock control accounts against manual journals. |
| [M08.05](../src/domain/operations/posting.ts) | Monthly accrual releases | Accounts | Approve one instalment per period with a stable total. The final instalment absorbs rounding. Approval posts an expense and accrued liability. |
| [M08.07](../src/domain/operations/finance.ts) | Reciprocal balances | Accounts | Reconcile both company references before proposing an elimination. Source books stay separate. |
| [M08.10](../src/domain/operations/posting.ts) | Receivable impairment | Accounts | Adjust the allowance against a completed invoice. A reversal can release only the amount previously provided. Gross customer debt remains visible. |
| [M08.12](../src/domain/operations/posting.ts) | Overhead distribution | Accounts | Allocate a posted expense once between two cost centres. Assign rounding to the second centre. No duplicate expense is posted. |
| [M09.01](../src/domain/operations/finance.ts) | Tax registration | Accounts | Register non-overlapping tax applicability periods before preparing returns. Use fictional references. |
| [M09.04](../src/domain/operations/posting.ts) | Withholding certificate | Accounts | Match evidence to an existing supplier payment. Rates are supplied for this example by the operator. |
| [M09.06](../src/domain/operations/finance.ts) | Tax return reconciliation | Accounts | Compare the filing amount with the posted tax register and the selected registration. No external filing. |
| [M09.07](../src/domain/operations/finance.ts) | Amendment & payment | Accounts | Append a correction and reconcile bank evidence without rewriting the original return. |
| [M11.03](../src/domain/operations/posting.ts) | Purchase budget transfer | Accounts | Transfer only uncommitted budget between approved centres for the same open month. The total budget stays fixed. |
| [M12.04](../src/domain/operations/finance.ts) | Lease schedule | Accounts | Calculate reducing principal, interest and the last instalment. Use the contractual monthly rate. |
| [M13.02](../src/domain/operations/posting.ts) | Mileage reimbursement | HR, Accounts | Approve a verified trip receipt once. Approval records the demo expense and bank reimbursement. |
| [M14.11](../src/domain/operations/finance.ts) | Restricted personnel case | HR | Record only a case code. The respondent cannot open or review this case. Do not enter names or statements. |
| [M14.12](../src/domain/operations/finance.ts) | Succession shortlist | HR | Nominate an employed colleague and review readiness before the decision date. |
| [M14.14](../src/domain/operations/finance.ts) | Benefit election | HR | Review the covered count and employee cost. This does not change past payslips. |
| [M16.04](../src/domain/operations/finance.ts) | APIT assessment | HR, Accounts | Check posted payroll against a user-supplied assessment band. No statutory rates are assumed. |
| [M16.05](../src/domain/operations/finance.ts) | EPF & ETF reconciliation | HR, Accounts | Compare approved payroll contributions with employee and employer schedules. |
| [M16.08](../src/domain/operations/finance.ts) | Final settlement | HR, Accounts | Review recovery and separately approved eligibility. Use the agreed amount for each qualifying service year. |
| [M16.09](../src/domain/operations/finance.ts) | Remittance receipt | Accounts, HR | Match a recorded fund payment to independent acknowledgement evidence. |
| [M16.10](../src/domain/operations/finance.ts) | Employee annual statement | Accounts, HR | Aggregate one employee’s posted salary, tax and contributions. Never combines employees in the output. |
| [M17.03](../src/domain/operations/commerce.ts) | Contact activity | Sales | Check current channel and topic consent for a follow-up. No external message is sent. |
| [M18.09](../src/domain/operations/commerce.ts) | Supplier direct shipment | Sales, Accounts | Record proof of delivery and the agreed transfer of title without increasing on-site stock. |
| [M19.06](../src/domain/operations/commerce.ts) | Offline till reconciliation | Sales, Accounts | Match an offline cash receipt to the posted POS sale. Unresolved requests prevent till closure. |
| [M19.07](../src/domain/operations/commerce.ts) | Gift card issue | Sales, Accounts | Approval records a demo bank receipt and creates a customer-bound balance for point of sale. No real transfer. |
| [M20.03](../src/domain/operations/commerce.ts) | Gateway settlement | Accounts | Reconcile a local card receipt, processing fees and the bank settlement. Duplicate provider references are refused. |
| [M20.04](../src/domain/operations/commerce.ts) | Marketplace order match | Sales | Associate an external marketplace key with one posted local sale and reconcile the channel total. |
| [M20.06](../src/domain/operations/commerce.ts) | Chargeback dispute | Accounts | Hold further reimbursements during a card dispute. Close with the final resolution reference. |
| [M23.02](../src/domain/operations/posting.ts) | Handling unit putaway | Inventory | Place a complete depot batch into a reviewed storage bin after quantity, weight and volume checks. |
| [M23.03](../src/domain/operations/logistics.ts) | Bin replenishment | Inventory | Move an entire depot lot between approved storage bins. Capacity and lot status are rechecked at approval. |
| [M23.04](../src/domain/operations/logistics.ts) | Pick wave | Inventory | Reserve one batch for a handover check. The operator verifies the physical bin and quality before picking. |
| [M23.06](../src/domain/operations/logistics.ts) | Blind count review | Inventory | Enter the counted depot quantity. Differences require a separate authorized stock adjustment. |
| [M24.01](../src/domain/operations/logistics.ts) | Fleet documents | Inventory | Track insurance, revenue licence and capacity. Require manifests to enable dispatch checks across the branch. |
| [M24.02](../src/domain/operations/logistics.ts) | Driver qualification | Inventory | Verify class and validity for an active delivery agent. Enter a masked licence reference. |
| [M24.04](../src/domain/operations/logistics.ts) | Trip manifest | Inventory, Sales | Reserve a qualified driver and vehicle for an open delivery. The checks run again on dispatch. |
| [M24.06](../src/domain/operations/logistics.ts) | Fuel log | Inventory | Compare successive odometer readings and fuel use. Record the cost separately from manual expense claims. |
| [M24.09](../src/domain/operations/logistics.ts) | Vehicle incident | Inventory, Sales | An open incident blocks managed trips. Close only with independent inspection and repair evidence. |
| [M25.05](../src/domain/operations/logistics.ts) | Maintenance shutdown | Inventory | Reserve a workshop bay and remove the vehicle from trip planning for the service window. |
| [M29.04](../src/domain/operations/logistics.ts) | Service parts return | Inventory | Restore unused workshop parts to stock and calculate customer charges excluding warranty coverage. |
| [M31.06](../src/domain/operations/integration.ts) | Audit evidence | Accounts | Record a redacted event range and source counts. Field values and payroll notes are excluded. |
| [M31.07](../src/domain/operations/integration.ts) | Recovery exercise | Accounts | Confirm the most recent tested local backup and record measured recovery against the agreed objective. |
| [M32.03](../src/domain/operations/integration.ts) | Trading snapshot | Accounts | Freeze net sales, cost of sales and posted activity for a dated interval. Changed results require a new submission. |
| [M32.05](../src/domain/operations/integration.ts) | Stock lineage | Accounts, Inventory | Reconcile physical batch quantities to the product register. Reject a failed refresh and retain the last verified snapshot. |
| [M33.01](../src/domain/operations/integration.ts) | Client scope | Accounts | Connect an approved service identity to a local event queue. Only references are recorded. No live network access. |
| [M33.02](../src/domain/operations/integration.ts) | Inbound event | Accounts | Deduplicate local event acknowledgements by client and message ID. This does not verify an external signature. |
| [M33.03](../src/domain/operations/integration.ts) | Price CSV import | Inventory | Paste sku,price and one whole LKR price per row. Review current and proposed values before applying the entire batch. |
| [M33.04](../src/domain/operations/integration.ts) | Adapter cursor | Accounts | Advance an import checkpoint only against a posted bank or imported time record. |
| [M33.06](../src/domain/operations/integration.ts) | Outbound acknowledgements | Accounts | Resolve a queued event locally. A failed attempt stays available for retry with the same ID. |
| [M33.07](../src/domain/operations/integration.ts) | Interface cutover | Accounts | Require a newer version, verified consumer tests and a rollback reference before recording a migration. |
| [M34.01](../src/domain/operations/commerce.ts) | New product feasibility | Inventory | Estimate unit contribution and minimum viable demand before a design revision. |
| [M34.02](../src/domain/operations/commerce.ts) | Design revisions | Inventory | Link a version to a reviewed concept and current tyre. Effective revisions cannot overlap. |
| [M37.01](../src/domain/operations/commerce.ts) | Delegated buying mandate | Sales | Limit a represented customer to one effective mandate per delegate. Does not issue login credentials. |
| [M37.03](../src/domain/operations/commerce.ts) | Supplier response | Inventory | Reconcile supplier acknowledgement to an open purchase without exposing customer information. |

## Workpaper actions

| Standard | Workflow | Additional roles | Local effect or review task |
| --- | --- | --- | --- |
| [M03.02](../src/domain/operations/followUp.ts) | Cost centre allocation follow-up | Accounts | Confirm the cost pool split against the effective allocations. |
| [M03.06](../src/domain/operations/followUp.ts) | Calendar exception follow-up | HR | Publish the calendar exception to the roster coordinator. |
| [M03.08](../src/domain/operations/followUp.ts) | Exchange-rate workpaper follow-up | Accounts | Record a dated reference rate for currency review. |
| [M04.04](../src/domain/operations/followUp.ts) | Escalation timetable follow-up | Accounts | Escalate unresolved decisions to the named response owner. |
| [M08.06](../src/domain/operations/followUp.ts) | Foreign currency revaluation follow-up | Accounts | Reconcile the revaluation difference with the closing schedule. |
| [M08.11](../src/domain/operations/followUp.ts) | Revenue recognition schedule follow-up | Accounts | Compare the completed milestone with the source sale before posting separately. |
| [M09.03](../src/domain/operations/followUp.ts) | SSCL assessment worksheet follow-up | Accounts | Reconcile the assessed period and retain the payment reference. |
| [M09.05](../src/domain/operations/followUp.ts) | Income tax estimate follow-up | Accounts | Document reviewer adjustments to the provisional income tax calculation. |
| [M10.06](../src/domain/operations/followUp.ts) | Loan financing comparison follow-up | Accounts | Compare the proposed repayment with available funds before accepting terms. |
| [M10.09](../src/domain/operations/followUp.ts) | Bank guarantee expiry follow-up | Accounts | Arrange renewal or release before the guarantee expires. |
| [M11.04](../src/domain/operations/followUp.ts) | Rolling scenario follow-up | Accounts | Verify the projected balance against latest cash movements. |
| [M13.01](../src/domain/operations/followUp.ts) | Travel advance follow-up | HR | Confirm travel authorization and retain advance evidence. |
| [M13.03](../src/domain/operations/followUp.ts) | Advance settlement follow-up | Accounts | Reconcile reimbursement or recovery against payment evidence. |
| [M13.04](../src/domain/operations/followUp.ts) | Corporate card reconciliation follow-up | Accounts | Sign off a balanced card statement against receipts and charges. |
| [M14.01](../src/domain/operations/followUp.ts) | Workforce capacity follow-up | HR | Assign capacity shortfalls for recruiting review. |
| [M14.07](../src/domain/operations/followUp.ts) | Probation review follow-up | HR | Record the outcome and evidence of the probation discussion. |
| [M14.08](../src/domain/operations/followUp.ts) | Transfer or promotion review follow-up | HR | Arrange the approved transfer with the personnel team. |
| [M14.09](../src/domain/operations/followUp.ts) | Performance review follow-up | HR | Confirm the next goals with the employee after review. |
| [M14.10](../src/domain/operations/followUp.ts) | Learning certification follow-up | HR | Schedule renewal before the certificate expires. |
| [M15.04](../src/domain/operations/followUp.ts) | Overtime premium workpaper follow-up | HR | Verify overtime against attendance before payroll preparation. |
| [M15.05](../src/domain/operations/followUp.ts) | Leave accrual workpaper follow-up | HR | Reconcile this year’s approved leave with the accrual. |
| [M16.03](../src/domain/operations/followUp.ts) | Variable pay and arrears follow-up | Accounts | Approval adds new bonus, arrears and recovery items to an unlocked payroll period. Verify them in HR before running payroll. |
| [M17.04](../src/domain/operations/followUp.ts) | Opportunity value follow-up | Sales | Schedule the next opportunity contact or record the outcome. |
| [M17.05](../src/domain/operations/followUp.ts) | Territory quota review follow-up | Sales | Assign an action on the gap to the territory target. |
| [M18.02](../src/domain/operations/followUp.ts) | Sales agreement utilization follow-up | Sales | Check available stock and confirm the proposed release with the customer. |
| [M20.05](../src/domain/operations/followUp.ts) | Settlement fee reconciliation follow-up | Accounts | Reconcile the exact net settlement before signing off the batch. |
| [M22.08](../src/domain/operations/followUp.ts) | Consignment settlement follow-up | Accounts, Inventory | Confirm the remaining supplier quantity and settlement evidence. |
| [M22.09](../src/domain/operations/followUp.ts) | Bundle availability follow-up | Inventory | Verify current free quantities for both kit components before picking. |
| [M23.07](../src/domain/operations/followUp.ts) | Cross-dock allocation follow-up | Inventory | Match the actual receipt and outbound lines before staging. |
| [M24.08](../src/domain/operations/followUp.ts) | Carrier freight comparison follow-up | Accounts, Inventory | Confirm the agreed freight charge with the selected carrier. |
| [M24.10](../src/domain/operations/followUp.ts) | Route capacity plan follow-up | Inventory | Resolve capacity constraints before scheduling dispatch. |
| [M25.03](../src/domain/operations/followUp.ts) | Breakdown downtime follow-up | Inventory | Assign repair follow-up and document the return to service. |
| [M25.04](../src/domain/operations/followUp.ts) | Work order parts estimate follow-up | Inventory | Verify spare availability and confirm the work order. |
| [M30.02](../src/domain/operations/followUp.ts) | LC and insurance estimate follow-up | Accounts | Obtain documentary cover for the proposed shipment. |
| [M30.03](../src/domain/operations/followUp.ts) | Customs cost workpaper follow-up | Accounts | Reconcile accepted purchase quantities with landed cost evidence. |
| [M35.02](../src/domain/operations/followUp.ts) | Sales and operations balance follow-up | Accounts, Inventory | Resolve forecast demand against available and planned supply. |
| [M35.03](../src/domain/operations/followUp.ts) | Safety stock policy follow-up | Inventory | Approval proposes a supplier reorder policy in Supply desk. Finance still reviews it independently. Internal transfers stay with stock control. |
| [M35.04](../src/domain/operations/followUp.ts) | Available-to-promise preview follow-up | Inventory | Recheck free units before making a commitment. This does not reserve stock. |
| [M39.01](../src/domain/operations/followUp.ts) | Objective target review follow-up | Accounts | Assign a dated objective review against measured progress. |
| [M39.02](../src/domain/operations/followUp.ts) | Investment proposal follow-up | Accounts | Obtain the investment decision against the proposal. |
| [M39.03](../src/domain/operations/followUp.ts) | Portfolio selection follow-up | Accounts | Confirm the selection fits the portfolio ceiling. |
| [M39.04](../src/domain/operations/followUp.ts) | Investment benefits review follow-up | Accounts | Review realized benefits against the approved investment. |
