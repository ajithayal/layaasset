import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
const origin = process.env.APP_ORIGIN;
assert.equal(new URL(origin).hostname, '127.0.0.1');
assert.match(process.env.COMPOSE_PROJECT_NAME, /test/);
const suffix = randomBytes(4).toString('hex'),
  password = randomBytes(24).toString('hex') + '#Aa1';
const address = (name) => name + '-' + suffix + '@example.test';
const root = address('operator');
function cli(email, command) {
  return execFileSync(
    'docker',
    [
      'compose',
      'exec',
      '-T',
      ...['EMAIL', 'ORG', 'ROLE', 'PASSWORD'].flatMap((k) => ['-e', 'BOOTSTRAP_' + k]),
      'api',
      'node',
      'apps/api/dist/main.js',
      command,
    ],
    {
      env: {
        ...process.env,
        BOOTSTRAP_ROLE: 'platform-admin',
        BOOTSTRAP_ORG: 'test-platform',
        BOOTSTRAP_EMAIL: email,
        BOOTSTRAP_PASSWORD: password,
      },
      encoding: 'utf8',
    },
  ).trim();
}
cli(root, '--create-user');
async function api(route, body, cookie, status = body ? 201 : 200) {
  const res = await fetch(
    origin + '/api/v1/' + (route.startsWith('auth/') || route === 'assets' ? '' : 'enterprise/') + route,
    {
      method: body ? 'POST' : 'GET',
      headers: { Origin: origin, 'Content-Type': 'application/json', Cookie: cookie || '' },
      body: body ? JSON.stringify(body) : undefined,
    },
  );
  const json = await res.json().catch(() => null);
  assert.equal(res.status, status, route + ' ' + res.status + ' ' + (json?.message || ''));
  if (route === 'auth/login' && status === 201) return res.headers.get('set-cookie').split(';')[0];
  return json;
}
const login = (email, code) => api('auth/login', { email, password, code });
const platform = await login(root);
const list = () => api('platform', null, platform);
const { modules, sandbox } = await list();
assert(sandbox);
const testSecret = randomBytes(16).toString('hex');
if (!(await list()).configured) {
  await api('mail', { action: 'Save', password: testSecret }, platform);
  assert(!JSON.stringify(await list()).includes(testSecret));
}
await api('mail', { action: 'Verify' }, platform);
await api('mail', { action: 'Test' }, platform);
const codes = ['ALPHA', 'BETA'].map((s) => s + suffix.toUpperCase());
const terms = { plan: 'Enterprise', modules, seats: 4, expires: '2035-12-31' };
const license = async (action, change, code = codes[0]) => {
  const { revision } = (await list()).organizations.find((t) => t.code === code);
  return api('license', { action, code, revision, terms: change }, platform);
};
const getToken = async (email) => {
  for (let n = 0; n < 30; n++) {
    if (
      (await list()).jobs.some(
        (j) => j.to === email && j.status === 'Sandbox' && j.subject.startsWith('Activate'),
      )
    )
      break;
    await delay(500);
  }
  const token = cli(email, '--sandbox-invite');
  assert(/^[a-f0-9]{64}$/.test(token), 'Expected local invite');
  return token;
};
const activate = async (email) => {
  const token = await getToken(email);
  const input = { token, password, accept: true };
  await api('activate', input);
  await api('activate', input, null, 400);
  return token;
};
const orgs = [];
for (const code of codes) {
  orgs.push(
    await api(
      'organizations',
      {
        ...terms,
        code,
        name: code === codes[0] ? 'Summit Systems' : 'Harbor Digital',
        contact: 'Demo Owner',
        admin: address(code.toLowerCase()),
        phone: '0000000000',
        address: 'Test office',
        city: 'Chennai',
        country: 'India',
        industry: 'IT',
      },
      platform,
    ),
  );
}
assert.notEqual(orgs[0].org, orgs[1].org);
const [a, b] = codes.map((c) => address(c.toLowerCase()));
const keyA = await activate(a),
  keyB = await activate(b);
assert(keyA !== keyB);
await api('activate', { token: 'a'.repeat(64), password, accept: true }, null, 400);
const first = await login(a, codes[0]),
  second = await login(b, codes[1]);
await api('platform', null, first, 403);
await api('mail', { action: 'Test' }, first, 403);
assert((await list()).jobs.some((j) => j.to === root && j.status === 'Sandbox'));
await api('overview', null, platform, 403);
console.log('PASS platform, provisioning, sandbox delivery, activation, replay, admin boundaries');
const emp = address('employee'),
  approver = address('manager');
