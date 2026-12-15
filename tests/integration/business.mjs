import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
const dir = process.env.UI_EVIDENCE_DIR;
const origin = process.env.APP_ORIGIN;
assert.equal(new URL(origin).hostname, '127.0.0.1');
const { accounts } = JSON.parse(fs.readFileSync(path.join(dir, 'demo-logins.json')));
const base = origin + '/api/v1/';
const find = (role) => accounts.find((a) => a.role === role);
async function login(role) {
  const { email, password, code } = find(role);
  let cookie;
  for (let attempt = 0; attempt < 8; attempt++) {
    const response = await fetch(base + 'auth/login', {
      method: 'POST',
      headers: { Origin: origin, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, code }),
    });
    if (response.status === 429) {
      await delay(12500);
      continue;
    }
    assert.equal(response.status, 201, role);
    cookie = response.headers.get('set-cookie').split(';')[0];
    break;
  }
  assert(cookie);
  return async (route, body, status = body ? 201 : 200) => {
    const res = await fetch(base + 'enterprise/' + route, {
      method: body ? 'POST' : 'GET',
      headers: { Cookie: cookie, Origin: origin, 'Content-Type': 'application/json' },
      body: body && JSON.stringify(body),
    });
    assert.equal(res.status, status, role + ' ' + route + ' ' + res.status);
    return res.json();
  };
}
const customer = await login('customer'),
  vendor = await login('vendor'),
  service = await login('field-support-engineer');
const ticket = await customer('records', { kind: 'Tickets', title: 'Demo site connectivity' });
await vendor('records', { kind: 'Tickets', title: 'Not allowed' }, 403);
await customer('decision', { ...ticket, kind: 'Tickets', action: 'Complete', reason: 'Denied' }, 403);
const visit = await service('records', { kind: 'Visits', parent: ticket.ref, title: 'Check site network' });
for (const [kind, ref] of [
  ['Visits', visit.ref],
  ['Tickets', ticket.ref],
]) {
  for (const action of ['Start', 'Complete'])
    await service('decision', { kind, ref, action, reason: 'Onsite verification' });
}
const rows = (overview, kind) => overview.records.find((g) => g.kind === kind)?.rows || [];
assert.equal(
  rows(await customer('overview'), 'Tickets').find((r) => r.ref === ticket.ref)?.status,
  'Completed',
);
const purchase = rows(await vendor('overview'), 'Purchase orders');
assert(purchase.length > 0 && purchase.every((row) => !row.amount && !row.actor && !row.person));
console.log('PASS portal restrictions, customer ticket, field visit and closure');
const accountant = await login('payroll-administrator'),
  owner = await login('organization-owner'),
  emp = await login('employee');
const person = find('employee').email;
const date = new Date(Date.now() + 19800000).toISOString().slice(0, 10);
const current = rows(await accountant('overview'), 'Payroll').find(
  (r) => r.person === person && r.payMonth === date.slice(0, 7),
);
if (Number(date.slice(-2)) > 1 && !current) {
  const input = { kind: 'Payroll', title: 'Demo hourly pay', amount: 25000, person, date };
  const result = await accountant('records', input);
  await accountant('records', input, 409);
  await owner('decision', { kind: 'Payroll', ...result, action: 'Approve', reason: 'Hours checked' });
  const pay = rows(await emp('overview'), 'Payroll').find((r) => r.ref === result.ref);
  assert.equal(pay.status, 'Ready');
  assert(pay.hours > 0 && pay.amount === pay.hours * 25000);
  console.log('PASS pay from completed attendance, duplicate denial, independent approval and employee read');
}
const claim = await emp('records', { kind: 'Expenses', title: 'Transport', amount: 2500 });
await owner('decision', { kind: 'Expenses', ...claim, action: 'Reject', reason: 'Missing receipt' });
assert.equal(rows(await emp('overview'), 'Expenses').find((r) => r.ref === claim.ref)?.status, 'Rejected');
console.log('PASS expense submission and rejection');
