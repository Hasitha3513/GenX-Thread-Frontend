"""Local production-build samples only. No user data or telemetry leaves the browser."""
import math
import os
import re
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

base = "http://127.0.0.1:" + os.environ["HMTP_TEST_PORT"]
vitals = Path("node_modules/web-vitals/dist/web-vitals.iife.js").read_text() + """
window.samples = {}
for (const name of ['LCP', 'INP', 'CLS']) {
  webVitals['on' + name](metric => { samples[name] = metric.value },
    {reportAllChanges: true, durationThreshold: 16})
}
"""


def sample(browser, width, route):
    page = browser.new_page(viewport={"width": width, "height": 850})
    try:
        page.add_init_script(vitals)
        page.goto(base + route)
        page.wait_for_function("samples.LCP > 0 && 'CLS' in samples", timeout=10000)
        page.evaluate("document.fonts.ready")
        if route == "/":
            page.get_by_role("button", name="Watch film").click()
            expect(page.locator(".film-theatre video")).to_be_visible()
        else:
            page.get_by_role("button", name="Sign in", exact=True).click()
            expect(page.get_by_placeholder("Demo username")).to_have_attribute("aria-invalid", "true")
        page.wait_for_function("'INP' in samples", timeout=10000)
        page.wait_for_timeout(600)  # Include the layout immediately after the interaction.
        return page.evaluate("samples")
    finally:
        page.close()


def entries(browser, width):
    page = browser.new_page(viewport={"width": width, "height": 850}, reduced_motion="reduce")
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    try:
        for route, selector in [("/", ".hero-heading"), ("/store/", ".store-hero"),
                                ("/login/", "#login-error"), ("/erp/", ".erp-top"),
                                ("/account/", ".order-ticket, h1")]:
            if route in ("/erp/", "/account/"):
                role = "admin" if route == "/erp/" else "customer"
                page.evaluate("id => sessionStorage.setItem('hmtp:session', id)", role)
            response = page.goto(base + route)
            assert response.ok, route
            page.locator(selector).first.wait_for(state="attached")
            page.evaluate("document.fonts.ready")
            assert page.url.startswith(base + route), page.url
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"), route
        assert not errors, errors
        print(width, "five built entry points passed")
    finally:
        page.close()


def media(browser, width):
    page = browser.new_page(viewport={"width": width, "height": 850}, reduced_motion="reduce")
    try:
        requests = set()
        page.on("request", lambda request: requests.add(request.url))
        page.goto(base + "/#world")
        page.wait_for_function("document.querySelector('.lab').getBoundingClientRect().top < 120")
        page.wait_for_timeout(800)
        frames = {url for url in requests if "/spin/" in url}
        assert frames <= {base + "/spin/0.webp"}, frames
        assert not any(".mp4" in url for url in requests)
        page.get_by_role("button", name="Interactive 3D tyre guide").click()
        slider = page.get_by_role("slider", name="Rotate wheel with arrow keys")
        expect(slider.locator("img")).to_have_attribute("src", re.compile(r"/spin/14\.webp$"))
        slider.press("Home")
        slider.press("ArrowRight")
        expect(slider).to_have_attribute("aria-valuenow", "8")
        expect(slider.locator("img")).to_have_attribute("src", re.compile(r"/spin/2\.webp$"))
        page.get_by_role("button", name="Exploded view").click()
        expect(page.get_by_role("button", name="Inspect hub")).to_be_visible()
        if width > 740:
            page.add_init_script("Object.defineProperty(navigator,'connection',{value:{saveData:true}})")
        page.goto(base + "/login/")
        page.goto(base + "/")
        page.get_by_role("button", name="Watch film").click()
        expect(page.locator(".film-theatre video")).to_have_attribute("src", "/films/small/work-0.mp4")
        print(width, "media checks passed, spin files before guide", len(frames))
    finally:
        page.close()


with sync_playwright() as api:
    browser = api.chromium.launch(executable_path=os.getenv("HMTP_CHROMIUM"))
    print("Chromium", browser.version, "local lab, unthrottled, fresh contexts")
    for width in (320, 360, 768, 1280, 1920):
        entries(browser, width)
    for width in (390, 1280):
        media(browser, width)
        for route in ("/", "/login/"):
            runs = [sample(browser, width, route) for _ in range(5)]
            print(width, route, "samples", runs)
            rank = math.ceil(len(runs) * 0.75) - 1
            print(width, route, "lab p75", {
                key: sorted(run[key] for run in runs)[rank] for key in ("LCP", "INP", "CLS")
            })
    browser.close()
