"""Exercise the tenant billing UI in two isolated tab sessions. No live payment calls."""
import json
import os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

BASE = "http://127.0.0.1:" + str(int(os.environ.get("HMTP_TEST_PORT", "4589")))
KEY = "genx:tread:HMTP:G1:subscription:1"
AXE = Path("node_modules/axe-core/axe.min.js").read_text()


def journey(browser, width):
    context = browser.new_context(viewport={"width": width, "height": 880}, reduced_motion="reduce")
    errors = []

    def login(name):
        page = context.new_page()
        page.set_default_timeout(15000)
        page.on("pageerror", lambda err: errors.append(str(err)))
        page.goto(BASE + "/erp/#subscription")
        page.wait_for_url("**/login/?next=subscription")
        user = page.get_by_placeholder("Demo username")
        user.fill(name + ".OTHER")
        page.get_by_placeholder("Demo password").fill("Demo123")
        page.keyboard.press("Enter")
        expect(page.locator("#login-error")).to_contain_text("company code")
        user.fill(name + ".HMTP")
        page.keyboard.press("Enter")
        page.wait_for_url("**/erp/**")
        return page

    def click(page, label):
        page.get_by_role("button", name=label, exact=True).click()

    def check(page):
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
        page.add_script_tag(content=AXE)
        issues = page.evaluate("""async () => (await axe.run(document.querySelector('.gx-billing'), {
          runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}
        })).violations.map(v=>[v.id,v.nodes.map(n=>n.target)])""")
        assert not issues, issues
        if os.getenv("HMTP_SCREENSHOTS"):
            page.screenshot(path=os.path.join(os.environ["HMTP_SCREENSHOTS"], f"billing-{width}.png"))

    try:
        manager = login("admin")
        expect(manager.locator(".gx-invoice")).to_be_visible()
        expect(manager.get_by_text("Review payment", exact=True)).to_have_count(0)
        payer = login("accounts")
        expect(payer.get_by_role("heading", name="Dashboard", exact=True)).to_be_visible()
        expect(payer.locator('a[href="#subscription"]')).to_have_count(0)
        click(manager, "Appoint Accounts")
        click(manager, "Confirm change")
        expect(payer.locator(".gx-invoice")).to_be_visible()
        check(payer)
        payer.get_by_label("Amount in LKR").fill("2000")
        payer.get_by_label("Demo outcome").select_option("timeout")
        click(payer, "Review payment")
        click(payer, "Confirm change")
        expect(manager.locator(".gx-invoice")).to_contain_text("Payment check pending")
        with payer.expect_download() as download:
            click(payer, "Invoice JSON")
        exported = json.loads(download.value.path().read_text())
        assert exported["collectionBlock"] == "UNKNOWN_ATTEMPT" and exported["availableMinor"] == 0
        assert exported["exposureMinor"] == 200000 and "payments" not in exported
        if os.getenv("HMTP_SCREENSHOTS"):
            download.value.save_as(Path(os.environ["HMTP_SCREENSHOTS"]) / f"invoice-{width}.json")
        payer.reload()
        expect(payer.get_by_text("Review payment", exact=True)).to_have_count(0)
        click(payer, "Simulate success")
        click(payer, "Confirm change")
        expect(manager.locator(".gx-invoice")).to_contain_text("3,000.00")
        payer.get_by_label("Amount in LKR").fill("3000")
        click(payer, "Review payment")
        click(payer, "Confirm change")
        expect(manager.locator(".gx-invoice")).to_contain_text("Paid")
        payer.get_by_role("button", name="Add reports", exact=False).click()
        click(payer, "Confirm change")
        expect(manager.locator(".gx-billing")).to_contain_text("Reports on")
        click(manager, "Revoke payer")
        click(manager, "Confirm change")
        expect(payer.locator(".gx-billing")).to_have_count(0)
        expect(payer.locator('a[href="#subscription"]')).to_have_count(0)
        sales = login("sales")
        expect(sales.get_by_role("heading", name="Dashboard", exact=True)).to_be_visible()
        sales.goto(BASE + "/erp/#subscription")
        expect(sales.locator(".gx-billing")).to_have_count(0)
        assert manager.evaluate("key=>JSON.parse(localStorage.getItem(key)).revision", KEY) == 6
        assert not errors, errors
        print(width, "company login, delegation, two-tab payment recovery, revocation and responsive checks passed")
    finally:
        context.close()


with sync_playwright() as api:
    browser = api.chromium.launch(executable_path=os.environ.get("HMTP_CHROMIUM"))
    for size in [1280, 390]:
        journey(browser, size)
    browser.close()
