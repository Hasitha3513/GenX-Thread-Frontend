"""Run only with synthetic data in disposable, same-origin browser contexts."""
import json
import os
from playwright.sync_api import sync_playwright, expect

base = "http://127.0.0.1:" + str(int(os.environ.get("HMTP_TEST_PORT", "4589")))
key = "hmtp:commerce:1"
basket = "hmtp:basket:guesthmtp:cart"
cart = "hmtp:basket:customerhmtp:cart"


def pause_writer(page):
    page.evaluate("""key => {
        const request = navigator.locks.request.bind(navigator.locks)
        navigator.locks.request = (name, options, write) => request(name, options, async lock => {
            if (name === key && lock) await new Promise(resolve => { window.releaseTestLock = resolve })
            return write(lock)
        })
    }""", key)


def exercise(browser):
    ctx = browser.new_context(reduced_motion="reduce")
    ctx.set_default_timeout(8000)
    errors = []
    ctx.on("page", lambda p: p.on("pageerror", lambda e: errors.append(str(e))))
    a, b = ctx.new_page(), ctx.new_page()
    a.goto(base + "/store/")
    expect(a.locator("header")).to_be_visible()
    before = a.evaluate("key => localStorage.getItem(key)", key)
    assert before
    a.evaluate("k => localStorage.setItem(k,'{bad')", basket)
    a.reload()
    expect(a.locator("header")).to_be_visible()
    with a.expect_download() as download:
        a.get_by_role("button", name="Export original cart").click()
    assert download.value.path().read_text() == "{bad"
    assert a.evaluate("key => localStorage.getItem(key)", key) == before
    assert a.evaluate("key => localStorage.getItem(key)", basket) == "{bad"
    a.evaluate("key => localStorage.removeItem(key)", basket)
    b.goto(base + "/")
    for page, name in [(a, "First range"), (b, "Second range")]:
        page.evaluate("sessionStorage.setItem('hmtp:session','admin')")
        page.goto(base + "/erp/#tyre-categories")
        page.get_by_role("button", name="New category").click()
        page.locator("dialog [name=name]").fill(name)

    # Pause the first real save inside its browser lock, then submit the competing form.
    pause_writer(a)
    a.get_by_role("button", name="Save category").click()
    a.wait_for_function("typeof window.releaseTestLock === 'function'")
    b.get_by_role("button", name="Save category").click()
    expect(b.get_by_text("Workspace is busy in another tab. Review and try again.")).to_be_visible()
    a.evaluate("window.releaseTestLock()")
    expect(a.locator(".tyre-tree")).to_contain_text("First range")
    expect(b.locator(".tyre-tree")).to_contain_text("First range")
    raw = a.evaluate("key => localStorage.getItem(key)", key)
    assert "First range" in raw and "Second range" not in raw
    b.evaluate("key => localStorage.setItem(key,'{bad')", key)
    expect(a.get_by_role("heading", name="Workspace unavailable")).to_be_visible()
    assert a.evaluate("key => localStorage.getItem(key)", key) == "{bad"
    a.evaluate("key => localStorage.setItem(key,'')", key)
    a.evaluate("sessionStorage.removeItem('hmtp:session')")
    a.goto(base + "/login/")
    with a.expect_download() as download:
        a.get_by_role("button", name="Export original browser data").click()
    assert download.value.path().read_bytes() == b""
    assert a.evaluate("key => localStorage.getItem(key)", key) == ""
    assert not errors, errors
    ctx.close()
    print("Scoped recovery, concurrent edits and cross-tab invalidation passed")


