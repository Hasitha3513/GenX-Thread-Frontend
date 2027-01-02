"""A4 smoke checks for the built demo. Requires Chromium and Poppler's pdftotext."""
import json
import os
import re
import tempfile
from pathlib import Path
import subprocess
from playwright.sync_api import sync_playwright, expect

base = "http://127.0.0.1:" + str(int(os.environ.get("HMTP_TEST_PORT", "4590")))
output = Path(os.getenv("HMTP_PRINT_DIR") or tempfile.mkdtemp(prefix="hmtp-print-"))
output.mkdir(parents=True, exist_ok=True)


def render(page, title, action):
    page.evaluate("window.print = () => {window.printRequested = true}")
    page.get_by_role("button", name=action, exact=True).click()
    assert page.evaluate("window.printRequested")
    page.emulate_media(media="print")
    page.evaluate("document.fonts.ready")
    pdf = output / (title + ".pdf")
    page.pdf(path=pdf, format="A4", print_background=True)
    raw = subprocess.check_output(["pdftotext", "-layout", str(pdf), "-"], text=True)
    text = " ".join(raw.split())
    pages = [part for part in raw.split("\f") if part.strip()]
    if title == "long":
        assert len(pages) >= 2 and "Balance" in pages[-1] and "Sample document only" in pages[-1]
    else:
        assert len(pages) == 1
    for label in ("Print / PDF", "Print invoice", "Invoice JSON", "Dashboard", "View order", "Buy again"):
        assert label not in text, (title, label)
    print(title, raw.count("\f"), "pages")
    return text


def sale(browser, long):
    page = browser.new_page(reduced_motion="reduce")
    page.goto(base + "/store/")
    expect(page.locator(".store-hero")).to_be_visible()
    invoice = page.evaluate("""long => {
        sessionStorage.setItem('hmtp:session', 'customer')
        const key = 'hmtp:commerce:1', db = JSON.parse(localStorage.getItem(key))
        const doc = db.docs.find(d => d.party === 'customer' && d.type === 'Sale' &&
            d.status === 'Completed' && !d.returnCredit && d.paid === d.total &&
            !db.returns.some(r => r.doc === d.id) && d.lines.length === 1 && d.total === d.lines[0].price && !d.online)
        if (long) {
            doc.lines = Array.from({length:48}, (_,i) => ({...doc.lines[0], label:'Item-' +
                String(i+1).padStart(2,'0') + ' Sample commercial truck tyre 11R22.5', qty:1, price:1000}))
            doc.total = doc.paid = doc.bill.base = doc.bill.merchandise = doc.bill.grand = 48000
            localStorage.setItem(key, JSON.stringify(db))
        }
        return doc
    }""", long)
    page.goto(base + "/account/")
    ticket = page.locator(".order-ticket").filter(has_text=invoice["id"])
    ticket.get_by_role("button", name="View order", exact=True).click()
    expect(page.locator("dialog .paper")).to_be_visible()
    text = render(page, "long" if long else "sale", "Print / PDF")
    page.close()
    total = sum(line["price"] * line["qty"] for line in invoice["lines"])
    assert total == invoice["total"] == invoice["paid"]
    for label in ("Sales invoice", invoice["id"], f"Total Rs. {total:,}", f"Paid Rs. {total:,}",
                  "Balance Rs. 0", "HMTP demo · Sample document only"):
        assert label in text, label
    if long:
        assert re.findall(r"Item-(\d+)", text) == [f"{i:02}" for i in range(1, 49)]
    else:
        assert invoice["lines"][0]["label"] in text


with sync_playwright() as api:
    browser = api.chromium.launch(executable_path=os.getenv("HMTP_CHROMIUM"))
    sale(browser, False)
    sale(browser, True)
    page = browser.new_page(reduced_motion="reduce")
    page.add_init_script("sessionStorage.setItem('hmtp:session', 'admin')")
    page.goto(base + "/erp/#subscription")
    with page.expect_download() as download:
        page.get_by_role("button", name="Invoice JSON", exact=True).click()
    data = json.loads(download.value.path().read_text())
    billing = render(page, "billing", "Print invoice")
    assert page.locator(".gx-invoice h2").inner_text() in billing
    for label, key in (("Invoice total", "totalMinor"), ("Payments applied", "appliedMinor"),
                       ("Outstanding", "outstandingMinor")):
        assert f"{label} LKR {data[key] / 100:,.2f}" in billing, label
    browser.close()
    print("A4 invoice checks passed", output)
