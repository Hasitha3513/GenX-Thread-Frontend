"""Regression checks for the local, isolated tyre care demo. No external orders or messages."""
import base64
import os
from playwright.sync_api import sync_playwright, expect

base = "http://127.0.0.1:" + str(int(os.environ.get("HMTP_TEST_PORT", "4589")))


def exercise(browser, width):
    context = browser.new_context(viewport={"width":width, "height":860}, reduced_motion="reduce")
    p = context.new_page()
    p.set_default_timeout(6500)
    errors = []
    p.on("pageerror",lambda error: errors.append(str(error)))
    d = p.locator("dialog")

    def go(path):
        p.goto(base + path, wait_until="domcontentloaded")

    def button(page, text):
        return page.get_by_role('button',name=text,exact=True)

    def click(text):
        button(p,text).first.click()

    def fill(**fields):
        for k,v in fields.items():
            d.locator('[name='+k+']').fill(str(v))

    def submit(name):
        button(d,name).click()
        expect(d).not_to_be_visible()

    def check_width():
        assert p.evaluate("document.documentElement.scrollWidth <= innerWidth+1"), p.url

    try:
        go('/store/')
        click('Scan sidewall')
        png = p.evaluate("""()=>{
            const c = document.createElement('canvas')
            c.width=1050
            c.height=150
            const a=c.getContext('2d')
            a.fillStyle='white'
            a.fillRect(0,0,1050,150)
            a.font='66px sans-serif'
            a.fillStyle='black'
            a.fillText('205/55R16   DOT AB 1225',40,95)
            return c.toDataURL().split(',')[1]
        }""")
        d.locator('[type=file]').set_input_files({'name':'test.png','mimeType':'image/png','buffer':base64.b64decode(png)})
        expect(d.locator('[type=file]')).to_be_enabled(timeout=30000)
        expect(d.locator('input').nth(1)).to_have_value('205/55R16')
        expect(d.locator('input').nth(2)).to_have_value('1225')
        click('Close dialog')
        click('Choose by surface')
        d.locator('select').first.select_option('Field')
        d.get_by_role('button',name='Related applications').click()
        expect(p.locator('.care-current')).to_contain_text('Field')
        check_width()
        p.evaluate("sessionStorage.setItem('hmtp:session','admin')")
        go('/erp/#tyre-care')
        click('Product library')
        sku=p.get_by_label('Product & size').input_value()
        p.locator('input[type=file]').first.set_input_files(['public/spin/'+str(i)+'.webp' for i in [0,25,50,75]])
        expect(p.get_by_text("Remove 4 frames")).to_be_visible()
        click('360° view')
        click('Play spin')
        click('Pause spin')
        click('Add document')
        d.locator('[name=docType]').select_option('Tyre label')
        fill(title='Sample label',link='https://example.org/test',noise=70)
        for k in ['grip','efficiency']:
            d.locator('[name='+k+']').select_option('B')
        submit('Publish document')
        expect(p.get_by_text('70 dB')).to_be_visible()
        click('Verify fitment')
        fill(make='Example',model='Test loader',year=2022,through=2025,variant='Lite',source='Fictional test')
        submit('Verify fitment')
        go('/store/?sku='+sku)
        expect(d.get_by_text('70 dB')).to_be_visible()
        click('360° view')
        expect(d.get_by_text('Product photos',exact=False)).to_be_visible()
        click('Vehicle preview')
        d.locator('.care-scene').click()
        click('Show original')
        click('Show overlay')
        click('Close dialog')
        click('Match my vehicle')
        for i,option in enumerate(['Example','Test loader','2023']):
            d.locator('select').nth(i).select_option(option)
        d.locator('.care-match').click()
        expect(p.locator('.care-current')).to_contain_text('Test loader')
        go('/erp/#tyre-care')
        for name in ['Demand','Supplier quality','Age offers','TPMS','Dual wheels','Damage photos','Wear & hours','Product library']:
            click(name)
            check_width()
        click('Age offers')
        click('Schedule age offer')
        fill(rate=10,weeks=20,note='Test')
        submit('Schedule age offer')
        expect(p.get_by_text('Waiting for eligible stock')).to_be_visible()
        click('Supplier quality')
        click('Score batch')
        fill(quality=80,delivery=95,documents=95,note='Demo check')
        submit('Save score')
        expect(p.get_by_text('Demo check',exact=True)).to_be_visible()
        click('Wear & hours')
        click('Try sample fitment')
        submit('Try sample fitment')
        for meter,readings in [(850,'11,12,11'),(900,'10,11,10')]:
            click('New survey')
            fill(meter=meter,site="Test",readings=readings,limit=6,pressure=30,note='Test')
            submit('Save survey')
        p.get_by_label('Machine duty',exact=False).fill('8')
        expect(p.get_by_text('200 hours to review',exact=False)).to_be_visible()
        click('Schedule tyre review')
        fill(note='Schedule check')
        submit('Schedule tyre review')
        click('TPMS')
        click('Pair TPMS sensor')
        fill(code='TEST',low=25,high=34,source='test')
        submit('Pair TPMS sensor')
        click('Log pressure')
        fill(psi=22,temp=32,battery=80)
        submit('Log pressure')
        expect(p.locator('.care-tag.warn')).to_contain_text('Low')
        click('Damage photos')
        click('Add inspection photo')
        d.locator('[type=file]').set_input_files('public/spin/0.webp')
        d.locator('.care-pin').click()
        fill(note='Test')
        submit('Send for review')
        go('/erp/#dashboard')
        expect(p.get_by_text('Pressure alerts 1',exact=False)).to_be_visible()
        assert not errors,errors
        print(width,'tyre care, OCR, media, assisted shopping, workshop and planning passed')
    except Exception:
        print(p.url,p.locator('body').inner_text()[-300:],errors)
        raise
    finally:
        context.close()


with sync_playwright() as api:
    browser = api.chromium.launch(executable_path=os.environ.get('HMTP_CHROMIUM'))
    for width in [1280,390]:
        exercise(browser,width)
    browser.close()
