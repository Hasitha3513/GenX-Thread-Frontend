"""Managed fixed asset UI: approval, acquisition, depreciation and balanced disposal."""
import os
from playwright.sync_api import sync_playwright, expect
BASE='http://127.0.0.1:'+os.environ.get('HMTP_TEST_PORT','4589')
def exercise(browser,width):
    ctx=browser.new_context(viewport={'width':width,'height':850},reduced_motion='reduce')
    errors=[]
    ctx.on('page',lambda p:p.on('pageerror',lambda e:errors.append(str(e))))
    def btn(page,name):return page.get_by_role('button',name=name,exact=True).first
    def visit(role):
        p=ctx.new_page();p.goto(BASE+'/store/')
        p.evaluate("id=>sessionStorage.setItem('hmtp:session',id)",role)
        p.goto(BASE+'/erp/#financials');p.wait_for_selector('h1')
        btn(p,'Fixed assets').click()
        return p
    def act(p,name,values):
        btn(p,name).click();dlg=p.get_by_role('dialog');expect(dlg).to_be_visible()
        for key,value in values.items():
            f=dlg.locator('[name="'+key+'"]')
            if f.evaluate('(el)=>el.tagName')=='SELECT':f.select_option(str(value))
            else:f.fill(str(value))
        btn(dlg,name).click();expect(dlg).not_to_be_visible()
    def read(p,expr):return p.evaluate("()=>{const db=JSON.parse(localStorage.getItem('hmtp:commerce:1'));return "+expr+"}")
    def refresh(p):p.reload();btn(p,'Fixed assets').click()
    try:
        accounts=visit('accounts')
        act(accounts,'Propose capitalization',{'tag':'QA-ASSET','name':'Fictional asset','category':'Equipment','price':10000,'direct':1000,'discount':500,'residual':500,'months':10,'method':'Bank transfer','reference':'QA-ACQUISITION','note':'QA invoice'})
        admin=visit('admin')
        act(admin,'Review capitalization',{'decision':'Approved','note':'QA independent'})
        refresh(accounts)
        act(accounts,'Record capitalization',{'note':'QA manual evidence'})
        asset=read(accounts,"db.ops.find(x=>x.kind==='asset'&&x.tag==='QA-ASSET')")
        assert asset['value']==10500
        # Choose the specific asset row (the seeded workspace may contain legacy assets).
        accounts.get_by_role('row').filter(has_text='QA-ASSET · Fictional asset').get_by_role('button',name='Depreciate').click()
        dlg=accounts.get_by_role('dialog');btn(dlg,'Depreciate').click();expect(dlg).not_to_be_visible()
        act(accounts,'Propose asset disposal',{'asset':asset['id'],'disposition':'Sale','proceeds':9000,'method':'Bank transfer','note':'QA sale'})
        refresh(admin)
        act(admin,'Review asset disposal',{'decision':'Approved','note':'QA independent'})
        refresh(accounts)
        act(accounts,'Record asset disposal',{'note':'QA recorded proceeds'})
        assert read(accounts,"db.ops.find(x=>x.kind==='assetDisposal').gain")==-500
        assert read(accounts,"db.ops.find(x=>x.kind==='asset'&&x.tag==='QA-ASSET').disposed")
        assert accounts.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
        assert not errors, errors
        print(width,'capitalization, depreciation, independent sale disposal passed')
    finally:ctx.close()
with sync_playwright() as api:
    browser=api.chromium.launch(executable_path=os.environ.get('HMTP_CHROMIUM'))
    for width in [1280,390]:exercise(browser,width)
    browser.close()
