import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { readFileSync,readdirSync } from 'node:fs';
import { fileProblem } from '../src/workspace/projectFileValidation.js';
const bundle=()=>readFileSync(`dist/assets/${readdirSync('dist/assets').find(x=>/^index-.*\.js$/.test(x))}`,'utf8');
const wait=()=>new Promise(r=>setTimeout(r,100));
test('project file validation accepts supported preview files only',()=>{
  assert.equal(fileProblem(null,'Drawing'),'Choose a file to add.');
  assert.match(fileProblem({type:'application/pdf',size:1},'House image'),/JPG or PNG/);
  assert.match(fileProblem({type:'text/html',size:1},'Drawing'),/JPG, PNG or PDF/);
  assert.match(fileProblem({type:'image/png',size:5*1024*1024+1},'Drawing'),/5 MB/);
  assert.equal(fileProblem({type:'application/pdf',size:100},'Quotation'),'');
});
test('customer project files can be added, seen from sidebar, filtered and removed',async()=>{
  const dom=new JSDOM('<!doctype html><div id="root"></div>',{url:'http://localhost:5173/erp/customers/sample-customer-1',pretendToBeVisual:true,runScripts:'outside-only'});dom.window.scrollTo=()=>{};dom.window.eval(bundle());const doc=dom.window.document;
  const button=text=>[...doc.querySelectorAll('button')].find(el=>el.textContent.trim()===text);
  const click=async el=>{assert.ok(el);el.dispatchEvent(new dom.window.MouseEvent('click',{bubbles:true,cancelable:true,button:0}));await wait()};
  const change=async(el,value)=>{const proto=el.tagName==='SELECT'?dom.window.HTMLSelectElement.prototype:dom.window.HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(proto,'value').set.call(el,value);el.dispatchEvent(new dom.window.Event(el.tagName==='SELECT'?'change':'input',{bubbles:true}));await wait()};
  try{
    await wait();await click(button('Project files'));const library=()=>doc.querySelector('.pf-panel');assert.match(library().textContent,/Courtyard home concept/);assert.match(library().textContent,/Illustrative floor plan/);assert.match(library().textContent,/Sample quotation preview/);assert.doesNotMatch(library().textContent,/Terrace home concept/);assert.ok(library().querySelector('img[src="/images/home-hero.jpg"]'));
    await click(button('Add project file'));assert.equal(doc.querySelector('[aria-label="File project"]').value,'sample-project-1');assert.equal(doc.querySelectorAll('[aria-label="File project"] option').length,2);
    await change(doc.querySelector('[aria-label="File type"]'),'Quotation');await change(doc.querySelector('[aria-label="File title"]'),'My draft file');const file=new dom.window.File(['example'],'quote.pdf',{type:'application/pdf'});const input=doc.querySelector('[aria-label="Project file"]');Object.defineProperty(input,'files',{value:[file],configurable:true});input.dispatchEvent(new dom.window.Event('change',{bubbles:true}));await wait();doc.querySelector('.pf-form').dispatchEvent(new dom.window.Event('submit',{bubbles:true,cancelable:true}));await wait();assert.match(library().textContent,/My draft file/);
    await click(doc.querySelector('a[href="/erp/documents"]'));assert.match(library().textContent,/My draft file/);await change(doc.querySelector('[aria-label="Filter project files"]'),'sample-project-2');assert.match(library().textContent,/Terrace home concept/);assert.doesNotMatch(library().textContent,/My draft file|Courtyard home concept/);await change(doc.querySelector('[aria-label="Filter project files"]'),'sample-project-1');
    const card=[...doc.querySelectorAll('.pf-card')].find(el=>el.textContent.includes('My draft file'));await click([...card.querySelectorAll('button')].find(el=>el.textContent.includes('Remove')));await click([...card.querySelectorAll('button')].find(el=>el.textContent.includes('Confirm remove')));assert.doesNotMatch(library().textContent,/My draft file/);
  }finally{dom.window.close()}
});
