"""Controlled interview, approved offer, acceptance and hire in the browser."""
import os
from playwright.sync_api import sync_playwright, expect
BASE='http://127.0.0.1:'+os.environ.get('HMTP_TEST_PORT','4589')
def exercise(browser,width):
    ctx=browser.new_context(viewport={'width':width,'height':850},reduced_motion='reduce')
    errors=[]
    ctx.on('page',lambda p:p.on('pageerror',lambda e:errors.append(str(e))))
    def btn(p,name):return p.get_by_role('button',name=name,exact=True).first
    def visit(role):
        p=ctx.new_page();p.goto(BASE+'/store/')
        p.evaluate("id=>sessionStorage.setItem('hmtp:session',id)",role)
        p.goto(BASE+'/erp/#payroll');p.wait_for_selector('h1')
        btn(p,'Recruitment').click()
        return p
    def act(p,name,values):
        btn(p,name).click();dlg=p.get_by_role('dialog');expect(dlg).to_be_visible()
        for key,value in values.items():
            f=dlg.locator('[name="'+key+'"]')
            if f.evaluate('(el)=>el.tagName')=='SELECT':f.select_option(str(value))
            else:f.fill(str(value))
        btn(dlg,name).click();expect(dlg).not_to_be_visible()
    def read(p,expr):return p.evaluate("()=>{const db=JSON.parse(localStorage.getItem('hmtp:commerce:1'));return "+expr+"}")
    def refresh(p):p.reload();btn(p,'Recruitment').click()
    try:
        hr=visit('hr')
        act(hr,'Create vacancy',{'role':'QA Fitter','department':'Operations','spots':1})
        job=read(hr,"db.ops.find(x=>x.kind==='vacancy'&&x.role==='QA Fitter').id")
        act(hr,'Add applicant',{'job':job,'name':'QA Candidate','contact':'Fictional contact','workflow':'Controlled'})
        applicant=read(hr,"db.ops.find(x=>x.kind==='candidate'&&x.name==='QA Candidate').id")
        act(hr,'Update application',{'stage':'Shortlisted','note':'QA shortlisted'})
        act(hr,'Schedule controlled interview',{'candidate':applicant,'panel':'QA panel','note':'QA schedule'})
        act(hr,'Record interview evaluation',{'score':85,'outcome':'Pass','note':'QA interview'})
        admin=visit('admin')
        act(admin,'Review interview evaluation',{'decision':'Approved','note':'QA independent'})
        refresh(hr)
        act(hr,'Propose controlled employment offer',{'candidate':applicant,'site':'Yard','contract':'Permanent','basis':'Monthly','salary':100000,'rate':500,'allowance':0,'standard':8,'roster':'Day','note':'QA offer'})
        refresh(admin)
        act(admin,'Review controlled employment offer',{'decision':'Approved','note':'QA independent offer'})
        refresh(hr)
        act(hr,'Record candidate offer response',{'response':'Accepted','note':'QA recorded acceptance'})
        btn(hr,'Hire').click();dlg=hr.get_by_role('dialog')
        dlg.locator('[name="code"]').fill('QA-HIRE')
        dlg.locator('[name="note"]').fill('Accepted demo offer')
        btn(dlg,'Register employee').click();expect(dlg).not_to_be_visible()
        assert read(hr,"db.ops.find(x=>x.kind==='candidate'&&x.name==='QA Candidate').stage")=='Hired'
        assert read(hr,"db.ops.find(x=>x.kind==='employmentOffer').status")=='Converted'
        assert hr.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
        assert not errors,errors
        print(width,'controlled interview, offer, acceptance and hire passed')
    finally:ctx.close()
with sync_playwright() as api:
    browser=api.chromium.launch(executable_path=os.environ.get('HMTP_CHROMIUM'))
    for width in [1280,390]:exercise(browser,width)
    browser.close()
