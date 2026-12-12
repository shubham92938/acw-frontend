import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { readFileSync, readdirSync } from 'node:fs';

const bundle = () => readFileSync(`dist/assets/${readdirSync('dist/assets').find(x => /^index-.*\.js$/.test(x))}`, 'utf8');
const delay = () => new Promise(resolve => setTimeout(resolve, 80));

test('temporary customer, project and material planning workflow', async () => {
  const dom = new JSDOM('<!doctype html><div id="root"></div>', { url:'http://localhost:5173/erp/customers', pretendToBeVisual:true, runScripts:'outside-only' });
  dom.window.scrollTo = () => {};
  dom.window.eval(bundle());
  const doc = dom.window.document;
  const byText = (selector, value) => [...doc.querySelectorAll(selector)].find(el => el.textContent.trim() === value);
  async function click(el) { assert.ok(el, 'expected button or link'); el.dispatchEvent(new dom.window.MouseEvent('click',{bubbles:true,cancelable:true,button:0})); await delay(); }
  async function navigate(path) { dom.window.history.pushState({},'',path); dom.window.dispatchEvent(new dom.window.PopStateEvent('popstate')); await delay(); }
  function set(name, value) { const el = doc.querySelector(`[name="${name}"]`); assert.ok(el, `missing field ${name}`); const proto = el.tagName === 'SELECT' ? dom.window.HTMLSelectElement.prototype : el.tagName === 'TEXTAREA' ? dom.window.HTMLTextAreaElement.prototype : dom.window.HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(proto,'value').set.call(el,value); el.dispatchEvent(new dom.window.Event(el.tagName === 'SELECT' ? 'change' : 'input',{bubbles:true})); }
  async function save() { const form = doc.querySelector('.ws-form'); assert.ok(form); form.dispatchEvent(new dom.window.Event('submit',{bubbles:true,cancelable:true})); await delay(); }
  try {
    await delay();
    await click(byText('button','Clear preview')); await click(byText('button','Clear all preview records'));
    await click(byText('button','Add customer')); set('name','Sample customer'); set('phone','9999999999'); set('status','Active'); await save();
    assert.match(doc.body.textContent,/Sample customer/);
    await navigate('/erp/projects'); await click(byText('button','Add project'));
    set('name','Sample home'); set('customerId',doc.querySelector('[name=customerId] option:nth-child(2)').value); set('type','Residential'); set('location','Sample city'); set('status','Planning'); await save();
    assert.match(doc.body.textContent,/Sample home/);
    await navigate('/erp/materials'); await click(byText('button','Add material'));
    set('name','Cement'); set('category','Binder'); set('unit','Bags'); set('status','Active'); await save();
    await click(byText('button','Project plans')); await click(byText('button','Add material plan'));
    set('projectId',doc.querySelector('[name=projectId] option:nth-child(2)').value); set('materialId',doc.querySelector('[name=materialId] option:nth-child(2)').value); set('quantity','100'); set('rate','380'); await save();
    assert.match(doc.querySelector('tbody').textContent,/100/);
    await click(byText('button','Actual supply')); await click(byText('button','Add supply record'));
    set('projectId',doc.querySelector('[name=projectId] option:nth-child(2)').value); set('materialId',doc.querySelector('[name=materialId] option:nth-child(2)').value); set('kind','Delivery'); set('quantity','40'); set('date','2026-12-09'); await save();
    await click(byText('button','Project plans')); const cells = [...doc.querySelectorAll('tbody td')].map(el=>el.textContent.trim());
    assert.ok(cells.includes('40')); assert.ok(cells.includes('60'));
    await click(byText('button','Actual supply')); await click(byText('button','Add supply record'));
    set('projectId',doc.querySelector('[name=projectId] option:nth-child(2)').value); set('materialId',doc.querySelector('[name=materialId] option:nth-child(2)').value); set('kind','Return'); set('quantity','41'); set('date','2026-12-09'); await save();
    assert.match(doc.querySelector('[role=alert]').textContent,/cannot exceed/);
    await click(doc.querySelector('[aria-label="Close dialog"]'));
    await navigate('/erp/designs'); await click(byText('button','Table')); await click(byText('button','Add drawing'));
    set('projectId',doc.querySelector('[name=projectId] option:nth-child(2)').value); set('name','Ground plan'); set('floor','Ground floor'); set('category','Architectural'); set('version','1.0'); set('status','Approved'); await save();
    await click(byText('button','View')); assert.equal(byText('button','Edit').disabled,true); assert.equal(byText('button','Remove').disabled,true);
    await click(byText('button','Create revision')); assert.equal(doc.querySelector('[name=projectId]').disabled,true); set('version','1.0'); await save(); assert.match(doc.querySelector('[role=alert]').textContent,/version already exists/);
    set('version','1.1'); await save(); assert.equal(doc.querySelectorAll('tbody tr').length,2);
    await click(doc.querySelectorAll('tbody button')[1]);await click(byText('button','Submit for review'));await click(byText('button','Confirm under review'));
    await click(byText('button','Request revision'));const reviewForm=doc.querySelector('.ws-review-form');reviewForm.dispatchEvent(new dom.window.Event('submit',{bubbles:true,cancelable:true}));await delay();assert.ok(doc.querySelector('.ws-review-form'));
    const reviewNote=doc.querySelector('.ws-review-form textarea');Object.getOwnPropertyDescriptor(dom.window.HTMLTextAreaElement.prototype,'value').set.call(reviewNote,'Adjust the layout');reviewNote.dispatchEvent(new dom.window.Event('input',{bubbles:true}));await click(byText('button','Confirm revision requested'));assert.match(doc.querySelector('.ws-history').textContent,/Adjust the layout/);
    await click(byText('button','Submit for review'));await click(byText('button','Confirm under review'));await click(byText('button','Approve'));await click(byText('button','Confirm approved'));assert.equal(byText('button','Edit').disabled,true);
    await click(doc.querySelector('[aria-label="Close dialog"]'));await click(byText('button','Approvals'));await click(byText('button','Add approval note'));set('projectId',doc.querySelector('[name=projectId] option:nth-child(2)').value);set('designId',doc.querySelector('[name=designId] option:nth-child(2)').value);set('reviewer','Reviewer');set('status','Revision Requested');await save();assert.match(doc.querySelector('[role=alert]').textContent,/Add a reason/);set('decision','Revise drawing');await save();assert.match(doc.querySelector('tbody').textContent,/Reviewer/);
    await navigate('/erp/reports');const reportSelect=doc.querySelector('.ws-report-filters select');Object.getOwnPropertyDescriptor(dom.window.HTMLSelectElement.prototype,'value').set.call(reportSelect,'materials');reportSelect.dispatchEvent(new dom.window.Event('change',{bubbles:true}));await delay();assert.match(doc.querySelector('.ws-report tbody').textContent,/60/);assert.match(doc.querySelector('.ws-report').textContent,/No official/i);
    await navigate('/erp'); assert.match(doc.body.textContent,/Temporary preview records/);
  } finally { dom.window.close(); }
});

