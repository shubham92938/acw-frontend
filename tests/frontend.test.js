import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { readFileSync, readdirSync } from 'node:fs';
import { services, erpModules } from '../src/data.js';

test('service routes and workspace modules have unique identifiers', () => {
  assert.equal(services.length, 7);
  assert.equal(new Set(services.map(s => s.slug)).size, services.length);
  assert.equal(new Set(erpModules.map(([id]) => id)).size, erpModules.length);
  assert.ok(erpModules.some(([id]) => id === 'materials'));
});

test('public navigation, quote preview and workspace tabs respond', async () => {
  const dom = new JSDOM('<!doctype html><div id="root"></div>', { url: 'http://localhost:5173/', pretendToBeVisual: true, runScripts: 'outside-only' });
  dom.window.scrollTo = () => {};
  const bundle = readdirSync('dist/assets').find(x => /^index-.*\.js$/.test(x));
  dom.window.eval(readFileSync(`dist/assets/${bundle}`, 'utf8'));
  const wait = () => new Promise(resolve => setTimeout(resolve, 80));
  const click = async element => { assert.ok(element); element.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true, cancelable: true, button: 0 })); await wait(); };
  try {
    await wait();
    assert.match(dom.window.document.body.textContent, /A better way to/);
    await click([...dom.window.document.querySelectorAll('a')].find(a => a.getAttribute('href') === '/services'));
    assert.match(dom.window.document.body.textContent, /Everything your home needs/);
    await click([...dom.window.document.querySelectorAll('a')].find(a => a.getAttribute('href') === '/quote'));
    assert.match(dom.window.document.body.textContent, /submissions are not connected/);
    const form = dom.window.document.querySelector('form');
    form.elements.name.value = 'A Customer'; form.elements.phone.value = '9999999999';
    form.elements.location.value = 'Indore'; form.elements.service.value = services[0].full;
    form.elements.message.value = 'A new home'; form.querySelector('[type=checkbox]').checked = true;
    form.dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true })); await wait();
    assert.match(dom.window.document.body.textContent, /has not been sent or saved/);
    dom.window.history.pushState({}, '', '/erp/materials'); dom.window.dispatchEvent(new dom.window.PopStateEvent('popstate')); await wait();
    assert.match(dom.window.document.body.textContent, /Frontend preview only/);
    const supply = [...dom.window.document.querySelectorAll('[role=tab]')].find(t => t.textContent === 'Actual supply');
    await click(supply);
    assert.equal(supply.getAttribute('aria-selected'), 'true');
  } finally { dom.window.close(); }
});
