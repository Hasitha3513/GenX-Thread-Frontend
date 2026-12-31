"""Local template and governance/receipt-hold workflows."""
import os
from playwright.sync_api import sync_playwright, expect
BASE='http://127.0.0.1:'+os.environ.get('HMTP_TEST_PORT','4589')
def exercise(browser,width):
    ctx=browser.new_context(viewport={'width':width,'height':850},reduced_motion='reduce')
    errors=[]
    ctx.on('page',lambda p:p.on('pageerror',lambda e:errors.append(str(e))))
    def btn(p,name):return p.get_by_role('button',name=name,exact=True).first
    def visit(role,route,panel):
        p=ctx.new_page();p.goto(BASE+'/store/')
        p.evaluate("id=>sessionStorage.setItem('hmtp:session',id)",role)
        p.goto(BASE+'/erp/#'+route);p.wait_for_selector('h1');btn(p,panel).click()
        return p
    def act(p,name,values):
        btn(p,name).click();dlg=p.get_by_role('dialog');expect(dlg).to_be_visible()
        for key,value in values.items():
            f=dlg.locator('[name="'+key+'"]')
            if f.evaluate('(el)=>el.tagName')=='SELECT':f.select_option(str(value))
            else:f.fill(str(value))
        btn(dlg,name).click();expect(dlg).not_to_be_visible()
    def read(p,expr):return p.evaluate("()=>{const db=JSON.parse(localStorage.getItem('hmtp:commerce:1'));return "+expr+"}")
    try:
        sales=visit('sales','engagement','Message templates')
        act(sales,'Propose message template',{'code':'QA-ORDER','topic':'Orders','language':'English','channel':'Email','body':'Order {{reference}} for {{customer}}.','note':'QA synthetic'})
        admin=visit('admin','engagement','Message templates')
        act(admin,'Review message template',{'decision':'Approved','note':'QA independent'})
        assert read(admin,"db.ops.find(x=>x.kind==='messageTemplate'&&x.code==='QA-ORDER').status")=='Approved'
        stock=visit('stock','shared','Safety incidents')
        act(stock,'Report safety incident',{'site':'Demo yard','category':'Near miss','severity':'Low','summary':'Synthetic scenario','containment':'Logged','owner':'Inventory'})
        act(stock,'Submit incident correction',{'cause':'QA cause','action':'QA correction','verification':'QA evidence'})
        admin.goto(BASE+'/erp/#shared');btn(admin,'Safety incidents').click()
        act(admin,'Review incident correction',{'decision':'Closed','note':'QA independent'})
        assert read(admin,"db.ops.find(x=>x.kind==='safetyIncident').status")=='Closed'
        stock.goto(BASE+'/erp/#sourcing');btn(stock,'Trade discrepancies').click()
        po=read(stock,"db.docs.find(x=>x.type==='Purchase'&&x.status==='Ordered').id")
        act(stock,'Record trade document discrepancy',{'purchase':po,'reference':'QA-DISC','document':'Packing list','issue':'QA mismatch','hold':'Hold receipt'})
        act(stock,'Submit trade document correction',{'reference':'QA-CORRECTED','note':'QA evidence'})
        accounts=visit('accounts','sourcing','Trade discrepancies')
        act(accounts,'Review trade document correction',{'decision':'Cleared','note':'QA independent'})
        assert read(accounts,"db.ops.find(x=>x.kind==='tradeDiscrepancy').status")=='Cleared'
        assert stock.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
        assert not errors,errors
        print(width,'versioned template, safety incident and trade discrepancy review passed')
    finally:ctx.close()
with sync_playwright() as api:
    browser=api.chromium.launch(executable_path=os.environ.get('HMTP_CHROMIUM'))
    for width in [1280,390]:exercise(browser,width)
    browser.close()
