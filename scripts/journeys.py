"""Run against a disposable loopback Vite dev server with Python Playwright."""
import os

from playwright.sync_api import sync_playwright, expect

base = "http://127.0.0.1:" + str(int(os.environ.get("HMTP_TEST_PORT", "4589")))
key = "hmtp:commerce:1"
expect.set_options(timeout=4500)

def button(page, name):
    return page.get_by_role("button", name=name, exact=True)

def exercise(browser, width):
    context = browser.new_context(viewport={"width": width, "height": 860}, reduced_motion="reduce")
    errors = []
    context.on("page", lambda p: p.on("pageerror", lambda e: errors.append(str(e))))
    context.set_default_timeout(4300)
    customer = context.new_page()
    customer.goto(base+"/login/")
    # Fixtures use the app's own transaction handlers in an isolated test browser.
    quote, po = customer.evaluate("""async () => {
      const {transact,seed,dateKey,profile}=await import('/src/commerce/domain.js')
      let db=seed()
      const post=a=>{const r=transact(db,{id:'admin',role:'Manager'},a,dateKey());db=r.db;return r.ref}
      const p=db.products[0]
      const q=post({type:'Quote',party:'customer',expiry:dateKey(2),lines:[{id:p.id,qty:1,price:p.price-1000}]})
      const po=post({type:'Purchase',party:db.suppliers[0].id,lines:[{id:p.id,qty:2,price:5000}]})
      localStorage.setItem('hmtp:commerce:1',JSON.stringify(db))
      return [q,po]
    }""")
    def visit(page, role, route):
        page.goto(base+"/store/")
        page.evaluate("id=>sessionStorage.setItem('hmtp:session',id)", role)
        page.goto(base+route)
        page.wait_for_selector("h1")
    def read(expr):
        return customer.evaluate("()=>{const db=JSON.parse(localStorage.getItem('hmtp:commerce:1'));return "+expr+"}")
    try:
        visit(customer,"customer","/account/")
        card = customer.locator(".panel").filter(has_text=quote).last
        button(card,"Accept quotation").focus()
        customer.keyboard.press("Enter")
        expect(customer.locator("dialog")).to_be_visible()
        customer.keyboard.press("Escape")
        expect(customer.locator("dialog")).to_have_count(0)
        button(card,"Accept quotation").click()
        button(customer.locator("dialog"),"Accept quotation").click()
        card.get_by_role("link",name="Checkout",exact=True).click()
        button(customer,"Delivery").click()
        customer.locator('[name=area]').select_option('Colombo')
        customer.locator('[name=address]').fill('QA Lane')
        button(customer,"Place demo order").click()
        customer.wait_for_function("q=>JSON.parse(localStorage.getItem('hmtp:commerce:1')).docs.some(d=>d.source===q)",arg=quote)
        sale = read("db.docs.find(d=>d.source==='"+quote+"')")
        agent = context.new_page()
        visit(agent, sale["agent"], "/erp/")
        stop=agent.locator('article').filter(has_text=sale['id'])
        for label in ["Accept order","Mark ready","Start delivery"]:
            button(stop,label).click()
        if width<500:
            context.set_offline(True)
            expect(button(agent,'Resume sync')).to_be_visible()
            button(agent,'Queue proof · '+sale['id']).click()
        else:
            button(stop,"Complete delivery").click()
        modal=agent.locator('dialog')
        modal.locator('[name=note]').fill('test customer')
        if modal.locator('[name=collected]').count():
            modal.locator('[name=collected]').fill(str(sale['total']))
        modal.locator('form button.gold').last.click()
        if width<500:
            context.set_offline(False)
            expect(button(agent,'Pause sync')).to_be_visible()
        customer.wait_for_function("id=>JSON.parse(localStorage.getItem('hmtp:commerce:1')).docs.find(d=>d.id===id).status==='Completed'",arg=sale["id"])
        visit(customer,"customer","/account/")
        button(customer.locator(".order-ticket").filter(has_text=sale['id']),"View order").click()
        expect(button(customer, 'Print / PDF')).to_be_visible()
        customer.emulate_media(media='print')
        assert len(customer.pdf(format="A4"))>10000
        customer.emulate_media(media='screen')
        button(customer,'Return or exchange').click()
        customer.locator('dialog [name=qty]').fill('1')
        customer.locator('dialog [name=reason]').fill('Wrong size')
        button(customer,'Submit request').click()
        expect(customer.locator("dialog")).to_have_count(0)
        admin=context.new_page()
        visit(admin,'admin','/erp/#approvals')
        button(admin.locator('tr').filter(has_text=sale["id"]),'Review return').click()
        admin.locator("dialog button.gold").last.click()
        expect(admin.locator("dialog")).to_have_count(0)
        assert read("db.returns[0].status")== 'Approved'
        admin.goto(base+'/erp/#purchases')
        for action in ['Place purchase order','Receive goods','Record payment']:
            button(admin,po).first.click()
            button(admin,action).click()
            if action!='Place purchase order':
                if action=='Receive goods':
                    admin.locator('dialog input[type=number]').fill('2')
                admin.locator('dialog form button.gold').last.click()
            # Wait for the committed document, not the outgoing edit form.
            document = admin.get_by_role('dialog', name='Document ' + po)
            if action == 'Place purchase order':
                expect(button(document, 'Receive goods')).to_be_visible()
            elif action == 'Receive goods':
                expect(button(document, 'Record payment')).to_be_visible()
            else:
                expect(document).to_contain_text('Paid Rs. 10,000')
            button(document, 'Close dialog').click()
            expect(admin.locator('dialog')).to_have_count(0)
        bill=read("db.docs.find(d=>d.id==='"+po+"')")
        assert bill["status"]=="Received" and bill["paid"]==bill["total"]==10000
        for route,panels in {
            'treasury':['Adjustments','Day end','Chart & journals','Tax simulator','Commission recovery'],
            'service':['Axle & site inspections','Retreads & mobile'],
            'sourcing':['Pick & pack','Imports & returns'],
            'trade':['Changes','Store activity','Fitment'],
            'shared':['Access preview','All-branch backup']
        }.items():
            admin.goto(base+'/erp/#'+route)
            for name in panels:
                button(admin.locator('.op-tabs'), name).click()
                expect(admin.locator('.intro h2')).to_have_text(name)
                assert not admin.get_by_text("Unable to open this preview").count()
                assert admin.evaluate("document.documentElement.scrollWidth<=innerWidth+1"),name
        expect(admin.get_by_text("Export all branches",exact=True)).to_be_visible()
        assert read("db.cash.filter(c=>c.ref==='"+sale['id']+"' && c.category==='Sales').length")==1
        print(width,'both journeys and 14 ERP panels passed')
        for lang in ['si','ta']:
            customer.evaluate("lang=>localStorage.setItem('hmtp:lang',lang)",lang)
            customer.reload()
            expect(customer.locator('h1').first).to_be_visible()
            assert customer.evaluate("matchMedia('(prefers-reduced-motion:reduce)').matches")
            assert customer.evaluate("document.documentElement.scrollWidth <= innerWidth+1"),lang
        assert not errors, errors
    except Exception:
        for p in context.pages:
            print(p.url,p.locator('body').inner_text()[-370:],p.locator('dialog').all_inner_texts(),errors)
        raise
    finally:
        context.close()

with sync_playwright() as api:
    browser=api.chromium.launch(executable_path=os.environ.get("HMTP_CHROMIUM"))
    for width in [1280,390]:
        exercise(browser,width)
    browser.close()
