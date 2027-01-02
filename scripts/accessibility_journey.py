"""Exercise keyboard navigation, touch sizes and localized store controls."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

base = "http://127.0.0.1:" + str(int(os.environ.get("HMTP_TEST_PORT", "4589")))
axe = Path("node_modules/axe-core/axe.min.js").read_text()


def check(page, targets, scan=False):
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth+1"), page.url
    small = page.locator(targets).evaluate_all("""els => els.filter(e => e.offsetWidth &&
        (e.offsetWidth < 44 || e.offsetHeight < 44)).map(e => [e.className,e.offsetWidth,e.offsetHeight])""")
    assert not small, small
    if scan:
        page.add_script_tag(content=axe)
        issues = page.evaluate("""async () => (await axe.run(document, {runOnly: {type:'tag',
          values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}})).violations.map(v =>
          [v.id,v.nodes.slice(0,2).map(n=>n.target)])""")
        assert not issues, issues


def hit_area(target):
    target.focus()
    expect(target).to_be_focused()
    missed = target.evaluate("""async e => {
        e.scrollIntoView({block:'center', inline:'center', behavior:'instant'})
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
        const r = e.getBoundingClientRect()
        return [[0,0],[0,21],[0,-21],[21,0],[-21,0]].filter(([dx,dy]) =>
            !e.contains(document.elementFromPoint(r.x+r.width/2+dx,r.y+r.height/2+dy)))
    }""")
    assert not missed, (target, missed)


def mobile_controls(browser, width, lang, previous, status, view, close):
    # Release the media-heavy homepage between independent viewport and language cases.
    page = browser.new_page(viewport={"width": width, "height": 800}, reduced_motion="reduce")
    page.set_default_timeout(8000)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.add_init_script(f"""
        localStorage.setItem('hmtp:lang', '{lang}')
        sessionStorage.setItem('hmtp:session', 'customer')
    """)
    page.goto(base + "/")
    prev = page.get_by_role("button", name=previous, exact=True)
    expect(prev).to_be_visible()
    check(page, ".transport button, .deck .play-toggle, .film-strip .tile, .stepper button, .fit-options button")
    hit_area(prev)
    prev.click()
    tiles = page.locator(".film-strip .tile")
    expect(tiles.last).to_have_attribute("aria-pressed", "true")
    tiles.last.press("ArrowRight")
    expect(tiles.first).to_be_focused()
    expect(tiles.first).to_have_attribute("aria-pressed", "true")
    hit_area(tiles.first)
    hit_area(page.locator(".deck .play-toggle"))

    page.goto(base + "/store/")
    tabs = page.locator(".tread-nav > div button")
    expect(tabs.first).to_be_visible()
    check(page, ".tread-nav button, .product h3 button, .panel > summary")
    hit_area(page.locator(".product h3 button").first)
    hit_area(tabs.first)
    hit_area(tabs.last)
    tabs.last.click()
    expect(tabs.last).to_have_attribute("aria-pressed", "true")

    page.goto(base + "/account/")
    select = page.get_by_role("combobox", name=status, exact=True)
    select.select_option("Completed", timeout=15000)
    expect(select).to_have_value("Completed")
    order = page.get_by_role("button", name=view, exact=True).first
    expect(order).to_be_visible()
    check(page, ".order-ticket .btn, .order-ticket summary, .panel > summary")
    hit_area(order)
    order.press("Enter")
    dialog = page.locator("dialog[open]")
    expect(dialog.get_by_role("button", name=close, exact=True)).to_be_visible()
    page.keyboard.press("Escape")
    expect(dialog).to_have_count(0)
    expect(order).to_be_focused()
    assert not errors, errors
    page.close()
    print("Mobile hit areas, keyboard and order dialog passed", width, lang)


def exercise(browser):
    page = browser.new_page(viewport={"width": 320, "height": 740}, reduced_motion="reduce")
    page.set_default_timeout(8000)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto(base + "/")
    menu = page.locator('button[aria-controls="catalogue-navigation"]')
    menu.focus()
    page.keyboard.press("Enter")
    expect(page.locator("#catalogue-navigation button").first).to_be_focused()
    page.keyboard.press("Escape")
    expect(menu).to_be_focused()
    check(page, ".head .header-tools > *")
    print("Public menu passed")

    page.evaluate("sessionStorage.setItem('hmtp:session','customer')")
    for lang, filters, cart in [("en","Filters","Cart"),("si","පෙරහන්","කරත්තය"),("ta","வடிகட்டிகள்","கூடை")]:
        page.evaluate("lang=>localStorage.setItem('hmtp:lang',lang)", lang)
        page.goto(base + "/store/")
        trigger = page.get_by_role("button", name=filters, exact=True)
        trigger.focus()
        page.keyboard.press("Enter")
        heading = page.locator("#filter-title")
        expect(heading).to_be_focused()
        expect(trigger).to_have_attribute("aria-expanded", "true")
        page.keyboard.press("Tab")
        expect(page.locator(".filters button").first).to_be_focused()
        page.keyboard.press("Escape")
        expect(trigger).to_be_focused()
        expect(trigger).to_have_attribute("aria-expanded", "false")
        trigger.click()
        page.locator(".filters .filter-button").click()
        expect(trigger).to_be_focused()
        expect(page.locator('a[href="/store/#cart"]')).to_have_accessible_name(cart + ", 0 " + {"en":"items","si":"අයිතම","ta":"பொருட்கள்"}[lang])
        check(page, ".actions > *, .product .save, .filter-button", lang == "en")
        print("Store filters, cart and touch sizes passed", lang)

    for width in (320, 390):
        mobile_controls(browser, width, "en", "Previous slide", "Order status", "View order", "Close dialog")
        mobile_controls(browser, width, "si", "පෙර දසුන", "ඇණවුමේ තත්ත්වය", "ඇණවුම බලන්න", "සංවාද කොටුව වසන්න")
        mobile_controls(browser, width, "ta", "முந்தைய காட்சி", "ஆர்டர் நிலை", "ஆர்டரைப் பார்", "உரையாடலை மூடு")

    page.evaluate("localStorage.removeItem('hmtp:lang');sessionStorage.setItem('hmtp:session','admin')")
    page.goto(base + "/erp/")
    opener = page.get_by_role("button", name="Open navigation")
    opener.focus()
    page.keyboard.press("Enter")
    drawer = page.locator("#erp-navigation")
    expect(drawer.get_by_role("button", name="Close navigation")).to_be_focused()
    check(page, ".rail nav a, .rail .mobile", True)
    page.keyboard.press("Control+k")
    expect(page.locator("dialog[open]")).to_have_count(0)
    drawer.locator("a").first.focus()
    page.keyboard.press("Shift+Tab")
    expect(drawer.locator("button").last).to_be_focused()
    page.keyboard.press("Tab")
    expect(drawer.locator("a").first).to_be_focused()
    page.keyboard.press("Escape")
    expect(opener).to_be_focused()
    check(page, ".erp-top button, .erp-top a")
    opener.click()
    page.set_viewport_size({"width":1280,"height":640})
    expect(page.locator(".workspace")).not_to_have_attribute("inert", "")
    skip = page.get_by_text("Skip to workspace")
    skip.focus()
    page.keyboard.press("Enter")
    expect(page.locator("main")).to_be_focused()
    page.keyboard.press("Control+k")
    expect(page.locator("dialog[open]")).to_be_visible()
    page.keyboard.press("Escape")
    assert not errors, errors
    print("Workspace drawer, keyboard containment, resize and skip link passed")
    page.close()


with sync_playwright() as api:
    browser = api.chromium.launch(executable_path=os.environ.get("HMTP_CHROMIUM"))
    exercise(browser)
    browser.close()