test('every workspace module exposes its own preview form', async () => {
  const { erpModules } = await import('../src/data.js');
  const dom = new JSDOM('<!doctype html><div id="root"></div>', { url:'http://localhost:5173/erp', pretendToBeVisual:true, runScripts:'outside-only' });
  dom.window.scrollTo = () => {}; dom.window.eval(bundle());
  try {
    await delay();
    for (const [id] of erpModules.filter(([id]) => id !== 'dashboard')) {
      dom.window.history.pushState({}, '', `/erp/${id}`); dom.window.dispatchEvent(new dom.window.PopStateEvent('popstate')); await delay();
      const button = dom.window.document.querySelector('.ws-heading button');
      assert.ok(button, `${id} has a create action`);
      button.dispatchEvent(new dom.window.MouseEvent('click', { bubbles:true, cancelable:true, button:0 })); await delay();
      assert.ok(dom.window.document.querySelector('.ws-form'), `${id} form opens`);
      dom.window.document.querySelector('[aria-label="Close dialog"]').click(); await delay();
    }
  } finally { dom.window.close(); }
});

test('linked workspaces, bulk attendance and itemised drafts stay in the preview', async () => {
  const dom = new JSDOM('<!doctype html><div id="root"></div>', { url:'http://localhost:5173/erp/customers', pretendToBeVisual:true, runScripts:'outside-only' });
  dom.window.scrollTo = () => {}; dom.window.eval(bundle());
  const doc=dom.window.document;
  const text=(selector,value)=>[...doc.querySelectorAll(selector)].find(el=>el.textContent.trim()===value);
  const click=async el=>{assert.ok(el);el.dispatchEvent(new dom.window.MouseEvent('click',{bubbles:true,cancelable:true,button:0}));await delay();};
  const go=async path=>{dom.window.history.pushState({},'',path);dom.window.dispatchEvent(new dom.window.PopStateEvent('popstate'));await delay();};
  const change=(el,value)=>{assert.ok(el);let proto=el.tagName==='SELECT'?dom.window.HTMLSelectElement.prototype:dom.window.HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(proto,'value').set.call(el,value);el.dispatchEvent(new dom.window.Event(el.tagName==='SELECT'?'change':'input',{bubbles:true}));};
  const set=(name,value)=>change(doc.querySelector(`[name="${name}"]`),value);
  const save=async()=>{doc.querySelector('.ws-form').dispatchEvent(new dom.window.Event('submit',{bubbles:true,cancelable:true}));await delay();};
  try {
    await delay(); await click(text('button','Clear preview')); await click(text('button','Clear all preview records')); await click(text('button','Add customer'));set('name','Customer A');set('phone','9999999999');set('status','Active');await save();
    await go('/erp/projects');await click(text('button','Add project'));set('name','House A');set('customerId',doc.querySelector('[name=customerId] option:nth-child(2)').value);set('type','Residential');set('location','Test');set('status','Planning');await save();
    await go('/erp/customers');await click(text('button','View'));await click([...doc.querySelectorAll('[role=tab]')].find(el=>el.textContent.includes('Projects')));assert.match(doc.querySelector('.ws-related-list').textContent,/House A/);await click(doc.querySelector('[aria-label="Close dialog"]'));
    await go('/erp/labour');await click(text('button','Add worker'));set('name','Worker A');set('status','Active');await save();await click(text('button','Attendance'));await click(text('button','Bulk attendance'));
    set('bulkProject',doc.querySelector('[name=bulkProject] option:nth-child(2)').value);set('bulkDate','2026-12-09');await delay();change(doc.querySelector('[aria-label="Status for Worker A"]'),'Present');await save();assert.match(doc.querySelector('tbody').textContent,/Present/);
    await click(text('button','Bulk attendance'));set('bulkProject',doc.querySelector('[name=bulkProject] option:nth-child(2)').value);set('bulkDate','2026-12-09');await delay();change(doc.querySelector('[aria-label="Status for Worker A"]'),'Half Day');await save();assert.match(doc.querySelector('[role=alert]').textContent,/Confirm replacement/);await click(doc.querySelector('.ws-bulk-confirm input'));await save();assert.equal(doc.querySelectorAll('tbody tr').length,1);assert.match(doc.querySelector('tbody').textContent,/Half Day/);
    await go('/erp/invoices');await click(text('button','Add invoice draft'));set('name','Draft 1');set('customerId',doc.querySelector('[name=customerId] option:nth-child(2)').value);set('projectId',doc.querySelector('[name=projectId] option:nth-child(2)').value);set('category','Material');await save();assert.match(doc.querySelector('[role=alert]').textContent,/at least one line item/);
    await click(text('button','Add line item'));change(doc.querySelector('[aria-label="Item 1 description"]'),'Cement');change(doc.querySelector('[aria-label="Item 1 quantity"]'),'10');change(doc.querySelector('[aria-label="Item 1 unit"]'),'bags');change(doc.querySelector('[aria-label="Item 1 rate"]'),'400');await save();await click(text('button','View'));assert.match(doc.querySelector('.ws-item-summary').textContent,/Cement/);assert.match(doc.querySelector('.ws-item-summary').textContent,/No totals are calculated/);
  } finally {dom.window.close();}
});
