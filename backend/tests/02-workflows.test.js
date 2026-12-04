import { test, before, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import { setup, teardown, reset, createUser, login, agent, models } from './helpers.js';

before(setup);
after(teardown);

const PNG = Buffer.from('89504E470D0A1A0A0000000D49484452000000010000000108060000001F15C4890000000D49444154789C6360000002000154A24F5D0000000049454E44AE426082', 'hex');

let owner; let o; let customerId; let projectId;

describe('Workflow A — public enquiry → ERP → customer → project', () => {
  test('public enquiry is validated, saved with a unique reference and visible in ERP', async () => {
    await reset();
    owner = await createUser({ email: 'owner@acw.test' });
    o = await login(owner);
    const pub = await agent();
    const bad = await pub.raw.post('/api/v1/public/enquiries').send({ name: 'A', phone: '123', consent: true });
    assert.equal(bad.status, 422);
    const spam = await pub.raw.post('/api/v1/public/enquiries').send({ name: 'Bot', phone: '9876543210', consent: true, website: 'http://spam' });
    assert.equal(spam.status, 422);
    const okRes = await pub.raw.post('/api/v1/public/enquiries').send({ name: 'Suresh Patel', phone: '98765 43210', email: 'suresh@example.com', service: 'Residential Construction', location: 'Vijay Nagar, Indore', plotSize: '30x50', budgetRange: '₹40–60 lakh', description: 'G+1 house', consent: true, formStartedAt: Date.now() - 10000 });
    assert.equal(okRes.status, 201);
    assert.match(okRes.body.data.reference, /^ENQ-\d{4}-\d{4}$/);
    const dupe = await pub.raw.post('/api/v1/public/enquiries').send({ name: 'Suresh Patel', phone: '9876543210', consent: true });
    assert.equal(dupe.body.data.reference, okRes.body.data.reference, 'rapid duplicate returns same reference');
    const list = await o.get('/api/v1/enquiries');
    assert.equal(list.status, 200);
    assert.equal(list.body.data.length, 1);
    assert.equal(list.body.data[0].phoneNormalized, '9876543210');
    const notif = await o.get('/api/v1/notifications');
    assert.ok(notif.body.data.some((n) => n.type === 'enquiry'));
  });

  test('conversion detects duplicates and creates customer + project with default stages', async () => {
    const enq = (await o.get('/api/v1/enquiries')).body.data[0];
    await o.post('/api/v1/customers').send({ name: 'Suresh P', phone: '+91 9876543210' }).expect(201);
    const conflict = await o.post(`/api/v1/enquiries/${enq._id}/convert`).send({ createProject: true });
    assert.equal(conflict.status, 409);
    assert.equal(conflict.body.error.code, 'POSSIBLE_DUPLICATE');
    const conv = await o.post(`/api/v1/enquiries/${enq._id}/convert`).send({ confirmDuplicate: true, createProject: true, project: { name: 'Patel Residence G+1', projectType: 'residential_house', city: 'Indore' } });
    assert.equal(conv.status, 200, JSON.stringify(conv.body));
    customerId = conv.body.data.customer._id;
    projectId = conv.body.data.project._id;
    const stages = await o.get(`/api/v1/projects/${projectId}/stages`);
    assert.equal(stages.body.data.length, 16);
    const again = await o.post(`/api/v1/enquiries/${enq._id}/convert`).send({});
    assert.equal(again.status, 409);
  });

  test('project status transitions are enforced', async () => {
    const bad = await o.patch(`/api/v1/projects/${projectId}`).send({ status: 'handed_over' });
    assert.equal(bad.status, 400);
    for (const s of ['design', 'quotation', 'approved', 'in_progress']) {
      const r = await o.patch(`/api/v1/projects/${projectId}`).send({ status: s });
      assert.equal(r.status, 200, `${s}: ${JSON.stringify(r.body)}`);
    }
  });
});

describe('Workflow B — floor-wise design versions & approval', () => {
  let designId;
  test('upload, submit, request revision, new version, approve; old versions preserved', async () => {
    const up = await o.post('/api/v1/designs').field('project', projectId).field('title', 'Ground Floor Plan').field('category', 'floor_plan').field('floor', 'ground').attach('files', PNG, 'gf.png');
    assert.equal(up.status, 201, JSON.stringify(up.body));
    designId = up.body.data._id;
    const fake = await o.post('/api/v1/designs').field('project', projectId).field('title', 'Fake').field('category', 'floor_plan').attach('files', Buffer.from('<script>alert(1)</script>'), 'x.png');
    assert.equal(fake.status, 415, 'content sniffing rejects non-image');
    assert.equal((await o.post(`/api/v1/designs/${designId}/actions`).send({ action: 'approve' })).status, 400, 'cannot approve a draft');
    assert.equal((await o.post(`/api/v1/designs/${designId}/actions`).send({ action: 'submit' })).status, 200);
    assert.equal((await o.post(`/api/v1/designs/${designId}/actions`).send({ action: 'request_revision' })).status, 422, 'note required');
    assert.equal((await o.post(`/api/v1/designs/${designId}/actions`).send({ action: 'request_revision', note: 'Move staircase' })).status, 200);
    const v2 = await o.post(`/api/v1/designs/${designId}/versions`).field('notes', 'Staircase moved').attach('files', PNG, 'gf-v2.png');
    assert.equal(v2.status, 201);
    assert.equal(v2.body.data.currentVersion, 'v1.1');
    await o.post(`/api/v1/designs/${designId}/actions`).send({ action: 'submit' }).expect(200);
    const appr = await o.post(`/api/v1/designs/${designId}/actions`).send({ action: 'approve', note: 'OK' });
    assert.equal(appr.body.data.status, 'approved');
    assert.equal(appr.body.data.approvedVersion, 'v1.1');
    const cust = await o.post(`/api/v1/designs/${designId}/customer-approval`).field('approved', 'true').field('approverName', 'Suresh Patel').field('method', 'in_person').field('date', '2026-12-01');
    assert.equal(cust.status, 200, JSON.stringify(cust.body));
    const full = await o.get(`/api/v1/designs/${designId}`);
    assert.equal(full.body.data.versions.length, 2);
    assert.ok(full.body.data.approvals.length >= 5);
    const ws = await o.get(`/api/v1/designs/workspace/${projectId}`);
    assert.equal(ws.body.data.floors.ground.length, 1);
    const fileId = full.body.data.versions[0].files[0]._id;
    const file = await o.get(`/api/v1/files/${fileId}`);
    assert.equal(file.status, 200);
    assert.equal(file.headers['content-type'], 'image/png');
    const anon = await (await agent()).get(`/api/v1/files/${fileId}`);
    assert.equal(anon.status, 401, 'private file needs auth');
  });
});

describe('Workflow C — material plan vs actual supply (no inventory)', () => {
  let cementId; let steelId;
  test('catalogue rate change does not alter plan snapshot; remaining = planned − supplied', async () => {
    cementId = (await o.post('/api/v1/materials').send({ name: 'OPC 53 Cement', category: 'cement', unit: 'bag', currentRate: '410', brand: 'UltraTech' })).body.data._id;
    steelId = (await o.post('/api/v1/materials').send({ name: 'TMT Steel Fe500D', category: 'steel', unit: 'kg', currentRate: '68.50' })).body.data._id;
    const plan = await o.post(`/api/v1/material-plans/${projectId}/items`).send({ items: [{ material: cementId, plannedQty: '1200' }, { material: steelId, plannedQty: '8500', projectRate: '66' }] });
    assert.equal(plan.status, 201, JSON.stringify(plan.body));
    await o.post(`/api/v1/materials/${cementId}/rate`).send({ rate: '430', note: 'Market increase' }).expect(200);
    const sup1 = await o.post('/api/v1/material-supplies').field('project', projectId).field('material', cementId).field('quantity', '500').field('supplyDate', '2026-11-20').field('challanNumber', 'CH-101');
    assert.equal(sup1.status, 201, JSON.stringify(sup1.body));
    assert.equal(sup1.body.data.rate, 41000, 'uses locked project rate, not new catalogue rate');
    await o.post('/api/v1/material-supplies').field('project', projectId).field('material', cementId).field('quantity', '20').field('type', 'return').field('supplyDate', '2026-11-22').expect(201);
    const tooMuch = await o.post('/api/v1/material-supplies').field('project', projectId).field('material', steelId).field('quantity', '5').field('type', 'return').field('supplyDate', '2026-11-22');
    assert.equal(tooMuch.status, 422);
    await o.post('/api/v1/material-supplies').field('project', projectId).field('material', steelId).field('quantity', '9000').field('supplyDate', '2026-11-25').field('transportCharge', '1500').expect(201);
    const cmp = (await o.get(`/api/v1/material-plans/${projectId}`)).body.data;
    const cement = cmp.rows.find((r) => String(r.material) === cementId);
    assert.equal(cement.plannedQtyMilli, 1200000);
    assert.equal(cement.suppliedQtyMilli, 480000);
    assert.equal(cement.remainingQtyMilli, 720000);
    assert.equal(cement.projectRate, 41000);
    assert.equal(cement.currentCatalogueRate, 43000);
    const steel = cmp.rows.find((r) => String(r.material) === steelId);
    assert.equal(steel.overSupplied, true);
    assert.equal(steel.remainingQtyMilli, -500000);
    assert.equal(steel.suppliedValue, 9000 * 6600);
  });
});

describe('Workflow D — estimate versions, approval and conversion', () => {
  let estId;
  test('estimate snapshot, revision creates version, approval converts to plan/invoice', async () => {
    const e = await o.post('/api/v1/estimates').send({ title: 'Patel Residence — structure', customer: customerId, project: projectId, items: [
      { description: 'Design fee', section: 'architectural_design', quantity: 1, rate: '75000', taxPercent: '18' },
      { description: 'Bricks', section: 'materials', quantity: '25000', rate: '8.25' },
    ] });
    assert.equal(e.status, 201, JSON.stringify(e.body));
    estId = e.body.data._id;
    const v1 = e.body.data.versions[0];
    assert.equal(v1.totals.grandTotal, 7500000 + 1350000 + 20625000);
    await o.post(`/api/v1/estimates/${estId}/status`).send({ status: 'sent' }).expect(200);
    const rev = await o.put(`/api/v1/estimates/${estId}`).send({ items: [{ description: 'Design fee', section: 'architectural_design', quantity: 1, rate: '70000', taxPercent: '18' }] });
    assert.equal(rev.body.data.currentVersion, 2);
    assert.equal(rev.body.data.versions[0].totals.grandTotal, 7500000 + 1350000 + 20625000, 'v1 preserved');
    await o.post(`/api/v1/estimates/${estId}/status`).send({ status: 'approved', note: 'Accepted on call' }).expect(200);
    const inv = await o.post(`/api/v1/estimates/${estId}/to-invoice`).send({ sections: ['architectural_design'], category: 'design' });
    assert.equal(inv.status, 201, JSON.stringify(inv.body));
    assert.equal(inv.body.data.totals.grandTotal, 8260000);
    const pdf = await o.get(`/api/v1/estimates/${estId}/pdf`);
    assert.equal(pdf.headers['content-type'], 'application/pdf');
    assert.ok(pdf.body.length > 1000);
  });
});

describe('Workflow E — site operations', () => {
  test('DPR submit → approve updates stage; attendance bulk entry prevents duplicates; change request approval gate', async () => {
    const stage = (await o.get(`/api/v1/projects/${projectId}/stages`)).body.data.find((s) => s.name === 'Foundation');
    const d = await o.post('/api/v1/site/reports').field('project', projectId).field('date', '2026-12-02').field('workCompleted', 'Footing concrete poured for 12 columns').field('stage', stage._id).field('stageProgress', '40').field('labourCount', '14').attach('photos', PNG, 'site.png');
    assert.equal(d.status, 201, JSON.stringify(d.body));
    await o.post(`/api/v1/site/reports/${d.body.data._id}/review`).send({ action: 'approve' }).expect(200);
    const st = (await o.get(`/api/v1/projects/${projectId}/stages`)).body.data.find((s) => s.name === 'Foundation');
    assert.equal(st.progress, 40);
    assert.equal(st.status, 'in_progress');

    const w1 = (await o.post('/api/v1/labour').send({ name: 'Ramesh Mason', category: 'mason', dailyRate: '900', overtimeHourlyRate: '120', projects: [projectId] })).body.data;
    const w2 = (await o.post('/api/v1/labour').send({ name: 'Kamla Helper', category: 'helper', dailyRate: '550', projects: [projectId] })).body.data;
    const att = await o.post('/api/v1/attendance').send({ project: projectId, date: '2026-12-02', entries: [{ labour: w1._id, status: 'present', overtimeHours: 2 }, { labour: w2._id, status: 'half_day' }] });
    assert.equal(att.status, 200, JSON.stringify(att.body));
    assert.deepEqual(att.body.data, { created: 2, updated: 0 });
    const again = await o.post('/api/v1/attendance').send({ project: projectId, date: '2026-12-02', entries: [{ labour: w2._id, status: 'present' }] });
    assert.deepEqual(again.body.data, { created: 0, updated: 1 });
    const wages = (await o.get(`/api/v1/labour-wages?project=${projectId}`)).body.data;
    assert.equal(wages.totals.wages, 90000 + 24000 + 55000);

    const cr = (await o.post('/api/v1/site/change-requests').send({ project: projectId, title: 'Extra balcony', requestedWork: 'Add 4x10 balcony on first floor', estimatedCost: '85000' })).body.data;
    const billBefore = await o.post('/api/v1/invoices').send({ category: 'additional', customer: customerId, project: projectId, invoiceDate: '2026-12-02', additionalWorkIds: [cr._id] });
    assert.equal(billBefore.status, 400, 'not billable before customer approval');
    await o.post(`/api/v1/site/change-requests/${cr._id}/actions`).send({ action: 'record_customer_decision', approved: true, approverName: 'Suresh Patel', method: 'whatsapp' }).expect(200);
    const billAfter = await o.post('/api/v1/invoices').send({ category: 'additional', customer: customerId, project: projectId, invoiceDate: '2026-12-02', additionalWorkIds: [cr._id] });
    assert.equal(billAfter.status, 201, JSON.stringify(billAfter.body));
  });
});

describe('Workflow F/G — invoicing, partial & advance payments, credit notes, ledger', () => {
  let invId;
  test('material invoice from supplies; issue locks; partial payment; advance; allocation; credit note; idempotency', async () => {
    const supplies = (await o.get(`/api/v1/invoices/unbilled-supplies?project=${projectId}`)).body.data;
    assert.equal(supplies.length, 3);
    const draft = await o.post('/api/v1/invoices').send({ category: 'material', customer: customerId, project: projectId, invoiceDate: '2026-12-01', dueDate: '2026-12-31', supplyIds: supplies.map((s) => s._id) });
    assert.equal(draft.status, 201, JSON.stringify(draft.body));
    invId = draft.body.data._id;
    // cement 500×410 − 20×410 + steel 9000×66 + transport 1500 = 196800 + 594000 + 1500 = 792300 INR
    assert.equal(draft.body.data.totals.grandTotal, 79230000);
    const dup = await o.post('/api/v1/invoices').send({ category: 'material', customer: customerId, project: projectId, invoiceDate: '2026-12-01', supplyIds: [supplies[0]._id] });
    assert.equal(dup.status, 201, 'drafts may reference unbilled supplies');
    const issued = await o.post(`/api/v1/invoices/${invId}/issue`);
    assert.equal(issued.status, 200, JSON.stringify(issued.body));
    assert.match(issued.body.data.number, /^MAT-INV-2026-\d{3}$/);
    const issueDup = await o.post(`/api/v1/invoices/${dup.body.data._id}/issue`);
    assert.equal(issueDup.status, 409, 'supply already billed');
    const edit = await o.put(`/api/v1/invoices/${invId}`).send({ notes: 'changed' });
    assert.equal(edit.status, 400, 'issued invoice is immutable');

    const over = await o.post('/api/v1/payments').send({ customer: customerId, amount: '900000', date: '2026-12-02', method: 'bank_transfer', allocations: [{ invoice: invId, amount: '800000' }] });
    assert.equal(over.status, 422, 'cannot allocate above outstanding');
    const key = 'idem-123';
    const p1 = await o.post('/api/v1/payments').set('Idempotency-Key', key).send({ customer: customerId, project: projectId, amount: '300000', date: '2026-12-02', method: 'upi', reference: 'UPI123', allocations: [{ invoice: invId, amount: '300000' }] });
    assert.equal(p1.status, 201, JSON.stringify(p1.body));
    const p1b = await o.post('/api/v1/payments').set('Idempotency-Key', key).send({ customer: customerId, project: projectId, amount: '300000', date: '2026-12-02', method: 'upi', allocations: [{ invoice: invId, amount: '300000' }] });
    assert.equal(p1b.body.data.idempotentReplay, true);
    assert.equal(await models.Payment.countDocuments({ idempotencyKey: key }), 1);
    let inv = (await o.get(`/api/v1/invoices/${invId}`)).body.data;
    assert.equal(inv.status, 'partially_paid');
    assert.equal(inv.outstanding, 79230000 - 30000000);

    const adv = await o.post('/api/v1/payments').send({ customer: customerId, amount: '500000', date: '2026-12-02', method: 'cheque' });
    assert.equal(adv.body.data.isAdvance, true);
    assert.equal(adv.body.data.unallocatedAmount, 50000000);
    const alloc = await o.post(`/api/v1/payments/${adv.body.data._id}/allocate`).send({ allocations: [{ invoice: invId, amount: '480000' }] });
    assert.equal(alloc.status, 200, JSON.stringify(alloc.body));
    inv = (await o.get(`/api/v1/invoices/${invId}`)).body.data;
    assert.equal(inv.outstanding, 1230000);
    const cnTooBig = await o.post(`/api/v1/invoices/${invId}/credit-notes`).send({ amount: '20000', reason: 'Damaged bags' });
    assert.equal(cnTooBig.status, 422);
    const cn = await o.post(`/api/v1/invoices/${invId}/credit-notes`).send({ amount: '12300', reason: 'Rate adjustment agreed' });
    assert.equal(cn.status, 201);
    inv = (await o.get(`/api/v1/invoices/${invId}`)).body.data;
    assert.equal(inv.status, 'paid');
    assert.equal(inv.outstanding, 0);
    const cancel = await o.post(`/api/v1/invoices/${invId}/cancel`).send({ reason: 'Customer asked' });
    assert.equal(cancel.status, 409);

    const ledger = (await o.get(`/api/v1/ledger/${customerId}`)).body.data;
    assert.equal(ledger.advanceAvailable, 2000000);
    assert.equal(ledger.closingBalance, 79230000 - 30000000 - 50000000 - 1230000);
    const csv = await o.get(`/api/v1/ledger/${customerId}?format=csv`);
    assert.match(csv.text, /Balance \(INR\)/);
    const rcpt = await o.get(`/api/v1/payments/${p1.body.data._id}/receipt`);
    assert.equal(rcpt.headers['content-type'], 'application/pdf');
    const pdf = await o.get(`/api/v1/invoices/${invId}/pdf`);
    assert.equal(pdf.headers['content-type'], 'application/pdf');
  });

  test('void payment reverses allocations', async () => {
    const pay = await models.Payment.findOne({ reference: 'UPI123' });
    await o.post(`/api/v1/payments/${pay._id}/void`).send({ reason: 'Bounced transfer' }).expect(200);
    const inv = (await o.get(`/api/v1/invoices/${invId}`)).body.data;
    assert.equal(inv.outstanding, 30000000);
    assert.ok(['partially_paid', 'overdue'].includes(inv.status));
  });
});

describe('Workflow H — permissions enforced on the server', () => {
  test('site supervisor is restricted to assigned projects and cannot see finance', async () => {
    const sup = await createUser({ email: 'sup@acw.test', roleKey: 'site_supervisor' });
    const s = await login(sup);
    assert.equal((await s.get('/api/v1/invoices')).status, 403);
    assert.equal((await s.get('/api/v1/reports/revenue')).status, 403);
    assert.equal((await s.get(`/api/v1/projects/${projectId}`)).status, 403, 'not assigned yet');
    assert.equal((await s.get('/api/v1/projects')).body.data.length, 0);
    await o.patch(`/api/v1/projects/${projectId}`).send({ team: [String(sup._id)] }).expect(200);
    const pr = await s.get(`/api/v1/projects/${projectId}`);
    assert.equal(pr.status, 200);
    assert.equal(pr.body.data.financials, null, 'no financial data for supervisor');
    assert.equal(pr.body.data.budget, undefined, 'project budget hidden from supervisor');
    assert.equal((await s.get('/api/v1/projects')).body.data[0].budget, undefined);
    const cust = await s.get(`/api/v1/customers/${pr.body.data.customer._id}`);
    if (cust.status === 200) {
      assert.equal(cust.body.data.financials, null, 'customer financials hidden from supervisor');
      assert.equal(cust.body.data.estimates, null);
      assert.ok(cust.body.data.projects.every((x) => x.budget === undefined));
    }
    const ownerCust = await o.get(`/api/v1/customers/${pr.body.data.customer._id}`).expect(200);
    assert.equal(typeof ownerCust.body.data.financials.outstanding, 'number', 'owner still sees customer financials');
    const dpr = await s.post('/api/v1/site/reports').field('project', projectId).field('date', '2026-12-03').field('workCompleted', 'Shuttering for plinth beam');
    assert.equal(dpr.status, 201);
    assert.equal((await s.post(`/api/v1/site/reports/${dpr.body.data._id}/review`).send({ action: 'approve' })).status, 403);
    const stage = (await s.get(`/api/v1/projects/${projectId}/stages`)).body.data[0];
    assert.equal((await s.patch(`/api/v1/projects/${projectId}/stages/${stage._id}`).send({ status: 'completed' })).status, 403, 'completion needs approval');
    assert.equal((await s.post(`/api/v1/projects/${projectId}/stages/${stage._id}/request-completion`).field('note', 'Done')).status, 200);
    assert.equal((await s.post('/api/v1/roles').send({ name: 'Hacker', permissions: ['*'] })).status, 403);
  });

  test('custom role grants only selected permissions; wildcard cannot be injected', async () => {
    const role = await o.post('/api/v1/roles').send({ name: 'Site Accountant', permissions: ['expenses:view', 'expenses:create', '*', 'nonsense:perm'] });
    assert.equal(role.status, 201);
    assert.deepEqual(role.body.data.permissions.sort(), ['expenses:create', 'expenses:view']);
  });
});

describe('Workflow I — integrations without credentials are honest', () => {
  test('WhatsApp send is logged as not_configured, never as sent', async () => {
    const inv = await models.Invoice.findOne({ status: { $ne: 'draft' } });
    const r = await o.post('/api/v1/communications/send').send({ channel: 'whatsapp', documentType: 'invoice', documentId: String(inv._id) });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.data.status, 'not_configured');
    const logs = (await o.get('/api/v1/communications')).body.data;
    assert.equal(logs[0].status, 'not_configured');
    const draft = await models.Invoice.findOne({ status: 'draft' });
    assert.equal((await o.post('/api/v1/communications/send').send({ channel: 'whatsapp', documentType: 'invoice', documentId: String(draft._id) })).status, 400);
  });

  test('public API exposes only published projects and safe fields', async () => {
    const pub = await agent();
    assert.equal((await pub.get('/api/v1/public/projects')).body.data.length, 0);
    await o.put(`/api/v1/projects/${projectId}/public-profile`).send({ isPublic: true, title: 'Modern G+1 Residence', summary: 'Contemporary family home', category: 'Residential', location: 'Indore' }).expect(200);
    const list = (await pub.get('/api/v1/public/projects')).body.data;
    assert.equal(list.length, 1);
    const keys = Object.keys(list[0]);
    for (const k of ['budget', 'customer', 'manager', 'team', 'history']) assert.ok(!keys.includes(k), `${k} must not leak`);
    const svc = (await pub.get('/api/v1/public/services')).body.data;
    assert.equal(svc.length, 7);
  });

  test('dashboard and reports return real computed data', async () => {
    const d = (await o.get('/api/v1/dashboard')).body.data;
    assert.ok(d.finance.outstanding > 0);
    assert.equal(d.projects.total, 1);
    assert.equal(typeof d.approvals.completions, 'number');
    assert.ok(d.approvals.completions >= 1, 'stage completion request from Workflow H is pending');
    const pf = (await o.get('/api/v1/reports/project-financials')).body.data;
    assert.equal(pf[0].billed > 0, true);
    const backup = await o.post('/api/v1/backups');
    assert.equal(backup.status, 200);
    assert.ok(backup.body.data.counts.Invoice >= 1);
    const audit = (await o.get('/api/v1/audit-logs?module=invoices')).body.data;
    assert.ok(audit.some((a) => a.action === 'invoices.issued'));
  });
});
