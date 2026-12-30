"""Check direct links, keyboard login, accessible dialogs and shared table interactions."""
from pathlib import Path
import os
from playwright.sync_api import sync_playwright, expect

BASE = 'http://127.0.0.1:' + str(int(os.environ.get('HMTP_TEST_PORT','4589')))
AXE = Path('node_modules/axe-core/axe.min.js').read_text()

def exercise(browser, width):
    c = browser.new_context(viewport={'width':width,'height':850}, reduced_motion='reduce')
    page = c.new_page()
    page.set_default_timeout(8500)
    errors = []
    page.on('pageerror',lambda error: errors.append(str(error)))

    def audit(where):
        page.add_script_tag(content=AXE)
        issues=page.evaluate("""async()=> (await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}})).violations.map(i=>[i.id,i.impact,i.nodes.slice(0,3).map(n=>n.target)])""")
        print(width,where,'axe',issues)
        assert not issues, issues
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth+1'), page.evaluate("""[...document.querySelectorAll('*')].filter(x=>x.getBoundingClientRect().right>innerWidth+1).slice(0,6).map(x=>[x.tagName,x.className,x.getBoundingClientRect().right])""")

    def button(name):
        return page.get_by_role('button',name=name,exact=True).first

    try:
        page.goto(BASE+'/erp/#settings/access')
        page.wait_for_url('**/login/?next=access')
        page.get_by_placeholder('Demo username').wait_for()
        await_font = page.evaluate('document.fonts.ready.then(()=>true)')
        assert await_font
        audit('sign in')
        page.get_by_placeholder('Demo username').fill('admin.HMTP')
        page.get_by_placeholder('Demo password').fill('Demo123')
        page.keyboard.press('Enter')
        page.wait_for_url('**/erp/#settings/access')
        button('Create ERP account').wait_for()
        audit('staff access')
        button('Create ERP account').focus()
        page.keyboard.press('Enter')
        expect(page.get_by_role('dialog',name='Create ERP account')).to_be_visible()
        page.keyboard.press('Escape')
        expect(page.get_by_role('dialog')).not_to_be_visible()
        expect(button('Create ERP account')).to_be_focused()
        page.goto(BASE+'/erp/#payroll')
        button('Employees').click()
        grid=page.locator('.records').first
        grid.get_by_role('button',name='View',exact=True).click()
        grid.get_by_label('Sort by').select_option(label='Employee')
        expect(grid.locator('tbody tr').first).to_contain_text('Amaya')
        grid.get_by_role('button',name='Ascending').click()
        grid.get_by_role('checkbox',name='Site',exact=True).uncheck()
        expect(grid.locator('td[data-field="Site"]')).to_have_count(0)
        grid.get_by_role('button',name='Select rows').click()
        grid.locator('.grid-select').first.check()
        with page.expect_download() as event:
            grid.get_by_role('button',name='CSV (1)',exact=True).click()
        assert len(event.value.path().read_text().splitlines())==2
        grid.get_by_role('button',name='Reset view').click()
        expect(grid.locator('td[data-field="Site"]')).to_have_count(8)
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth+1'), page.evaluate("""[...document.querySelectorAll('*')].filter(x=>x.getBoundingClientRect().right>innerWidth+1).slice(0,6).map(x=>[x.tagName,x.className,x.getBoundingClientRect().right])""")
        assert not errors, errors
        print(width,'protected deep link, keyboard, sort, column visibility and selected CSV passed')
    except Exception:
        print('Last view',page.url,page.locator('body').inner_text()[:340],errors)
        raise
    finally:
        c.close()

with sync_playwright() as api:
    b=api.chromium.launch(executable_path=os.environ.get('HMTP_CHROMIUM'))
    for w in [1280,390]:
        exercise(b,w)
    b.close()