def stale_baskets(browser):
    ctx = browser.new_context(reduced_motion="reduce")
    ctx.set_default_timeout(8000)
    store, other = ctx.new_page(), ctx.new_page()
    other.goto(base + "/")
    store.goto(base + "/store/")
    expect(store.locator("header")).to_be_visible()
    customer_cart = "hmtp:basket:customerhmtp:cart"
    original = store.evaluate("""([key,guest])=>{
        sessionStorage.setItem('hmtp:session','customer')
        const db=JSON.parse(localStorage.getItem(key))
        const raw=JSON.stringify([{id:db.products[0].id,qty:1}])
        localStorage.setItem(guest,raw)
        return raw
    }""", [key, basket])
    store.reload()
    merge = store.get_by_role("button", name="Merge items")
    expect(merge).to_be_visible()
    other.evaluate("k=>localStorage.setItem(k,'[]')", basket)
    merge.click()
    expect(store.get_by_text("Guest basket changed in another tab.", exact=False)).to_be_visible()
    assert store.evaluate("k=>localStorage.getItem(k)", customer_cart) is None

    store.evaluate("([k,v])=>localStorage.setItem(k,v)", [customer_cart, original])
    store.reload()
    expect(store.locator("header")).to_be_visible()
    for agreement in ("quote", "deal", "bulk"):
        store.goto(base + "/store/#" + agreement + "-")
        expect(store.get_by_text("Agreement unavailable or expired.", exact=False)).to_be_visible()
        expect(store.locator("form.checkout")).to_have_count(0)
        assert store.evaluate("k=>localStorage.getItem(k)", customer_cart) == original
        store.goto(base + "/store/#cart")
        expect(store.locator(".cart-item")).to_be_visible()
    store.goto(base + "/store/#checkout")
    submit = store.get_by_role("button", name="Place demo order")
    expect(submit).to_be_visible()
    delivery = store.get_by_role("button", name="Delivery", exact=True)
    delivery.click()
    expect(delivery).to_have_attribute("aria-pressed", "true")
    method = store.get_by_role("combobox", name="Payment", exact=True)
    method.select_option("Transfer pending")
    reference = store.locator("[name=bankReference]")
    reference.fill("TEST-123")
    delivery.press("Enter")
    expect(method).to_have_value("Transfer pending")
    expect(reference).to_have_value("TEST-123")
    method.select_option("Pay on delivery")
    store.locator("[name=area]").select_option("Colombo")
    store.locator("[name=address]").fill("Test lane")
    other.evaluate("k=>localStorage.setItem(k,'[]')", customer_cart)
    before = other.evaluate("k=>JSON.parse(localStorage.getItem(k)).revision", key)
    submit.click()
    expect(store.get_by_text("Cart changed in another tab.", exact=False)).to_be_visible()
    assert other.evaluate("k=>JSON.parse(localStorage.getItem(k)).revision", key) == before
    assert other.evaluate("k=>localStorage.getItem(k)", customer_cart) == "[]"
    ctx.close()
    print("Stale guest merge and stale checkout blocked")



def partial_writes(browser):
    ctx = browser.new_context(reduced_motion="reduce")
    ctx.set_default_timeout(8000)
    p = ctx.new_page()
    p.goto(base + "/store/")
    expect(p.locator(".store-hero")).to_be_visible()
    target = "hmtp:basket:customerhmtp:cart"
    p.evaluate("""([key,guest])=>{
        sessionStorage.setItem('hmtp:session','customer')
        const db=JSON.parse(localStorage.getItem(key))
        localStorage.setItem(guest,JSON.stringify([{id:db.products[0].id,qty:1}]))
    }""", [key,basket])

    def fail_cleanup(storage):
        p.evaluate("""name=>{
            const write=Storage.prototype.setItem
            Storage.prototype.setItem=function(k,v){
                if(k===name && v==='[]') throw new DOMException('Full','QuotaExceededError')
                return write.call(this,k,v)
            }
        }""",storage)

    p.reload()
    merge = p.get_by_role("button", name="Merge items")
    fail_cleanup(basket)
    merge.click()
    cleanup = p.get_by_role("button", name="Finish cleanup")
    expect(cleanup).to_be_visible()
    p.reload()
    expect(cleanup).to_be_visible()
    expect(merge).to_have_count(0)
    cleanup.click()
    expect(cleanup).to_have_count(0)
    assert p.evaluate("k=>JSON.parse(localStorage.getItem(k))[0].qty",target)==1
    assert p.evaluate("k=>localStorage.getItem(k)",basket)=="[]"

    p.goto(base + "/store/#checkout")
    fail_cleanup(target)
    p.get_by_role("button", name="Delivery", exact=True).click()
    p.locator("[name=area]").select_option("Colombo")
    p.locator("[name=address]").fill("Test lane")
    submit = p.get_by_role("button", name="Place demo order")
    count = lambda: p.evaluate("k=>JSON.parse(localStorage.getItem(k)).docs.length",key)
    before = count()
    submit.click()
    p.wait_for_url("**/account/#order-*")
    ref = p.url.split("#order-")[1]
    expect(p.get_by_role("alert").filter(has_text=ref)).to_be_visible()
    p.goto(base + "/store/#checkout")
    expect(cleanup).to_be_visible()
    expect(submit).to_have_count(0)
    cleanup.click()
    expect(cleanup).to_have_count(0)
    assert count()==before+1
    assert p.evaluate("k=>localStorage.getItem(k)",target)=="[]"
    ctx.close()
    print("Partial merge and checkout cleanup retries passed")


