"""Browser coverage for the new operational controls."""
import os
from playwright.sync_api import sync_playwright, expect
BASE='http://127.0.0.1:'+os.environ.get('HMTP_TEST_PORT','4589')
def exercise(browser,width):
    context=browser.new_context(viewport={'width':width,'height':850},reduced_motion='reduce')
    errors=[]
    context.on('page',lambda p:p.on('pageerror',lambda e:errors.append(str(e))))
    def visit(role,route):
        page=context.new_page()
        page.goto(BASE+'/store/')
        page.evaluate("id=>sessionStorage.setItem('hmtp:session',id)",role)
        page.goto(BASE+'/erp/#'+route)
        page.wait_for_selector('h1')
        return page
    def btn(page,name):return page.get_by_role('button',name=name,exact=True).first
    def act(page,name,values):
        btn(page,name).click()
        dlg=page.get_by_role('dialog')
        expect(dlg).to_be_visible()
        for key,value in values.items():
            f=dlg.locator('[name="'+key+'"]')
            if f.evaluate('(el)=>el.tagName')=='SELECT':f.select_option(str(value))
            else:f.fill(str(value))
        btn(dlg,name).click()
        expect(dlg).not_to_be_visible()
    def read(page,expr):
        return page.evaluate("()=>{const db=JSON.parse(localStorage.getItem('hmtp:commerce:1'));return "+expr+"}")
    try:
        stock=visit('stock','sourcing')
        btn(stock,'Replenishment').click()
        p=read(stock,"db.products.find(p=>p.active&&!p.verify&&!db.docs.some(d=>d.type==='Purchase'&&d.lines.some(l=>l.id===p.id)))")
        actual=p['shop']+p['depot']
        act(stock,'Propose reorder policy',{'sku':p['id'],'minimum':actual+8,'target':actual+12,'pack':1,'note':'QA live stock'})
        accounts=visit('accounts','sourcing')
        btn(accounts,'Replenishment').click()
        act(accounts,'Review reorder policy',{'decision':'Approved','note':'QA independent'})
        stock.reload();btn(stock,'Replenishment').click()
        act(stock,'Submit replenishment requisition',{'estimate':100,'note':'QA order suggestion'})
        assert read(stock,"db.ops.find(r=>r.kind==='requisition'&&r.replenishment).qty")>0
        stock.goto(BASE+'/erp/#service')
        btn(stock,'Quality inspection & CAPA').click()
        batch=read(stock,"db.batches.find(b=>b.shop+b.depot>=2&&!b.qualityHold&&!b.recall).id")
        act(stock,'Inspect quality sample',{'batch':batch,'units':2,'defects':1,'limit':0,'method':'Visual','note':'QA hold'})
        assert read(stock,"db.batches.find(b=>b.id=== "+repr(batch)+").qualityHold")
        act(stock,'Record corrective action',{'cause':'QA cause','action':'QA correction','note':'QA action'})
        act(stock,'Submit quality retest',{'units':2,'defects':0,'note':'QA retest'})
        admin=visit('admin','service')
        btn(admin,'Quality inspection & CAPA').click()
        act(admin,'Review quality retest',{'decision':'Accept','note':'QA independent review'})
        assert read(admin,"db.ops.find(r=>r.kind==='qualityCase').status")=='Closed'
        assert not read(admin,"db.batches.find(b=>b.id=== "+repr(batch)+").qualityHold||false")
        assert stock.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
        assert not errors,errors
        print(width,'live replenishment requisition and quality hold/retest passed')
    finally:context.close()
with sync_playwright() as api:
    browser=api.chromium.launch(executable_path=os.environ.get('HMTP_CHROMIUM'))
    for width in [1280,390]:exercise(browser,width)
    browser.close()
