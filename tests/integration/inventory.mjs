import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';

const origin = 'http://localhost:8080';
const endpoint = origin + '/api/v1/';
const suffix = randomUUID();
const firstEmail = 'first-' + suffix + '@example.test';
const secondEmail = 'second-' + suffix + '@example.test';
const password = randomUUID() + randomUUID();
for (const [email, org] of [[firstEmail, 'a-' + suffix], [secondEmail, 'b-' + suffix]]) {
  execFileSync('docker', ['compose', 'exec', '-T', '-e', 'BOOTSTRAP_EMAIL',
    '-e', 'BOOTSTRAP_ORG', '-e', 'BOOTSTRAP_PASSWORD', 'api',
    'node', 'apps/api/dist/main.js', '--create-admin'], {
      env: { ...process.env, BOOTSTRAP_EMAIL: email, BOOTSTRAP_ORG: org, BOOTSTRAP_PASSWORD: password },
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
assert.equal((await call('auth/logout', { body: {}, cookie: first })).status, 201);
assert.equal((await call('auth/me', { cookie: first })).status, 401);
const page = await fetch(origin);
assert.equal(page.status, 200);
assert.match(await page.text(), /LayaAsset/);
console.log('Inventory, session, tenant isolation, and concurrent checkout passed.');