def isolated_recovery(browser):
    p = browser.new_page(reduced_motion="reduce")
    p.set_default_timeout(8000)
    p.goto(base + "/store/")
    expect(p.locator(".store-hero")).to_be_visible()
    before = p.evaluate("k=>localStorage.getItem(k)",key)
    p.evaluate("sessionStorage.setItem('hmtp:session','agent')")
    for raw in ("{bad","{}","[null]"):
        p.evaluate("r=>localStorage.setItem('hmtp:handover:HQ:agent',r)",raw)
        p.goto(base + "/erp/")
        p.reload()
        expect(p.get_by_text("Delivery outbox unavailable")).to_be_visible()
        expect(p.get_by_text("Export original browser data")).to_have_count(0)
        with p.expect_download() as download:
            p.get_by_text("Export original outbox").click()
        assert download.value.path().read_text()==raw

    p.evaluate("""()=>{
        sessionStorage.setItem('hmtp:session','admin')
        sessionStorage.setItem('hmtp:branch','BR-missing')
    }""")
    p.reload()
    expect(p.get_by_role("heading",name="Branch unavailable")).to_be_visible()
    expect(p.locator(".erp-top")).to_have_count(0)
    assert p.evaluate("k=>localStorage.getItem(k)",key)==before
    p.get_by_role("button", name="Select head office").click()
    expect(p.locator(".erp-top")).to_be_visible()
    p.close()
    print("Scoped delivery recovery and missing branch passed")


def button(page, name):
    return page.get_by_role("button", name=name, exact=True)


def prepare(page, case):
    page.goto(base + "/login/")
    return page.evaluate("""async ([key, cart, scenario]) => {
        const {seed, transact, dateKey, profile} = await import('/src/commerce/domain.js')
        let db = seed(), po
        const post = action => {
            const result = transact(db, {id:'admin', ...profile.admin}, action, dateKey())
            db = result.db
            return result.ref
        }
        const p = db.products[0], id = p.id
        if (scenario === 'sale') {
            for (const place of ['shop', 'depot']) {
                post({type:'stock', direction:'Remove', id, place,
                      qty:p[place] - (place === 'shop' ? 1 : 0), note:'Last unit fixture'})
            }
            post({type:'operation', op:'Open till', float:0})
        } else if (scenario === 'checkout') {
            localStorage.setItem(cart, JSON.stringify([{id, qty:1}]))
        } else {
            po = post({type:'Purchase', party:db.suppliers[0].id, lines:[{id, qty:2, price:5000}]})
            post({type:'order', id:po})
            if (scenario === 'payment') post({type:'receive', id:po, receipt:{[id]:2}})
        }
        localStorage.setItem(key, JSON.stringify(db))
        return [id, po]
    }""", [key, cart, case])


def open_form(page, case, sku, po):
    if case == "sale":
        page.goto(base + "/erp/#pos")
        page.locator("[name=scan]").fill(sku)
        page.locator("[name=scan]").press("Enter")
        button(page, "Fill balance").first.click()
        return button(page, "Complete sale")
    if case == "checkout":
        page.goto(base + "/store/#checkout")
        button(page, "Delivery").click()
        page.locator("[name=area]").select_option("Colombo")
        page.locator("[name=address]").fill("Test lane")
        return button(page, "Place demo order")
    page.goto(base + "/erp/#purchases")
    button(page, po).first.click()
    if case == "receipt":
        button(page, "Receive goods").click()
        page.locator("dialog input[type=number]").fill("1")
    else:
        button(page, "Record payment").click()
        page.locator("dialog [name=amount]").fill("5000")
    return page.locator("dialog form button.gold").last


def raw(page):
    return page.evaluate("k => localStorage.getItem(k)", key)


