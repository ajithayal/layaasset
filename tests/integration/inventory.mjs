import { routes } from '../../apps/web/app/navigation.ts';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';

const origin = 'http://localhost:8080';
const endpoint = origin + '/api/v1/';
const suffix = randomUUID();
const firstEmail = 'first-' + suffix + '@example.test';
const secondEmail = 'second-' + suffix + '@example.test';
const approverEmail = 'approver-' + suffix + '@example.test';
const viewerEmail = 'viewer-' + suffix + '@example.test';
const password = randomUUID() + randomUUID();
for (const [email, org] of [[firstEmail, 'a-' + suffix], [secondEmail, 'b-' + suffix], [approverEmail, 'a-' + suffix], [viewerEmail, 'a-' + suffix]]) {
  execFileSync('docker', ['compose', 'exec', '-T', '-e', 'BOOTSTRAP_EMAIL',
    '-e', 'BOOTSTRAP_ORG', '-e', 'BOOTSTRAP_PASSWORD', '-e', 'BOOTSTRAP_ROLE', 'api',
    'node', 'apps/api/dist/main.js', '--create-user'], {
      env: { ...process.env, BOOTSTRAP_EMAIL: email, BOOTSTRAP_ORG: org, BOOTSTRAP_PASSWORD: password,
        BOOTSTRAP_ROLE: email === viewerEmail ? 'read-only' : 'admin' },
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
assert.equal((await call('auth/logout', { body: {}, cookie: first })).status, 201);
assert.equal((await call('auth/me', { cookie: first })).status, 401);
const viewer = await login(viewerEmail);
const profile = await (await call('auth/me', { cookie: viewer })).json();
assert.deepEqual(profile.permissions, ['dashboard.read', 'assets.read']);
assert.equal((await call('assets', { cookie: viewer })).status, 200);
assert.equal((await call('assets', { cookie: viewer, body })).status, 403);
assert.equal((await call('audits', { cookie: viewer })).status, 403);
for (let start = 0; start < routes.length; start += 12) {
  const statuses = await Promise.all(routes.slice(start, start + 12).map(async route => {
    const response = await fetch(origin + route.path);
    await response.text();
    return [route.path, response.status];
  }));
  for (const [path, status] of statuses) assert.equal(status, 200, path);
}
assert.equal((await fetch(origin + '/unknown-navigation-test')).status, 404);
const page = await fetch(origin);
assert.equal(page.status, 200);
assert.match(await page.text(), /LayaAsset/);
console.log('Inventory, session, tenant isolation, concurrent checkout, and audit approvals passed.');
