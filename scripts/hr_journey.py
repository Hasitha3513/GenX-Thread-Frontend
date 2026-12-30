"""Isolated HR payroll and employee self service. Uses fictitious sample data only."""
import os
from playwright.sync_api import sync_playwright, expect

base = "http://127.0.0.1:" + str(int(os.environ.get("HMTP_TEST_PORT", "4589")))


def exercise(browser, width):
    context = browser.new_context(viewport={"width":width, "height":860}, reduced_motion="reduce")
    p = context.new_page()
    p.set_default_timeout(6500)
    errors = []
    p.on("pageerror",lambda error: errors.append(str(error)))
    d = p.locator("dialog")

    def go(path):
        p.goto(base + path, wait_until="domcontentloaded")

    def button(page, text):
        return page.get_by_role('button',name=text,exact=True)

    def click(text):
        button(p,text).first.click()

    def fill(**fields):
        for k,v in fields.items():
            d.locator('[name='+k+']').fill(str(v))

    def submit(name):
        button(d,name).click()
        expect(d).not_to_be_visible()

    def check_width():
        assert p.evaluate("document.documentElement.scrollWidth <= innerWidth+1"), p.url

    def login(who):
        if p.url.startswith(base):
            p.evaluate("sessionStorage.removeItem('hmtp:session')")
        go('/login/')
        p.get_by_placeholder('Demo username').fill(who + '.HMTP')
        p.get_by_placeholder('Demo password').fill('Demo123')
        click('Sign in')
        p.wait_for_url('**/erp/**')
        p.locator('main h1').first.wait_for()
        go('/erp/#payroll')
        expect(p.get_by_text('HR & payroll',exact=True).last).to_be_visible()

    try:
        login('admin')
        expect(button(p,'Create sample team')).to_have_count(0)
        click('HR files')
        click('Enable self service')
        fill(login='worker')
        submit('Enable self service')
        login('hr')
        check_width()
        click('Employees')
        expect(p.get_by_text('Kavi · Demo',exact=False).first).to_be_visible()
        check_width()
        click('Attendance')
        click('Mark attendance')
        check_width()
        click('Cancel')
        click('Pay items')
        click('Add pay item')
        fill(amount=5900,note='Holiday')
        submit('Add pay item')
        login('accounts')
        click('Payroll')
        click('Prepare payroll')
        click('Select all payable staff')
        d.locator('[name=confirm]').check()
        fill(note='Reviewed')
        submit('Prepare selected')
        login('admin')
        click('Payroll')
        check_width()
        click('Review payroll run')
        fill(note='Approved')
        submit('Review payroll run')
        click('Record salary batch')
        fill(reference='Demo Batch 01')
        submit('Record salary batch')
        click('View slip')
        check_width()
        expect(d).to_contain_text('Paid')
        click('Close dialog')
        click('Contributions')
        check_width()
        click('Record remittance')
        fill(reference='DEMO-EPF',note='Test')
        submit('Record remittance')
        p.evaluate("sessionStorage.removeItem('hmtp:session')")
        go('/login/')
        p.get_by_placeholder('Demo username').fill('staff-worker.HMTP')
        p.get_by_placeholder('Demo password').fill('Demo123')
        click('Sign in')
        p.wait_for_url('**/erp/**')
        expect(p.get_by_text("My employment",exact=True)).to_be_visible()
        check_width()
        expect(p.get_by_text('View payslip',exact=False)).to_have_count(1)
        assert 'Nila' not in p.locator('main').inner_text() and 'Sam · Demo' not in p.locator('main').inner_text()
        p.get_by_text('View payslip',exact=False).first.click()
        expect(d).to_contain_text('Paid')
        expect(d).to_contain_text('5,900')
        check_width()
        click('Close dialog')
        click('Request staff leave')
        future = str(int(p.locator('input[type=month]').input_value()[:4])+1)+'-02-03'
        fill(start=future,end=future,note='Travel')
        submit('Request staff leave')
        check_width()
        expect(p.get_by_text('Pending',exact=True).first).to_be_visible()
        login('admin')
        click('Leave')
        click('Review staff leave')
        submit('Review staff leave')
        expect(p.get_by_role('button',name='Review staff leave')).to_have_count(0)
        assert not errors,errors
        print(width,'HR, attendance, payroll, payslips, contributions and self service passed')
    except Exception:
        print(p.url,p.locator('body').inner_text()[-300:],errors)
        raise
    finally:
        context.close()


with sync_playwright() as api:
    browser = api.chromium.launch(executable_path=os.environ.get('HMTP_CHROMIUM'))
    for width in [1280,390]:
        exercise(browser,width)
    browser.close()
