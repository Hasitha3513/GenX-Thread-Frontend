"""Exercise new ERP Standard controls in disposable desktop and mobile browsers."""
import os
from playwright.sync_api import sync_playwright, expect

BASE = 'http://127.0.0.1:' + os.environ.get('HMTP_TEST_PORT', '4589')
KEY = 'hmtp:commerce:1'

def exercise(browser, width):
    context = browser.new_context(viewport={'width': width, 'height': 850}, reduced_motion='reduce')
    errors = []
    context.on('page', lambda p: p.on('pageerror', lambda e: errors.append(str(e))))

    def visit(role, route):
        page = context.new_page()
        page.goto(BASE + '/store/')
        page.evaluate("id => sessionStorage.setItem('hmtp:session', id)", role)
        page.goto(BASE + '/erp/#' + route)
        page.wait_for_selector('h1')
        return page

    def button(page, name):
        return page.get_by_role('button', name=name, exact=True).first

    def act(page, name, values):
        button(page, name).click()
        dialog = page.get_by_role('dialog')
        expect(dialog).to_be_visible()
        for key, value in values.items():
            f = dialog.locator('[name="' + key + '"]')
            if f.evaluate('(el)=>el.tagName') == 'SELECT':
                f.select_option(value)
            else:
                f.fill(value)
        button(dialog, name).click()
        expect(dialog).not_to_be_visible()

    def read(page, expr):
        return page.evaluate("()=>{const db=JSON.parse(localStorage.getItem('" + KEY + "'));return " + expr + "}")

    try:
        admin = visit('admin','shared')
        button(admin,'Module entitlements').click()
        act(admin,'Set module entitlement', {'module':'route-planning','state':'Disabled','note':'QA branch policy'})
        expect(admin.get_by_role('row').filter(has_text='Route planning').filter(has_text='Disabled').first).to_be_visible()
        admin.goto(BASE+'/erp/#routes')
        expect(admin.get_by_role('heading', name='Route planning',exact=True)).to_have_count(0)
        admin.goto(BASE+'/erp/#shared')
        button(admin,'Module entitlements').click()
        act(admin,'Set module entitlement', {'module':'route-planning','state':'Enabled','note':'QA restoration'})

        stock = visit('stock','sourcing')
        button(stock,'Purchase requisitions').click()
        act(stock,'Submit purchase requisition', {'qty':'3','estimate':'600','centre':'Operations','note':'QA restock'})
        req = read(stock,"db.ops.find(r=>r.kind==='requisition')")
        assert req and req['status']=='Pending', req
        accounts = visit('accounts','sourcing')
        button(accounts,'Purchase requisitions').click()
        act(accounts,'Review purchase requisition', {'decision':'Approved','note':'QA independent review'})
        stock.reload()
        button(stock,'Purchase requisitions').click()
        act(stock,'Convert purchase requisition', {'qty':'2','price':'600'})
        result = read(stock, "db.ops.find(r=>r.kind==='requisition')")
        assert result['converted']==2 and len(result['orders'])==1, result
        po = read(stock, "db.docs.find(d=>d.source==='"+req['id']+"')")
        assert po['matching']=='Strict' and po['lines'][0]['qty']==2, po
        button(stock,'Warehouse bins').click()
        act(stock,'Propose warehouse bin',{'code':'QA-BIN','zone':'QA Zone','capacity':'200','purpose':'Storage','note':'QA layout'})
        admin.goto(BASE+'/erp/#sourcing')
        button(admin,'Warehouse bins').click()
        act(admin,'Review warehouse bin',{'decision':'Approved','note':'QA independent capacity review'})
        assert read(admin,"db.ops.find(r=>r.kind==='warehouseBin' && r.code==='QA-BIN').status")=='Approved'
        accounts.goto(BASE+'/erp/#shared')
        button(accounts,'Privacy requests').click()
        act(accounts,'Open privacy request',{'request':'Access summary','verification':'Synthetic identity review reference'})
        admin.goto(BASE+'/erp/#shared')
        button(admin,'Privacy requests').click()
        act(admin,'Review privacy request',{'decision':'Approve','note':'QA independent scope review'})
        button(admin,'View approved summary').click()
        expect(admin.get_by_role('dialog')).to_be_visible()
        expect(admin.get_by_role('dialog')).to_contain_text('records')
        admin.keyboard.press('Escape')
        assert stock.evaluate('document.documentElement.scrollWidth <= innerWidth+1')
        assert admin.evaluate('document.documentElement.scrollWidth <= innerWidth+1')
        assert not errors, errors
        print(width, 'entitlement, requisition, strict PO, warehouse bin approval and redacted privacy review passed')
    finally:
        context.close()

with sync_playwright() as api:
    browser = api.chromium.launch(executable_path=os.environ.get('HMTP_CHROMIUM'))
    for width in [1280, 390]:
        exercise(browser, width)
    browser.close()
