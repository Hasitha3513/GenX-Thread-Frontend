"""Exercise the real command path and role restrictions in a fresh local browser profile."""
import os
from datetime import date, timedelta
from playwright.sync_api import sync_playwright, expect

BASE = 'http://127.0.0.1:' + os.environ.get('HMTP_TEST_PORT', '4589')
expect.set_options(timeout=12000)

def exercise(browser,width):
    context=browser.new_context(viewport={'width': width, 'height':900},reduced_motion='reduce')
    errors=[]
    context.on('page',lambda p:p.on('pageerror',lambda e:errors.append(str(e))))
    def visit(role):
        p=context.new_page()
        p.goto(BASE+'/store/')
        p.evaluate("id=>sessionStorage.setItem('hmtp:session', id)",role)
        p.goto(BASE+'/erp/#operations')
        if role=='hr':
            p.get_by_role('button',name='Operations controls',exact=True).click()
        else:
            expect(p.get_by_role('heading',name='Operations controls', exact=True)).to_be_visible()
        return p
    def button(p,label):
        return p.get_by_role('button', name=label, exact=True).first
    def act(p,action,values):
        button(p,action).click()
        dlg=p.get_by_role('dialog')
        expect(dlg).to_be_visible()
        for k,v in values.items():
            f=dlg.locator('[name="'+k+'"]')
            if f.evaluate('e=>e.tagName')=='SELECT':
                f.select_option(v)
            else: f.fill(v)
        dlg.locator('form button[type="submit"],form button.gold').last.click()
        expect(dlg).not_to_be_visible()
    def data(p):
        return p.evaluate("JSON.parse(localStorage.getItem('hmtp:commerce:1'))")
    def choose(p,ident):
        p.get_by_label('Control',exact=True).select_option(ident)
    def bounds(p):
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
    try:
        p=visit('stock')
        expect(p.get_by_label('Control',exact=True).locator('option[value="M14.11"]')).to_have_count(0)
        choose(p,'M33.03')
        bounds(p)
        x=p.evaluate("async ()=>{const {seed}=await import('/src/commerce/domain.js');return seed().products[0]}")
        act(p,'New request',{'reference':'QA-PRICES','source':'QA-price.csv','csv':'sku,price\n'+x['id']+','+str(x['price']+250),'note':'Sample list'})
        assert data(p)['products'][0]['price']==x['price']
        expect(p.get_by_text('QA-PRICES', exact=True).first).to_be_visible()
        expect(p.get_by_role('button',name='Review', exact=True)).to_have_count(0)
        bounds(p)
        admin=visit('admin')
        admin.get_by_role('button',name='For my review').first.click()
        expect(admin.get_by_text('QA-PRICES',exact=True).first).to_be_visible()
        act(admin,'Review',{'decision':'Approved','note':'Verified current price'})
        assert data(admin)['products'][0]['price']==x['price']+250
        p.reload()
        choose(p,'M33.03')
        expect(p.get_by_text('Approved',exact=True).first).to_be_visible()
        bounds(p)
        if os.environ.get('OPS_IMG'):
            p.screenshot(path=os.path.join(os.environ['OPS_IMG'],f'ops-{width}.png'))
        admin.goto(BASE+'/erp/#operations/review')
        expect(admin.get_by_text('No matching requests.', exact=True)).to_be_visible()
        # A reviewed workpaper still needs a separate, explicitly requested action.
        due=(date.today()+timedelta(days=3)).isoformat()
        p.goto(BASE+'/erp/#standards')
        p.get_by_label('Workflow',exact=True).select_option('M35.03')
        act(p,'Create workpaper',{'reference':'QA-MIN','sku':x['id'],'daily':'2','lead':'3','buffer':'2','target':'16','source':'Supplier'})
        act(p,'Submit workpaper',{'note':'Verified demand'})
        admin.goto(BASE+'/erp/#standards')
        admin.get_by_label('Workflow',exact=True).select_option('M35.03')
        act(admin,'Review workpaper',{'decision':'Approved','note':'Verified estimate'})
        p.reload()
        p.get_by_label('Workflow',exact=True).select_option('M35.03')
        act(p,'Request follow-up',{'reference':'QA-ROP','due':due,'task':'Check finance review','note':'QA control'})
        assert not any(o['kind']=='reorderPolicy' and o.get('sku')==x['id'] for o in data(p)['ops'])
        admin.goto(BASE+'/erp/#operations/review')
        act(admin,'Review',{'decision':'Approved','note':'Approved for finance review'})
        p.goto(BASE+'/erp/#operations')
        p.get_by_role('button',name='My follow-ups').first.click()
        expect(p.get_by_text('Check finance review',exact=True).first).to_be_visible()
        assert any(o['kind']=='reorderPolicy' and o.get('minimum')==8 and o['status']=='Pending' for o in data(p)['ops'])
        bounds(p)
        act(p,'Complete action',{'note':'Handed off to finance'})
        expect(p.get_by_text('No matching requests.',exact=True)).to_be_visible()
        hr=visit('hr')
        choose(hr,'M14.11')
        expect(hr.get_by_text('Restricted personnel case',exact=True)).to_be_visible()
        bounds(hr)
        assert not errors, errors
        print(width,'role filtering, price review, workpaper release, history and layout passed')
    finally:
        context.close()
with sync_playwright() as api:
    browser=api.chromium.launch(executable_path=os.environ.get('HMTP_CHROMIUM'))
    for width in [1280,390]: exercise(browser,width)
    browser.close()
