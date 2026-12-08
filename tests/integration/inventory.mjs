import { modulePages } from '../../apps/api/src/module-registry.ts';
import { routes } from '../../apps/web/app/navigation.ts';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';

const origin = process.env.APP_ORIGIN ?? 'http://localhost:8080';
const endpoint = origin + '/api/v1/';
const suffix = randomUUID();
const firstEmail = 'first-' + suffix + '@example.test';
const secondEmail = 'second-' + suffix + '@example.test';
const approverEmail = 'approver-' + suffix + '@example.test';
const viewerEmail = 'viewer-' + suffix + '@example.test';
const employeeEmail = 'employee-' + suffix + '@example.test';
const password = randomUUID() + randomUUID();
for (const [email, org] of [[firstEmail, 'a-' + suffix], [secondEmail, 'b-' + suffix], [approverEmail, 'a-' + suffix], [viewerEmail, 'a-' + suffix], [employeeEmail, 'a-' + suffix]]) {
  execFileSync('docker', ['compose', 'exec', '-T', '-e', 'BOOTSTRAP_EMAIL',
    '-e', 'BOOTSTRAP_ORG', '-e', 'BOOTSTRAP_PASSWORD', '-e', 'BOOTSTRAP_ROLE', 'api',
    'node', 'apps/api/dist/main.js', '--create-user'], {
      env: { ...process.env, BOOTSTRAP_EMAIL: email, BOOTSTRAP_ORG: org, BOOTSTRAP_PASSWORD: password,
        BOOTSTRAP_ROLE: email === viewerEmail ? 'read-only' : email === employeeEmail ? 'employee' : 'admin' },
      stdio: 'inherit',
    });
}

const call = (path, { body, cookie, requestOrigin = origin } = {}) =>
  fetch(endpoint + path, { method: body ? 'POST' : 'GET', headers: {
    Origin: requestOrigin, ...(body && { 'Content-Type': 'application/json' }), ...(cookie && { Cookie: cookie }),
  }, body: body && JSON.stringify(body) });

async function login(email) {
  const response = await call('auth/login', { body: { email, password } });
  assert.equal(response.status, 201);
  return response.headers.get('set-cookie').split(';')[0];
}

assert.equal((await call('assets')).status, 401);
const first = await login(firstEmail);
const second = await login(secondEmail);
const body = { name: 'Integration laptop', category: 'Laptops' };
assert.equal((await call('assets', { body, cookie: first, requestOrigin: 'https://example.test' })).status, 403);
const created = await call('assets', { body, cookie: first });
assert.equal(created.status, 201);
const { _id: id, tag } = await created.json();
assert.equal(tag, 'LA-000001');
assert.equal((await call('assets/' + id + '/history', { cookie: second })).status, 404);
const move = { expected: 'available', status: 'assigned', assignee: firstEmail, reason: 'Integration test' };
const checkout = () => call('assets/' + id + '/transition', { body: move, cookie: first });
const results = await Promise.all([checkout(), checkout()]);
assert.deepEqual(results.map(result => result.status).sort(), [201, 409]);
const history = await (await call('assets/' + id + '/history', { cookie: first })).json();
assert.deepEqual(history.map(item => item.status), ['assigned', 'available']);
assert.deepEqual(await (await call('dashboard', { cookie: first })).json(), [{ _id: 'assigned', count: 1 }]);
assert.deepEqual(await (await call('assets', { cookie: second })).json(), []);
const scheduled = await call('audits', { cookie: first, body: {
  name: 'Physical inventory integration', scheduledFor: '2026-12-05', auditor: firstEmail,
} });
assert.equal(scheduled.status, 201);
const { _id: auditId } = await scheduled.json();
const auditPath = 'audits/' + auditId;
assert.equal((await call(auditPath, { cookie: second })).status, 404);
assert.deepEqual(await (await call('audits', { cookie: second })).json(), []);
assert.equal((await call(auditPath + '/complete', { cookie: first, body: {} })).status, 409);
const finding = { tag, result: 'mismatch', condition: 'Good', note: 'Unexpected location', observedLocation: 'Lab' };
const record = () => call(auditPath + '/finding', { cookie: first, body: finding });
const findings = await Promise.all([record(), record()]);
assert.deepEqual(findings.map(response => response.status).sort(), [201, 409]);
const correction = { tag, correction: 'Confirm the location with Facilities' };
assert.equal((await call(auditPath + '/correction', { cookie: first, body: correction })).status, 409);
const approver = await login(approverEmail);
assert.equal((await call(auditPath + '/correction', { cookie: approver, body: correction })).status, 201);
assert.equal((await call(auditPath + '/complete', { cookie: first, body: {} })).status, 201);
const completedAudit = await (await call(auditPath, { cookie: first })).json();
assert.ok(completedAudit.completedAt);
assert.equal(completedAudit.rows[0].note, finding.note);
assert.equal(completedAudit.rows[0].correction, correction.correction);
assert.equal(completedAudit.rows[0].approvedBy, approverEmail);
assert.equal((await record()).status, 409);

