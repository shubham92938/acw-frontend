import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { readFileSync, readdirSync } from 'node:fs';
const bundle = () => readFileSync(`dist/assets/${readdirSync('dist/assets').find(x=>/^index-.*\.js$/.test(x))}`, 'utf8');
const delay = () => new Promise(r=>setTimeout(r,100));
test('customer cards open scoped workspace and report sharing requires review', async () => {
  const dom = new JSDOM('<!doctype html><div id="root"></div>',{url:'http://localhost:5173/erp/customers',pretendToBeVisual:true,runScripts:'outside-only'});
  dom.window.scrollTo=()=>{}; dom.window.eval(bundle()); const doc=dom.window.document;
  const text=(selector,value)=>[...doc.querySelectorAll(selector)].find(e=>e.textContent.trim()===value);
  const click=async el=>{assert.ok(el);el.dispatchEvent(new dom.window.MouseEvent('click',{bubbles:true,cancelable:true,button:0}));await delay();};
  const change=async (el,value)=>{assert.ok(el);const proto=el.tagName==='TEXTAREA'?dom.window.HTMLTextAreaElement.prototype:el.tagName==='SELECT'?dom.window.HTMLSelectElement.prototype:dom.window.HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(proto,'value').set.call(el,value);el.dispatchEvent(new dom.window.Event(el.tagName==='SELECT'?'change':'input',{bubbles:true}));await delay();};
  try {
    await delay(); assert.equal(doc.querySelectorAll('.ws-customer-card').length,2); await click(doc.querySelector('.ws-customer-card-link'));
    assert.equal(dom.window.location.pathname,'/erp/customers/sample-customer-1'); assert.match(doc.querySelector('.cw-page').textContent,/Sample Courtyard Home/); assert.doesNotMatch(doc.querySelector('.cw-page').textContent,/Sample Terrace House/);
    await click(text('button','House designs')); assert.match(doc.querySelector('.cw-page').textContent,/Ground floor plan/); assert.doesNotMatch(doc.querySelector('.cw-page').textContent,/Front elevation/); await click(doc.querySelector('.cw-record summary')); assert.match(doc.querySelector('.cw-record').textContent,/No drawing file attached/);
    await click(text('button','Materials')); assert.match(doc.querySelector('.cw-table').textContent,/320/); assert.match(doc.querySelector('.cw-table').textContent,/180/);
    await click(text('button','Work report')); const preview=doc.querySelector('[aria-label="Message preview"]'); assert.match(preview.value,/Foundation: 100%/); assert.doesNotMatch(preview.value,/SAMPLE-INV/);
    const charge=[...doc.querySelectorAll('.cw-checks label')].find(x=>x.textContent.includes('Unverified')).querySelector('input'); await click(charge); assert.match(preview.value,/SAMPLE-INV/);
    await change(preview,preview.value+'\nReviewed note'); await change(doc.querySelector('input[type=tel]'),'+91 98765 43210'); assert.ok(doc.querySelector('.cw-share button[disabled]')); await click(doc.querySelector('.cw-confirm input'));
    const link=doc.querySelector('.cw-share a'); assert.ok(link); assert.match(link.href,/^https:\/\/wa\.me\/919876543210\?text=/); assert.match(decodeURIComponent(link.href),/Reviewed note/);
    await change(preview,preview.value+' changed'); assert.equal(doc.querySelector('.cw-share a'),null); assert.ok(doc.querySelector('.cw-share button[disabled]'));
    await click(doc.querySelector('.cw-back')); await click(doc.querySelectorAll('.ws-customer-card-link')[1]); await click(text('button','Site work')); assert.match(doc.querySelector('.cw-page').textContent,/Design review/); assert.doesNotMatch(doc.querySelector('.cw-page').textContent,/Foundation/);
    dom.window.history.pushState({},'', '/erp/customers/missing'); dom.window.dispatchEvent(new dom.window.PopStateEvent('popstate')); await delay(); assert.match(doc.body.textContent,/Customer not found/);
  } finally {dom.window.close();}
});

test('a customer without projects gets a useful empty state', async () => {
  const dom=new JSDOM('<!doctype html><div id="root"></div>',{url:'http://localhost:5173/erp/customers',pretendToBeVisual:true,runScripts:'outside-only'});
  dom.window.scrollTo=()=>{}; dom.window.eval(bundle()); const doc=dom.window.document;
  const byText=(sel,value)=>[...doc.querySelectorAll(sel)].find(e=>e.textContent.trim()===value);
  const click=async el=>{assert.ok(el);el.dispatchEvent(new dom.window.MouseEvent('click',{bubbles:true,cancelable:true,button:0}));await delay();};
  const set=(name,value)=>{const el=doc.querySelector(`[name="${name}"]`);const proto=el.tagName==='SELECT'?dom.window.HTMLSelectElement.prototype:dom.window.HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(proto,'value').set.call(el,value);el.dispatchEvent(new dom.window.Event(el.tagName==='SELECT'?'change':'input',{bubbles:true}));};
  try {
    await delay(); await click(byText('button','Add customer'));set('name','No Project Customer');set('phone','1234567890');set('status','Active');doc.querySelector('.ws-form').dispatchEvent(new dom.window.Event('submit',{bubbles:true,cancelable:true}));await delay();
    const card=[...doc.querySelectorAll('.ws-customer-card')].find(el=>el.textContent.includes('No Project Customer'));await click(card.querySelector('a'));assert.match(doc.querySelector('.cw-page').textContent,/No linked projects/);
    await click(byText('button','House designs'));assert.match(doc.querySelector('.cw-page').textContent,/has no projects/);await click(byText('button','Work report'));assert.ok(doc.querySelector('[aria-label="Message preview"]').disabled);assert.ok(doc.querySelector('.cw-share button[disabled]'));
  } finally {dom.window.close();}
});
