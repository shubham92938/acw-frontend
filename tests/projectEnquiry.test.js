import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
const bundle=()=>readFileSync(`dist/assets/${readdirSync('dist/assets').find(x=>/^index-.*\.js$/.test(x))}`,'utf8');
const wait=()=>new Promise(resolve=>setTimeout(resolve,100));

test('detailed project enquiry previews area, budget and materials without sending',async()=>{
  const dom=new JSDOM('<!doctype html><div id="root"></div>',{url:'http://localhost:5173/quote',pretendToBeVisual:true,runScripts:'outside-only'});
  dom.window.scrollTo=()=>{};dom.window.eval(bundle());const doc=dom.window.document;
  try{
    await wait();const form=doc.querySelector('form');
    const set=(name,value)=>{form.elements[name].value=value;};
    set('name','Example');set('phone','9999999999');set('location','Example City');set('service','Complete house construction');set('plotArea','1500');set('builtArea','2200');set('floors','Ground + 1');set('budget','₹40–60 lakh');set('materials','Cement and steel');set('materialQuantity','100 bags');set('materialBudget','50000');set('message','A family home');form.querySelector('input[type=checkbox]').checked=true;
    form.dispatchEvent(new dom.window.Event('submit',{bubbles:true,cancelable:true}));await wait();
    const summary=doc.querySelector('[aria-label="Enquiry summary"]').value;
    for(const expected of ['Plot area (sq ft): 1500','Total built-up area (sq ft): 2200','Planned floors: Ground + 1','Material requirements: Cement and steel','Material quantity and unit: 100 bags','Material budget (₹): 50000','Not sent or saved'])assert.ok(summary.includes(expected),expected);
    assert.match(doc.body.textContent,/has not been sent or saved/);
    const field=form.elements.materials;Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype,'value').set.call(field,'Bricks');field.dispatchEvent(new dom.window.Event('input',{bubbles:true}));await wait();assert.equal(doc.querySelector('[aria-label="Enquiry summary"]'),null);
  }finally{dom.window.close();}
});
test('new concept visuals exist locally',()=>{for(const file of ['public/images/home-hero.jpg','public/images/planning.jpg'])assert.ok(existsSync(file));});