const viewer = await login(viewerEmail);
const profile = await (await call('auth/me', { cookie: viewer })).json();
assert.deepEqual(profile.permissions, ['dashboard.read', 'assets.read']);
assert.equal((await call('assets', { cookie: viewer })).status, 200);
assert.equal((await call('assets', { cookie: viewer, body })).status, 403);
assert.equal((await call('audits', { cookie: viewer })).status, 403);
const employee = await login(employeeEmail);
assert.equal((await call('assets', { cookie: employee })).status, 403);
assert.equal((await call('invoices', { cookie: employee })).status, 403);
assert.equal((await call('employees', { cookie: first, body: {
  employeeId: 'QA-' + suffix, name: 'Workflow QA employee', email: employeeEmail, manager: approverEmail,
} })).status, 201);
const assetTags = [];
for (const name of ['First issue laptop', 'Replacement laptop']) {
  const response = await call('assets', { cookie: first, body: { name, category: 'Laptops' } });
  assert.equal(response.status, 201);
  assetTags.push((await response.json()).tag);
}
const invoice = await call('invoices', { cookie: first, body: {
  number: 'QA-' + suffix, supplier: 'QA invoice supplier', date: '2026-12-05', quantity: 2,
  unitMinor: 100000, cgstMinor: 9000, sgstMinor: 9000, igstMinor: 0, currency: 'INR', assetTags,
} });
assert.equal(invoice.status, 201);
const [registered] = await (await call('invoices', { cookie: first })).json();
assert.equal(registered.totalMinor, 218000);
assert.equal(registered.assetIds.length, 2);
assert.deepEqual(await (await call('invoices', { cookie: second })).json(), []);