def compete(browser, case):
    ctx = browser.new_context(reduced_motion="reduce")
    ctx.set_default_timeout(12000)
    role = "customer" if case == "checkout" else "admin"
    a, b = ctx.new_page(), ctx.new_page()
    sku, po = prepare(a, case)
    ctx.add_init_script(f"sessionStorage.setItem('hmtp:session','{role}')")
    first, second = [open_form(page, case, sku, po) for page in (a, b)]
    expect(first).to_be_enabled()
    expect(second).to_be_enabled()
    before = raw(b)
    old = json.loads(before)

    pause_writer(a)
    first.click()
    a.wait_for_function("typeof window.releaseTestLock === 'function'")
    second.click()
    expect(b.get_by_text("Workspace is busy in another tab. Review and try again.")).to_be_visible()
    assert raw(b) == before
    if case == "sale":
        # Hold the second request before it acquires the lock, with its original revision.
        b.evaluate('''() => {
            const request = navigator.locks.request.bind(navigator.locks)
            navigator.locks.request = (...args) => new Promise(resolve => {
                window.submitPending = () => resolve(request(...args))
            })
        }''')
        second.click()
        b.wait_for_function("typeof window.submitPending === 'function'")
    a.evaluate("window.releaseTestLock()")
    b.wait_for_function("([k,r]) => JSON.parse(localStorage.getItem(k)).revision > r",
                        arg=[key, old["revision"]])
    winner = raw(b)
    new = json.loads(winner)
    assert new["revision"] == old["revision"] + 1
    if case == "sale":
        expect(a.get_by_role("dialog")).to_be_visible()
        b.evaluate("window.submitPending()")
        expect(b.get_by_text("Data changed in another tab. Review and try again.")).to_be_visible()
    elif case == "checkout":
        a.wait_for_url("**/account/#order-*")
        second.click()
        expect(b.get_by_text("Cart unavailable. Review the saved cart before checkout.")).to_be_visible()
        assert b.evaluate("k => localStorage.getItem(k)", cart) == "[]"
    else:
        expect(b.get_by_text("Document changed.", exact=False)).to_be_visible()
        expect(second).to_be_disabled()
    assert raw(b) == winner
    if po:
        doc = next(d for d in new["docs"] if d["id"] == po)
        if case == "receipt":
            assert doc["status"] == "Partial" and doc["lines"][0]["received"] == 1
            assert len(doc["receipts"]) == 1 and doc["receipts"][0]["value"] == 5000
            assert new["products"][0]["depot"] == old["products"][0]["depot"] + 1
            assert new["cash"] == old["cash"]
        else:
            assert doc["paid"] == 5000 and new["moves"] == old["moves"]
            assert [c["amount"] for c in new["cash"] if c["ref"] == po] == [-5000]
        # Reopen the updated document for the genuinely outstanding half.
        b.keyboard.press("Escape")
        expect(b.get_by_role("dialog")).to_have_count(0)
        open_form(b, case, sku, po).click()
        expect(b.get_by_role("dialog", name="Document " + po)).to_be_visible()
        final = next(d for d in json.loads(raw(b))["docs"] if d["id"] == po)
        if case == "receipt":
            assert final["status"] == "Received" and len(final["receipts"]) == 2
        else:
            assert final["paid"] == final["total"] == 10000
    else:
        assert len(new["docs"]) == len(old["docs"]) + 1
        doc = new["docs"][0]
        moves = [m for m in new["moves"] if m["ref"] == doc["id"]]
        assert [(m["sku"], m["qty"]) for m in moves] == [(sku, -1)]
        if case == "sale":
            assert moves[0]["balance"] == 0
            assert [c["amount"] for c in new["cash"] if c["ref"] == doc["id"]] == [doc["total"]]
        else:
            assert doc["online"] and new["cash"] == old["cash"]
    ctx.close()
    print("Two-tab", case, "passed")


with sync_playwright() as api:
    browser = api.chromium.launch(executable_path=os.environ.get("HMTP_CHROMIUM"))
    exercise(browser)
    stale_baskets(browser)
    partial_writes(browser)
    isolated_recovery(browser)
    for case in ("receipt", "payment", "sale", "checkout"):
        compete(browser, case)
    browser.close()
