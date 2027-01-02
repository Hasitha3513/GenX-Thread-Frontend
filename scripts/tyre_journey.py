"""Category → inventory → receipt → shop availability, only in fresh local browser profiles."""
import os
from playwright.sync_api import sync_playwright, expect

base = "http://127.0.0.1:" + str(int(os.environ.get("HMTP_TEST_PORT", "4589")))
expect.set_options(timeout=5000)

def button(page, name):
    return page.get_by_role("button", name=name, exact=True)

def tyre_journey(browser, width):
    ctx = browser.new_context(viewport={"width": width, "height": 880}, reduced_motion="reduce")
    ctx.set_default_timeout(5500)
    errors = []
    ctx.on("page", lambda p: p.on("pageerror", lambda err: errors.append(str(err))))
    p = ctx.new_page()
    modal = p.locator('dialog')
    def fill(**fields):
        for name, value in fields.items():
            modal.locator(f'[name="{name}"]').fill(value)
    def choose(**fields):
        for name, value in fields.items():
            modal.locator(f'select[name="{name}"]').select_option(label=value)
    def submit(text):
        button(modal, text).click()
        expect(modal).not_to_be_visible()
    def check_width():
        assert p.evaluate('document.documentElement.scrollWidth <= innerWidth+1'), p.url
    try:
        p.goto(base + '/login/')
        p.evaluate("sessionStorage.setItem('hmtp:session','admin')")
        p.goto(base + '/erp/#tyre-categories')
        button(p, 'New category').click()
        fill(name='Winter range')
        submit('Save category')
        expect(p.locator('.tyre-tree')).to_contain_text('Winter range')
        check_width()
        p.goto(base + '/erp/#inventory')
        button(p, 'Add tyre').click()
        fill(brand='TestCo', name='Snow Demo', size='190/60R15', cost='6000', price='8000')
        choose(category='Cars', tyreGroup='Winter range', season='Winter', tread='Rib-Lug')
        fill(features='Demonstration only', depth='12.5', specSource='Example sheet')
        submit('Add tyre')
        p.goto(base + '/erp/#batches')
        button(p, 'Receive batch').click()
        modal.locator('[aria-label="Tyre category"]').select_option(label='Winter range')
        expect(modal.locator('select[name=id] option')).to_have_count(2)
        modal.locator('select[name=id]').select_option(index=1)
        fill(qty='4', dot='1225', note='Intake', bin='W01', code='QA-WINTER')
        submit('Receive batch')
        check_width()
        customer = ctx.new_page()
        customer.goto(base + '/store/')
        button(customer, 'Seasonal tyres').click()
        customer.locator('.tread-option').filter(has_text='Winter').click()
        button(customer,'Snow Demo').click()
        expect(customer.locator('dialog .tyre-specs')).to_contain_text('12.5')
        zoom = customer.locator('dialog .tyre-zoom')
        expect(zoom).to_have_accessible_name('Zoom tyre photo')
        zoom.click()
        expect(zoom).to_have_accessible_name('Zoom out')
        expect(zoom).to_have_attribute('aria-pressed', 'true')
        zoom.press('ArrowRight')
        zoom.click()
        expect(zoom).to_have_attribute('aria-pressed', 'false')
        expect(zoom).to_have_accessible_name('Zoom tyre photo')
        expect(customer.locator('dialog')).to_contain_text('4 available')
        button(customer.locator('dialog'), 'Add to cart').click()
        for action, text in [('Hold batch', 'Out of stock'), ('Release hold', '4 available')]:
            button(p,'QA-WINTER').click()
            button(modal, action).click()
            fill(note='Quality review')
            submit('Review batch')
            customer.reload()
            customer.locator('.tread-option strong').get_by_text('Rib-Lug',exact=True).click()
            button(customer,'Snow Demo').click()
            expect(customer.locator('dialog')).to_contain_text(text)
        assert not errors, errors
        print('PASS tyre categories, features, receipt, seasonal store, cart, hold and release at', width)
    except Exception:
        for page in ctx.pages:
            print(page.url, page.locator('body').inner_text()[-290:], errors)
        raise
    finally:
        ctx.close()

with sync_playwright() as api:
    browser=api.chromium.launch(executable_path=os.environ.get("HMTP_CHROMIUM"))
    for width in [1280,390]:
        tyre_journey(browser,width)
    browser.close()