const requestList = 'equipment/requests';
const requestAction = (id, cookie, body) => call(requestList + '/' + id + '/action', { cookie, body });
async function approveEquipment(kind) {
  const response = await call(requestList, { cookie: employee, body: { kind, reason: 'QA ' + kind } });
  assert.equal(response.status, 201);
  const { _id } = await response.json();
  assert.equal((await requestAction(_id, employee, { action: 'approve', note: 'Self' })).status, 403);
  assert.equal((await requestAction(_id, first, { action: 'reserve', tag: assetTags[0] })).status, 409);
  assert.equal((await requestAction(_id, approver, { action: 'approve', note: 'Reporting manager approved' })).status, 201);
  assert.equal((await requestAction(_id, first, { action: 'approve', note: 'IT approved' })).status, 201);
  return _id;
}
const { preparation } = await (await call(requestList, { cookie: employee })).json();
async function prepareEquipment(id, tag, migrationConfirmed = false) {
  assert.equal((await requestAction(id, first, { action: 'reserve', tag })).status, 201);
  assert.equal((await requestAction(id, first, { action: 'prepare', checklist: [] })).status, 400);
  assert.equal((await requestAction(id, first, { action: 'prepare', migrationConfirmed, items: ['Charger'],
    checklist: preparation.map(item => ({ item, disposition: 'completed' })),
  })).status, 201);
}
async function acknowledgeEquipment(id) {
  assert.equal((await requestAction(id, first, { action: 'acknowledge' })).status, 403);
  assert.equal((await requestAction(id, employee, { action: 'acknowledge' })).status, 201);
}
async function returnEquipment(id, oldTag) {
  const inspection = { action: 'return-check', oldTag, condition: 'Good', destination: 'available', note: 'QA data handling recorded' };
  assert.equal((await requestAction(id, first, inspection)).status, 409);
  assert.equal((await requestAction(id, first, { ...inspection, previousItems: ['Charger'] })).status, 201);
}
const issueId = await approveEquipment('issue');
assert.equal((await requestAction(issueId, first, { action: 'reserve' })).status, 201);
await prepareEquipment(issueId, assetTags[0]);
await acknowledgeEquipment(issueId);
const replacementId = await approveEquipment('replacement');
await prepareEquipment(replacementId, assetTags[1], true);
await returnEquipment(replacementId, assetTags[0]);
await acknowledgeEquipment(replacementId);
const returnId = await approveEquipment('return');
await returnEquipment(returnId, assetTags[1]);
await acknowledgeEquipment(returnId);
const employeeRequests = await (await call(requestList, { cookie: employee })).json();
assert.equal(employeeRequests.requests.length, 3);
assert.ok(employeeRequests.requests.every(request => request.stage === 'completed' && request.documentVersion === 1));
const assetsAfterReturn = await (await call('assets', { cookie: first })).json();
assert.ok(assetsAfterReturn.filter(asset => assetTags.includes(asset.tag)).every(asset => asset.status === 'available'));
const modulesPath = 'modules/';
const companyPath = modulesPath + 'organization-companies';
const teamPath = modulesPath + 'organization-teams';
const company = await call(companyPath, { cookie: approver, body: {
  action: 'create', values: { reference: 'COMP-' + suffix, name: 'Test company' },
} });
assert.equal(company.status, 201);
const entity = await company.json();
const fetchCompanies = async suffix => (await (await call(companyPath + (suffix ?? ''), { cookie: approver })).json());
const initiallySaved = (await fetchCompanies()).records[0];
assert.equal(initiallySaved.values.type, 'Company');
assert.equal(initiallySaved.values.name, 'Test company');
assert.equal((await call(teamPath, { cookie: approver, body: { action: 'archive', id: entity._id, revision: 0 } })).status, 404);
assert.equal((await call(companyPath, { cookie: second, body: { action: 'archive', id: entity._id, revision: 0 } })).status, 404);
assert.equal((await call(companyPath, { cookie: viewer })).status, 403);
assert.equal((await call(companyPath, { cookie: approver, body: { action: 'update', id: entity._id, revision: 0,
  values: { reference: 'COMP-' + suffix, name: 'Renamed company' } } })).status, 201);
assert.equal((await call(companyPath, { cookie: approver, body: { action: 'archive', id: entity._id, revision: 0 } })).status, 409);
assert.equal((await call(companyPath, { cookie: approver, body: { action: 'archive', id: entity._id, revision: 1 } })).status, 201);
assert.equal((await fetchCompanies()).total, 0);
assert.equal((await fetchCompanies('?archived=1')).records[0].values.name, 'Renamed company');
assert.equal((await call(companyPath, { cookie: approver, body: { action: 'restore', id: entity._id, revision: 2 } })).status, 201);
assert.equal((await fetchCompanies()).total, 1);
const warranty = await call(modulesPath + 'maintenance-warranties', { cookie: approver, body: {
  action: 'create', values: { reference: 'QA-WARR', assetTag: 'NO-SUCH-ASSET' },
} });
assert.equal(warranty.status, 400);
const log = await (await call(modulesPath + 'administration-security-audit-log', { cookie: approver })).json();
assert.deepEqual(new Set(log.records.map(row => row.values.action)), new Set(['create', 'update', 'archive', 'restore']));
for (const id of Object.keys(modulePages)) {
  const response = await call(modulesPath + id, { cookie: approver });
  assert.equal(response.status, 200, id);
  const data = await response.json();
  assert.ok(['register', 'live', 'pending'].includes(data.kind), id);
}
for (let start = 0; start < routes.length; start += 12) {
  const statuses = await Promise.all(routes.slice(start, start + 12).map(async route => {
    const response = await fetch(origin + route.path);
    await response.text();
    return [route.path, response.status];
  }));
  for (const [path, status] of statuses) assert.equal(status, 200, path);
}
assert.equal((await fetch(origin + '/unknown-navigation-test')).status, 404);
assert.equal((await call('auth/logout', { body: {}, cookie: first })).status, 201);
assert.equal((await call('auth/me', { cookie: first })).status, 401);
const page = await fetch(origin);
assert.equal(page.status, 200);
assert.match(await page.text(), /LayaAsset/);
console.log('Inventory, session, tenant isolation, concurrent checkout, audit approvals, employee issue/replacement/return, invoice registration, scoped module registers, and all module views passed.');
