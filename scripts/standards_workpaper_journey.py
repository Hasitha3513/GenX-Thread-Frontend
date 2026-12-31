"""Exercise the actual workpaper UI under independent demo identities."""
import os
from playwright.sync_api import sync_playwright, expect
BASE='http://127.0.0.1:'+os.environ.get('HMTP_TEST_PORT','4589')
def exercise(browser,width):
    context=browser.new_context(viewport={'width':width,'height':850},reduced_motion='reduce')
    errors=[]
    context.on('page',lambda p:p.on('pageerror',lambda e:errors.append(str(e))))
    def visit(role):
        page=context.new_page()
        page.goto(BASE+'/store/')
        page.evaluate("id=>sessionStorage.setItem('hmtp:session',id)",role)
        page.goto(BASE+'/erp/#standards')
        expect(page.get_by_role('heading',name='ERP standards workpapers',exact=True)).to_be_visible()
        page.get_by_label('Workflow',exact=True).select_option('M11.03')
        return page
    def act(page, name, values):
        page.get_by_role('button',name=name,exact=True).first.click()
        dlg=page.get_by_role('dialog')
        expect(dlg).to_be_visible()
        for key,value in values.items():
            f=dlg.locator('[name="'+key+'"]')
            if f.evaluate('(el)=>el.tagName')=='SELECT':f.select_option(value)
            else:f.fill(value)
        dlg.get_by_role('button',name=name,exact=True).click()
        expect(dlg).not_to_be_visible()
    try:
        accounts=visit('accounts')
        act(accounts,'Create workpaper',{'reference':'QA-001','from':'Operations','to':'Stock','source':'2000','transfer':'1000','incoming':'1000','forecast':'250'})
        expect(accounts.get_by_role('row').filter(has_text='QA-001')).to_contain_text('750')
        act(accounts,'Submit workpaper',{'note':'QA submitted'})
        expect(accounts.get_by_role('row').filter(has_text='QA-001')).to_contain_text('Pending')
        admin=visit('admin')
        act(admin,'Review workpaper',{'decision':'Approved','note':'QA independent review'})
        accounts.reload()
        accounts.get_by_label('Workflow',exact=True).select_option('M11.03')
        act(accounts,'Archive workpaper',{'note':'QA archive proof'})
        expect(accounts.get_by_role('row').filter(has_text='QA-001')).to_contain_text('Archived')
        accounts.get_by_role('button',name='Details',exact=True).first.click()
        expect(accounts.get_by_role('dialog')).to_contain_text('QA independent review')
        accounts.keyboard.press('Escape')
        assert accounts.evaluate('document.documentElement.scrollWidth <= innerWidth+1')
        assert not errors,errors
        print(width,'typed budget workpaper, independent review, archive and history passed')
    finally:context.close()
with sync_playwright() as api:
    browser=api.chromium.launch(executable_path=os.environ.get('HMTP_CHROMIUM'))
    for width in [1280,390]:exercise(browser,width)
    browser.close()