const person = (email, role, id) => ({
  email,
  role,
  employeeId: id,
  name: role === 'employee' ? 'Arun Kumar' : 'Priya Sharma',
  department: 'Technical Support',
  designation: 'Support Engineer',
  site: 'Chennai',
});
await api('people', person(emp, 'employee', 'EMP001'), first);
await api('people', person(approver, 'organization-admin', 'EMP002'), first);
await api('people', person(address('extra'), 'employee', 'EMP003'), first);
await api('people', person(address('limit'), 'employee', 'EMP004'), first, 409);
assert.equal((await api('people', null, second)).people.length, 0);
const release = { emails: [emp, address('extra')], action: 'Release' };
await api('release', release, second, 409);
await api('release', release, first);
await api('release', release, first);
await activate(emp);
await activate(approver);
const employee = await login(emp, codes[0]),
  manager = await login(approver, codes[0]);
await api('people', null, employee, 403);
const point = { latitude: 13.08, longitude: 80.27 };
await api('attendance-policy', { fence: { ...point, radius: 200 } }, employee, 403);
await api('attendance-policy', { fence: { ...point, radius: 200 } }, first);
await api('punch', { action: 'In' }, employee, 400);
await api('punch', { action: 'In', latitude: 20, longitude: 82 }, employee, 403);
await api('punch', { action: 'In', ...point }, employee);
await api('attendance-policy', { fence: null }, first);
await api('punch', { action: 'In' }, employee, 409);
for (const action of ['Break', 'Resume', 'Out']) await api('punch', { action }, employee);
const leave = await api('records', { kind: 'Leave', title: 'Annual leave', quantity: 2 }, employee);
await api('decision', { ...leave, kind: 'Leave', action: 'Approve', reason: 'Covered' }, manager);
await api('records', { kind: 'Leads', title: 'Denied' }, employee, 403);
console.log('PASS seats, release, attendance, leave, permissions');
const product = await api('records', { kind: 'Products', title: 'Ultrabook', amount: 9000000 }, first);
let source;
for (const kind of [
  'Leads',
  'Customers',
  'Opportunities',
  'Requirements',
  'BOM',
  'Quotations',
  'Customer PO',
  'Sales orders',
  'Purchase orders',
  'Receipts',
  'Allocations',
  'Deliveries',
  'Projects',
  'Installation',
  'Service reports',
  'Acceptance',
  'Invoices',
  'Payments',
  'AMC',
]) {
  const approval = ['Quotations', 'Purchase orders'].includes(kind);
  const input = {
    kind,
    title: 'Summit • ' + kind,
    parent: source?.ref,
    ...(kind === 'BOM' && { product: product.ref, quantity: 5 }),
    ...(approval && { amount: 45000000 }),
  };
  source = await api('records', input, first);
  if (kind === 'Leads')
    await api('records', { kind: 'Customers', title: 'Cross tenant', parent: source.ref }, second, 409);
  if (approval) {
    const decision = { kind, ...source, action: 'Approve', reason: 'Within budget' };
    await api('decision', decision, first, 409);
    await api('decision', decision, manager);
  }
  if (kind === 'Receipts') await api('records', input, first, 409);
}
assert((await api('overview', null, second)).records.every((g) => !g.count));
assert.equal(
  (await api('overview', null, first)).records.find((g) => g.kind === 'Products').rows[0].stock,
  0,
);
console.log('PASS lead to AMC, two-person approvals, stock, cross-tenant denial');
await license('Update', { ...terms, modules: ['HR'] });
await api('assets', null, first, 403);
await api('overview', null, employee, 403);
await license('Update', terms);
await api('assets', null, first);
await api('release', { emails: [emp], action: 'Revoke' }, first);
await api('overview', null, employee, 401);
await license('Suspend', undefined, codes[1]);
await api('overview', null, second, 401);
await license('Resume', undefined, codes[1]);
await license('Update', { ...terms, expires: '2020-01-01' }, codes[1]);
await api('auth/login', { email: b, password, code: codes[1] }, null, 403);
await license('Update', terms, codes[1]);
await api('release', release, first);
await activate(emp);
if (process.env.UI_EVIDENCE_DIR) {
  const dir = path.resolve(process.env.UI_EVIDENCE_DIR);
  assert(path.relative(process.cwd(), dir).startsWith('..' + path.sep));
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(
    path.join(dir, 'test-accounts.json'),
    JSON.stringify({ root, a, b, emp, approver, password, codes }),
    { mode: 0o600 },
  );
}
console.log('PASS module, revocation, suspension and expiry controls');
