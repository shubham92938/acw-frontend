import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { readFileSync,readdirSync } from 'node:fs';
const bundle=()=>readFileSync(`dist/assets/${readdirSync('dist/assets').find(x=>/^index-.*\.js$/.test(x))}`,'utf8');
const wait=()=>new Promise(r=>setTimeout(r,100));
test('dashboard uses preview records and links project to the right customer workspace',async()=>{
  const dom=new JSDOM('<!doctype html><div id="root"></div>',{url:'http://localhost:5173/erp',pretendToBeVisual:true,runScripts:'outside-only'});dom.window.scrollTo=()=>{};dom.window.eval(bundle());const doc=dom.window.document;
  const click=async el=>{assert.ok(el);el.dispatchEvent(new dom.window.MouseEvent('click',{bubbles:true,cancelable:true,button:0}));await wait();};
  try{await wait();assert.match(doc.querySelector('.dash-table').textContent,/Sample Courtyard Home/);assert.match(doc.querySelector('.dash-table').textContent,/RCC structure/);assert.match(doc.querySelector('.dash').textContent,/Temporary preview records/);await click(doc.querySelector('.dash-project-link'));assert.equal(dom.window.location.pathname,'/erp/customers/sample-customer-1');assert.equal(doc.querySelector('[aria-label="Project scope"]').value,'sample-project-1');assert.match(doc.querySelector('.cw-snapshot').textContent,/Foundation/);assert.match(doc.querySelector('.cw-snapshot').textContent,/320/);assert.doesNotMatch(doc.querySelector('.cw-page').textContent,/Sample Terrace House/);
  }finally{dom.window.close();}
});
test('dashboard presents empty states when preview data is cleared',async()=>{const dom=new JSDOM('<!doctype html><div id="root"></div>',{url:'http://localhost:5173/erp',pretendToBeVisual:true,runScripts:'outside-only'});dom.window.scrollTo=()=>{};dom.window.eval(bundle());const doc=dom.window.document;const button=text=>[...doc.querySelectorAll('button')].find(el=>el.textContent.trim()===text);try{await wait();button('Clear preview').click();await wait();button('Clear all preview records').click();await wait();assert.match(doc.querySelector('.dash').textContent,/No projects yet/);assert.match(doc.querySelector('.dash').textContent,/No daily work entries/);assert.match(doc.querySelector('.dash').textContent,/No enquiry preview records/);}finally{dom.window.close();}});
