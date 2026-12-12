import test from 'node:test';
import assert from 'node:assert/strict';
import { createSampleRecords } from '../src/workspace/sampleData.js';
import { buildWorkReport, customerProjects, customerProjectData, netProjectSupply, normalizeWhatsAppNumber } from '../src/workspace/customerReport.js';

test('customer data and draft financial records stay within the selected project and customer', () => {
  const records = createSampleRecords();
  records.invoices.push({ id:'mismatch', customerId:'sample-customer-2', projectId:'sample-project-1', name:'Other customer invoice' });
  assert.deepEqual(customerProjects(records, 'sample-customer-1').map(p => p.id), ['sample-project-1']);
  assert.equal(customerProjectData(records, 'sample-customer-1', 'sample-project-2'), null);
  assert.equal(customerProjectData(records, 'sample-customer-1', 'deleted'), null);
  records.projects.push({id:'second-home', customerId:'sample-customer-1', name:'Second home'});
  records.stages.push({id:'second-stage', projectId:'second-home', name:'Second home stage'});
  assert.equal(customerProjects(records, 'sample-customer-1').length, 2);
  assert.equal(customerProjectData(records, 'sample-customer-1', 'second-home').stages[0].name, 'Second home stage');
  const data = customerProjectData(records, 'sample-customer-1', 'sample-project-1');
  assert.equal(data.invoices.length, 1);
  assert.equal(netProjectSupply(data, 'sample-material-1'), 320);
  const text = buildWorkReport({ records, customer:records.customers[0], projectId:'sample-project-1', sections:{stages:true,work:true,materials:true,issues:true,charges:true}, note:'Please review' });
  assert.match(text, /Foundation: 100%/); assert.match(text, /planned 500 Bags, net supplied 320 Bags, remaining 180 Bags/);
  assert.match(text, /UNVERIFIED draft/); assert.match(text, /Illustrative material/); assert.match(text, /Please review/);
  assert.doesNotMatch(text, /Other customer invoice|Sample Terrace House|Front elevation|Sample transport expense/);
  assert.equal(buildWorkReport({records,customer:records.customers[0],projectId:'sample-project-2',sections:{}}), '');
  const none = buildWorkReport({records,customer:records.customers[1],projectId:'sample-project-2',sections:{work:true,materials:true,charges:true}});
  assert.match(none, /No daily work entries/); assert.match(none, /No material plans/); assert.match(none, /No draft line items/);
});

test('WhatsApp handoff needs an international number', () => {
  assert.equal(normalizeWhatsAppNumber('+91 98765-43210'), '919876543210');
  for (const input of ['9876543210','+0123456789','+91abc9876543210','+123','+1234567890123456','']) assert.equal(normalizeWhatsAppNumber(input), '');
});
