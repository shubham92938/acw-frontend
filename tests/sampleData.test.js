import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { readFileSync, readdirSync } from 'node:fs';
import { createSampleRecords } from '../src/workspace/sampleData.js';
import { workspaceViews } from '../src/workspace/config.js';
import { sampleGallery } from '../src/sampleGallery.js';

const wait = () => new Promise(resolve => setTimeout(resolve, 80));
const script = () => readFileSync(`dist/assets/${readdirSync('dist/assets').find(x => /^index-.*\.js$/.test(x))}`, 'utf8');
const createDom = url => { const dom = new JSDOM('<!doctype html><div id="root"></div>', { url, pretendToBeVisual:true, runScripts:'outside-only' }); dom.window.scrollTo = () => {}; dom.window.eval(script()); return dom; };
const click = async (dom, element) => { assert.ok(element); element.dispatchEvent(new dom.window.MouseEvent('click',{bubbles:true,cancelable:true,button:0})); await wait(); };
const button = (dom, label) => [...dom.window.document.querySelectorAll('button')].find(el => el.textContent.trim() === label);

test('sample records have valid links and fresh independent copies', () => {
  const records = createSampleRecords();
  const ids = Object.values(records).flat().map(record => record.id);
  assert.equal(ids.length, new Set(ids).size);
  for (const view of Object.values(workspaceViews).flat()) {
    for (const item of records[view.id] || []) {
      for (const field of view.fields.filter(field => field.type === 'relation' && item[field.name])) {
        assert.ok((records[field.source] || []).some(other => other.id === item[field.name]), `${view.id}.${field.name} links to an existing example`);
      }
    }
  }
  const cement = records.materialSupplies.filter(item => item.materialId === 'sample-material-1').reduce((total,item) => total + (item.kind === 'Return' ? -1 : 1) * Number(item.quantity),0);
  assert.equal(cement, 320);
  assert.equal(Number(records.materialPlans[0].quantity) - cement,180);
  records.customers[0].name = 'Changed';
  assert.equal(createSampleRecords().customers[0].name, 'Sample Customer A');
  for (const item of Object.values(sampleGallery).flat()) assert.ok(item.image && item.service);
});

test('samples can be cleared and restored only after confirmation', async () => {
  const dom = createDom('http://localhost:5173/erp/materials');
  try {
    await wait();
    assert.match(dom.window.document.body.textContent,/fictional samples/i);
    assert.match(dom.window.document.querySelector('tbody').textContent,/Cement/);
    await click(dom,button(dom,'Project plans'));
    let row = dom.window.document.querySelector('tbody tr').textContent;
    assert.match(row,/500/); assert.match(row,/320/); assert.match(row,/180/);
    await click(dom,button(dom,'Clear preview')); await click(dom,button(dom,'Cancel'));
    assert.match(dom.window.document.querySelector('tbody').textContent,/500/);
    await click(dom,button(dom,'Clear preview')); await click(dom,button(dom,'Clear all preview records'));
    assert.equal(dom.window.document.querySelector('tbody'),null);
    await click(dom,button(dom,'Restore samples')); await click(dom,button(dom,'Replace with samples'));
    assert.match(dom.window.document.querySelector('tbody').textContent,/500/);
  } finally {dom.window.close();}
});

test('public examples are labelled and filterable', async () => {
  const dom = createDom('http://localhost:5173/projects');
  try {
    await wait();
    assert.match(dom.window.document.body.textContent,/Illustrative examples only/);
    assert.equal(dom.window.document.querySelectorAll('.sample-card').length,3);
    await click(dom,button(dom,'Construction'));
    assert.equal(dom.window.document.querySelectorAll('.sample-card').length,1);
    assert.match(dom.window.document.querySelector('.sample-card').textContent,/Home under construction/);
    assert.match(dom.window.document.querySelector('.sample-card a').getAttribute('href'),/^\/quote\?service=/);
  } finally {dom.window.close();}
});
