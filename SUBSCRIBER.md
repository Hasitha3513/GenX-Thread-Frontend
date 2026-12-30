# GenX Tread subscription in HMTP

**Frontend demonstration** · One company, one group (`HMTP-G1`), one product and LKR. The reference is [SAAS-Standards Revision 9](https://github.com/Hasitha3513/SAAS-Standards/tree/60d5cc9adcc272cd8d5c901618c2b5e7f8eed0ff/GenX-SaaS-Architecture/Saas). This branch contains only the subscribing company's screens and local test data. It contains no GenX operator portal, provider credentials, production payment calls or tenant provisioning.

HMTP සමාගම GenX වෙත ගෙවන මාසික ගාස්තුව මෙහි පෙන්වයි. වෙළඳසැලේ පාරිභෝගිකයන්ගේ ගෙවීම් සහ ණය ගිණුම් වෙනම පවතී.

## Try the workflow

1. Run `npm ci` and `npm run dev`. In a fresh browser profile, use the head office branch. Open `/erp/#subscription` and sign in as `admin.HMTP` with the existing demo password from [README](README.md). An invalid company suffix must fail. Store users continue to use `customer` or their existing customer sign-in.
2. Review the open month and the earlier paid invoice. Print either invoice or select **Invoice JSON** to save the public v3 invoice fields. The manager has a demo billing viewer grant as well as appointment authority.
3. In another tab of the same browser profile, open `/erp/#subscription` as `accounts.HMTP`. Before appointment the dashboard has no subscription data or menu. Keep the tab open.
4. In the manager tab choose an amount limit and expiry, select **Appoint Accounts**, then confirm. The second tab gains subscription access. The manager cannot pay. A different employee with the same Accounts role has no automatic grant.
5. In the Accounts tab enter 2,000 and choose **Timeout**. Confirm the simulated request. Refresh both tabs. Electronic availability stays zero while the original result is unknown. Manual instructions remain informational. Select **Simulate success** to leave 3,000 open on the sample 5,000 invoice. A failure releases the original amount without a receipt. A confirmed second payment can clear the balance.
6. Review **Plan & seats**. Enable an additional staff login through Settings, then review the new count as payer. Accept or leave the current agreement in place. Review the Reports charge the same way. Compare the estimate with the posted month. Select **Revoke payer** from the manager tab and confirm that the second tab loses the page. Existing receipts remain intact.

## Billing review

- **Paid through** follows consecutive completed months, starting with the first invoice. Select **Oldest open** to locate the first unpaid month even when the current search excludes it. A later paid invoice cannot close an earlier gap. Service expiry and the payer appointment remain independent.
- **Received** includes only confirmed payments. **Overdue** and **Unconfirmed** can overlap with outstanding debt. Do not add those figures together. **Available to pay** sums the outstanding balance on invoices without a pending attempt. The appointment limit applies separately to each payment.
- Enter a fictional **Demo reference** such as `DEMO_123` or leave it empty for automatic numbering. A reference is reserved even after a timeout or failure. New references use up to 64 ASCII letters, digits, underscores or hyphens, starting with a letter or digit. Matching ignores surrounding spaces and letter case. Printed history may show references. Never enter real banking data.
- Find invoices by month (`YYYY-MM`), ID or reference. The status filters select overlapping sets. **Statement CSV** includes the ten public reconciliation columns for matching months. The totals above the list cover all periods. The export omits individual references, activity, HR data and grants.
- In **Plan & seats** open **Estimate a plan change**. Try eight seats with Reports. At the demo rates the next full month is LKR 9,500. The current month changes only for the proposed days including the start date. Use **Use HR count** to restore current inputs. Only the separate review and confirmation controls can accept today's HR count or change Reports.
- **Notifications** includes open balances, confirmation holds and payer expiry within seven days. If Accounts is revoked or expires, the manager retains visibility. The warning concerns the payer appointment. It cannot disable the live ERP.

## Standards applied

| Revision 9 chapters | HMTP implementation | Boundary |
|---|---|---|
| 03, 41, 45 | Local company suffix resolution precedes password comparison. Existing employee access policies still apply. Head office, exact desk identity, role, grant, expiry and limit constrain billing. | A single synthetic tenant. Public role shortcuts remain for demonstrations. No production identity or cross-tenant authorization. |
| 18, 22, 42 | The quote counts five sample desk accounts and distinct enabled HR-linked internal accounts across branches. An explicit payer decision updates contracted capacity. | The quote uses stable employee IDs. Existing shifts, agent accounts, store buyers and personal portals do not add charges. Same-day changes keep the final approved quantity. Full per-person transfer accounting requires dated assignment events. |
| 23, 42, 49 | One monthly close per local period and billing group. Integer minor units, one-time connection fee, prorated monthly changes and immutable historical amounts. | One monthly price version and an illustrative zero-tax policy. No real tax, payment, trial or annual commitment is configured. Reports is a demo subscription line. It does not gate shop reports. |
| 43, 47, 52 | Invoice exports include line IDs, source keys and balance revisions. Confirmed receipts reduce debt. Uncertain exposure blocks that invoice. Stale revisions, repeated references and overpayment are rejected. | Simulated results test both outcomes. A server must verify provider evidence, authenticate actors and handle queued jobs, reconciliation and replay atomically. |

## Sample values and storage

The first manager visit anchors two completed service months. Five licenses at LKR 1,000 per month give a LKR 5,000 bill. A one-time LKR 5,000 fee appears on the first, already paid bill. Reports costs LKR 1,500 per full month. Round each prorated line half up over the local calendar days. Due dates use the seventh of the next month. The suggested appointment expires in 30 days at Colombo midnight. The editable LKR 50,000 ceiling applies per payment and to the resulting recurring commitment. All values are fictional.

The record uses `genx:tread:HMTP:G1:subscription:1` independently of `hmtp:commerce:1`. A new period closes locally when the manager returns or on a subsequent change. A browser storage event updates other tabs. Web Locks serialize supporting browsers, with revision checks in every browser. Corrupt saved data is left untouched. A shop backup omits this separate record. Clearing browser data removes the demo. Never use confidential or real financial data.

## Verification

Run `npm run check` and `npm run test:browser` per [the testing guide](TESTING_STRATEGY.md). The browser suite exercises manager, appointed payer and sales access at 1280 and 390 pixels. To retain the invoice test files, set `HMTP_SCREENSHOTS` to an existing private output folder outside the checkout. Use only synthetic records.

An optional cross-repository check uses the existing Chapter 43 YAML. With the standards checkout at the revision linked above, install PyYAML, jsonschema and rfc3339-validator in a test environment. Run the following with an exported sample file.

```bash
python3 scripts/check-subscription-contract.py ../SAAS-Standards /path/to/invoice.json
```

This validates the invoice schema, field allowlist, product, billing scope and financial identities. The local tests cannot sign off a paid pilot or a production release.
