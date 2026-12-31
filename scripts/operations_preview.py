"""Run against the production build on localhost using only the demo profiles."""

import os
from datetime import datetime, timedelta, timezone

from playwright.sync_api import expect, sync_playwright

BASE = "http://127.0.0.1:" + str(int(os.environ.get("HMTP_TEST_PORT", "4173")))
LOCAL = timezone(timedelta(hours=5, minutes=30))
expect.set_options(timeout=12000)


def button(page, name):
    return page.get_by_role("button", name=name, exact=True).first


def visit(page, section):
    page.goto(BASE + "/erp/#" + section)


def act(page, name, **values):
    button(page, name).click()
    dialog = page.get_by_role("dialog")
    for key, value in values.items():
        field = dialog.locator('[name="' + key + '"]')
        if field.evaluate("n => n.tagName") == "SELECT":
            if key == "employee":
                field.select_option(index=1)
            else:
                field.select_option(str(value))
        else:
            field.fill(str(value))
    dialog.locator('form button[type="submit"], form button.gold').last.click()
    expect(dialog).not_to_be_visible()


def login(context, name):
    page = context.new_page()
    page.goto(BASE + "/login/")
    page.get_by_placeholder("Demo username").fill(name + ".HMTP")
    page.get_by_placeholder("Demo password").fill("Demo123")
    page.keyboard.press("Enter")
    page.wait_for_url("**/erp/**")
    page.locator("main h1").first.wait_for()
    return page


def records(page):
    return page.evaluate("JSON.parse(localStorage.getItem('hmtp:commerce:1')).ops")


def payer_scope(accounts, manager):
    visit(accounts, "operations")
    control = accounts.get_by_label("Control", exact=True)
    expect(control).to_be_visible()
    evidence = control.locator('option[value="M01.01"]')
    expect(evidence).to_have_count(0)
    visit(manager, "subscription")
    button(manager, "Appoint Accounts").click()
    button(manager, "Confirm change").click()
    expect(evidence).to_have_count(1)
    control.select_option("M01.01")
    act(accounts, "New request", reference="HQ01", company="HMTP",
        owner="Fictional director", handoff="EXAMPLE-01", note="Test only")
    visit(manager, "operations/review")
    act(manager, "Review", decision="Approved", note="Fictional evidence verified")
    visit(manager, "subscription")
    button(manager, "Revoke payer").click()
    button(manager, "Confirm change").click()
    expect(evidence).to_have_count(0)
    expect(accounts.get_by_text("HQ01", exact=True)).to_have_count(0)


def variable_pay(accounts, manager):
    visit(accounts, "standards")
    workflow = accounts.get_by_label("Workflow", exact=True)
    workflow.select_option("M16.03")
    today = datetime.now(LOCAL).date()
    period = today.strftime("%Y-%m")
    act(accounts, "Create workpaper", reference="QA-PAY", employee="first",
        period=period, bonus=4900, arrears=500, recovery=300, already=0)
    act(accounts, "Submit workpaper", note="Demo period")
    visit(manager, "standards")
    manager.get_by_label("Workflow", exact=True).select_option("M16.03")
    act(manager, "Review workpaper", decision="Approved", note="Prepared scenario")
    accounts.reload()
    workflow.select_option("M16.03")
    act(accounts, "Request follow-up", reference="PAYR", task="Check itemized payslip",
        due=(today + timedelta(days=2)).isoformat(), epf="Include", etf="Exclude",
        note="Release to pay items")
    assert not any(row["kind"] == "payItem" and row["amount"] == 4900 for row in records(accounts))
    visit(manager, "operations/review")
    act(manager, "Review", decision="Approved", note="Confirmed release")
    data = records(manager)
    ref = next(row["id"] for row in data if row["kind"] == "control" and row["reference"] == "PAYR")
    items = [row for row in data if row["kind"] == "payItem" and row["note"].startswith(ref)]
    assert len(items) == 3 and all(row["period"] == period for row in items)
    assert {row["component"]: row["amount"] for row in items} == {
        "Bonus": 4900, "Arrears": 500, "Deduction": 300,
    }
    visit(accounts, "payroll")
    button(accounts, "Pay items").click()
    expect(accounts.get_by_text("Arrears", exact=True).first).to_be_visible()
    assert accounts.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")


with sync_playwright() as api:
    browser = api.chromium.launch(executable_path=os.environ.get("HMTP_CHROMIUM"))
    for width in [1280, 390]:
        context = browser.new_context(viewport={"width": width, "height": 875}, reduced_motion="reduce")
        try:
            errors = []
            context.on("page", lambda p: p.on("pageerror", lambda error: errors.append(str(error))))
            accounts, manager = login(context, "accounts"), login(context, "admin")
            payer_scope(accounts, manager)
            variable_pay(accounts, manager)
            assert not errors, errors
            print(width, "subscriber controls, payer revocation and payroll release passed")
        finally:
            context.close()
    browser.close()
