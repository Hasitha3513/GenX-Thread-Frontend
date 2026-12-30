"""Two-tab regression for named, HR-linked access. No real credentials or employee data."""
import os
from playwright.sync_api import sync_playwright, expect

base = 'http://127.0.0.1:' + str(int(os.environ.get('HMTP_TEST_PORT','4589')))


def exercise(browser, width):
    c = browser.new_context(viewport={'width':width,'height':840},reduced_motion='reduce')
    c.set_default_timeout(8000)
    manager, staff = c.new_page(), c.new_page()
    errors = []
    for page in [manager,staff]:
        page.on('pageerror',lambda err: errors.append(str(err)))

    def login(page, name):
        page.goto(base+'/login/')
        page.get_by_placeholder('Demo username').fill(name+'.HMTP')
        page.get_by_placeholder('Demo password').fill('Demo123')
        page.get_by_role('button',name='Sign in',exact=True).click()

    def click(name):
        manager.get_by_role('button',name=name,exact=True).first.click()

    def fit():
        assert manager.evaluate('document.documentElement.scrollWidth <= innerWidth+1')
        if dialog.is_visible():
            assert dialog.evaluate('d=>d.scrollWidth <= d.clientWidth+1')

    dialog=manager.locator('dialog')
    field=lambda key: dialog.locator('[name='+key+']')

    def save(label):
        field('note').fill('Demo assignment')
        dialog.get_by_role('button',name=label,exact=True).click()
        expect(dialog).not_to_be_visible()

    try:
        login(manager,'admin')
        manager.wait_for_url('**/erp/**')
        manager.goto(base+'/erp/#settings')
        manager.get_by_role('link',name='Users & access').click()
        expect(manager.get_by_text('No named accounts yet')).to_be_visible()
        fit()
        click('HR directory')
        expect(manager.locator('.ua-row')).to_have_count(8)
        fit()
        click('Grant access')
        expect(dialog).to_contain_text('Kavi')
        field('login').fill('test-hr')
        field('role').select_option('HR')
        field('lock-department').check()
        field('lock-site').check()
        field('start').fill('08:00')
        field('end').fill('17:00')
        dialog.get_by_label('Test time',exact=False).fill('17:30')
        expect(dialog.locator('.ua-preview')).to_contain_text('Outside hours')
        field('start').fill('')
        field('end').fill('')
        fit()
        save('Create account')
        click('Accounts')
        expect(manager.locator('.ua-row')).to_contain_text('staff-test-hr')
        fit()
        login(staff,'staff-test-hr')
        expect(staff.get_by_text('HR & payroll',exact=True)).to_be_visible()
        click('Edit ABAC')
        field('mode').select_option('Read and write')
        dialog.locator('summary').click()
        dialog.get_by_role('checkbox',name='Create vacancy',exact=True).uncheck()
        fit()
        save('Save permissions')
        expect(staff.get_by_text('Workspace access changed')).to_be_visible()
        login(staff,'staff-test-hr')
        staff.get_by_role('button',name='Recruitment',exact=True).click()
        expect(staff.get_by_role('button',name='Create vacancy',exact=True)).to_be_disabled()
        click('Edit ABAC')
        field('state').select_option('Disabled')
        save('Save permissions')
        expect(staff.get_by_text('Workspace access changed')).to_be_visible()
        login(staff,'staff-test-hr')
        expect(staff.get_by_text('Check your staff username',exact=False)).to_be_visible()
        click('History')
        expect(manager.get_by_text('Demo assignment',exact=True).first).to_be_visible()
        fit()
        assert not errors,errors
        print(width,'HR directory, ABAC preview, access changes, cross-tab revocation and history passed')
    except Exception:
        print(manager.url,manager.locator('body').inner_text()[-450:],staff.url,errors)
        raise
    finally:
        c.close()


with sync_playwright() as api:
    browser=api.chromium.launch(executable_path=os.environ.get('HMTP_CHROMIUM'))
    for width in [1280,390]:
        exercise(browser,width)
    browser.close()
