import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { readFileSync,readdirSync } from 'node:fs';
import { createExtendedSampleRecords } from '../src/workspace/extendedSampleData.js';
import { workspaceViews } from '../src/workspace/config.js';
import { searchPreviewRecords } from '../src/workspace/globalSearch.js';
const bundle=()=>readFileSync(`dist/assets/${readdirSync('dist/assets').find(x=>/^index-.*\.js$/.test(x))}`,'utf8');
const wait=()=>new Promise(r=>setTimeout(r,120));
const setup=url=>{const dom=new JSDOM('<!doctype html><div id="root"></div>',{url:`http://localhost:5173${url}`,pretendToBeVisual:true,runScripts:'outside-only'});dom.window.scrollTo=()=>{};dom.window.eval(bundle());return dom};
const button=(doc,label)=>[...doc.querySelectorAll('button')].find(e=>e.textContent.trim()===label);
const click=async(dom,e)=>{assert.ok(e);e.dispatchEvent(new dom.window.MouseEvent('click',{bubbles:true,cancelable:true,button:0}));await wait()};
const change=async(dom,e,v)=>{assert.ok(e);const p=e.tagName==='SELECT'?dom.window.HTMLSelectElement.prototype:dom.window.HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(p,'value').set.call(e,v);e.dispatchEvent(new dom.window.Event(e.tagName==='SELECT'?'change':'input',{bubbles:true}));await wait()};
test('large fictional dataset is independently created with consistent linked records',()=>{
 const data=createExtendedSampleRecords(); assert.equal(data.customers.length,32);assert.equal(data.projects.length,42);assert.ok(Object.values(data).flat().length>1500);
 const all=Object.values(data).flat();assert.equal(new Set(all.map(x=>x.id)).size,all.length);
 for(const view of Object.values(workspaceViews).flat()) for(const item of data[view.id]||[]) for(const f of view.fields.filter(f=>f.type==='relation'&&item[f.name])) assert.ok((data[f.source]||[]).some(r=>r.id===item[f.name]),`${view.id}.${f.name} invalid`);
 for(const key of ['estimates','invoices','payments','ledger']) for(const item of data[key]) assert.equal(data.projects.find(p=>p.id===item.projectId)?.customerId,item.customerId,`${key} customer mismatch`);
 for(const plan of data.materialPlans){const supplies=data.materialSupplies.filter(s=>s.projectId===plan.projectId&&s.materialId===plan.materialId);const net=supplies.reduce((sum,s)=>sum+(s.kind==='Return'?-1:1)*Number(s.quantity),0);assert.ok(net>=0);}
 assert.ok(data.customers.filter(c=>c.id.startsWith('demo-')).every(c=>c.name.startsWith('Demo ') && c.email.endsWith('@example.invalid') && c.phone==='0000000000'));
 data.customers[0].name='changed';assert.equal(createExtendedSampleRecords().customers[0].name,'Sample Customer A');
 assert.equal(searchPreviewRecords(data,'').length,0);const results=searchPreviewRecords(data,'Demo Residence 020');assert.ok(results.some(r=>r.type==='Project'));assert.ok(results.length<=12);
});
test('large demo is confirmation-gated and pagination survives resetting samples',async()=>{
 const dom=setup('/erp/customers'),d=dom.window.document;try{await wait();await click(dom,button(d,'Load large demo'));assert.match(d.querySelector('[role=dialog]').textContent,/replaces all current in-memory records/);await click(dom,button(d,'Replace with large demo'));assert.match(d.body.textContent,/Large fictional demo loaded/);assert.match(d.querySelector('.ws-toolbar').textContent,/32 preview records/);await click(dom,button(d,'Next'));await click(dom,button(d,'Next'));assert.match(d.querySelector('.ws-pagination').textContent,/Page 3 of 4/);await click(dom,button(d,'Restore samples'));await click(dom,button(d,'Replace with samples'));assert.match(d.querySelector('.ws-pagination').textContent,/Page 1 of 1/);assert.equal(d.querySelectorAll('.ws-customer-card').length,2);
 }finally{dom.window.close()}
});
test('global search opens correctly scoped drawing and file results, even on the same route',async()=>{
 const dom=setup('/erp'),d=dom.window.document;try{await wait();await click(dom,button(d,'Search workspace'));let search=d.querySelector('[aria-label="Search workspace records"]');await change(dom,search,'Ground floor plan');let result=[...d.querySelectorAll('.gs-results a')].find(e=>e.textContent.includes('Drawing'));assert.ok(result);await click(dom,result);assert.equal(dom.window.location.pathname,'/erp/designs');assert.equal(d.querySelector('[aria-label="Filter drawings by project"]').value,'sample-project-1');assert.match(d.querySelector('.dl-grid').textContent,/Ground floor plan/);assert.doesNotMatch(d.querySelector('.dl-grid').textContent,/Front elevation/);
 await click(dom,button(d,'Search workspace'));search=d.querySelector('[aria-label="Search workspace records"]');await change(dom,search,'Illustrative floor plan');result=[...d.querySelectorAll('.gs-results a')].find(e=>e.textContent.includes('Project file'));assert.ok(result);await click(dom,result);assert.equal(dom.window.location.pathname,'/erp/documents');assert.equal(d.querySelector('[aria-label="Filter project files"]').value,'sample-project-1');assert.match(d.querySelector('.pf-grid').textContent,/Illustrative floor plan/);assert.doesNotMatch(d.querySelector('.pf-grid').textContent,/Courtyard home concept/);
 await click(dom,button(d,'Search workspace'));await change(dom,d.querySelector('[aria-label="Search workspace records"]'),'Courtyard home concept');await click(dom,d.querySelector('.gs-results a'));assert.match(d.querySelector('.pf-grid').textContent,/Courtyard home concept/);assert.doesNotMatch(d.querySelector('.pf-grid').textContent,/Illustrative floor plan/);
 }finally{dom.window.close()}
});
test('project ownership cannot be changed while project records are linked',async()=>{
 const dom=setup('/erp/projects'),d=dom.window.document;try{await wait();await click(dom,button(d,'View'));await click(dom,button(d,'Edit'));await change(dom,d.querySelector('[name="customerId"]'),'sample-customer-2');d.querySelector('.ws-form').dispatchEvent(new dom.window.Event('submit',{bubbles:true,cancelable:true}));await wait();assert.match(d.querySelector('[role=alert]').textContent,/Remove linked project records/);
 }finally{dom.window.close()}
});
test('large demo renders every workspace module and project file filters paginate',async()=>{
 const dom=setup('/erp'),d=dom.window.document,errors=[];dom.window.addEventListener('error',event=>errors.push(event.message));
 try{await wait();await click(dom,button(d,'Load large demo'));await click(dom,button(d,'Replace with large demo'));for(const module of ['enquiries','customers','projects','designs','materials','site','labour','estimates','expenses','invoices','payments','communications','team','reports','documents','notifications','settings']){dom.window.history.pushState({},'',`/erp/${module}`);dom.window.dispatchEvent(new dom.window.PopStateEvent('popstate'));await wait();assert.ok(d.querySelector('.erp-heading h1'),`${module} heading missing`);assert.ok(d.querySelector('.erp-panel,.pf-panel,.cw-panel'),`${module} content missing`);}assert.deepEqual(errors,[]);
 dom.window.history.pushState({},'','/erp/documents');dom.window.dispatchEvent(new dom.window.PopStateEvent('popstate'));await wait();assert.equal(d.querySelectorAll('.pf-card').length,9);assert.match(d.querySelector('.pf-pagination').textContent,/Page 1 of 14/);await change(dom,d.querySelector('[aria-label="Search project files"]'),'Demo Illustrative plan 020');assert.equal(d.querySelectorAll('.pf-card').length,1);assert.match(d.querySelector('.pf-card').textContent,/Demo Residence 020/);await change(dom,d.querySelector('[aria-label="Filter project files by type"]'),'Quotation');assert.match(d.querySelector('.pf-empty').textContent,/No files match/);await change(dom,d.querySelector('[aria-label="Filter project files by type"]'),'Drawing');assert.equal(d.querySelectorAll('.pf-card').length,1);
 }finally{dom.window.close()}
});
