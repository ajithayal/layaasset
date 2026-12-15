import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';

const dir = path.resolve(process.env.UI_EVIDENCE_DIR);
assert(path.relative(process.cwd(), dir).startsWith('..' + path.sep));
assert.match(process.env.COMPOSE_PROJECT_NAME, /test/);
const file = path.join(dir, 'demo-logins.json');
const reset = process.argv.includes('--reset');
const verify = process.argv.includes('--verify');
const setup = fs.existsSync(file)
  ? JSON.parse(fs.readFileSync(file))
  : { id: randomBytes(5).toString('hex'), secret: randomBytes(32).toString('hex') };
fs.mkdirSync(dir, { recursive: true });
if (!fs.existsSync(file)) fs.writeFileSync(file, JSON.stringify(setup), { mode: 0o600, flag: 'wx' });

async function seed() {
  const { default: mongoose } = await import('mongoose');
  const { randomBytes, createHmac, scryptSync } = await import('node:crypto');
  const { default: assert } = await import('node:assert/strict');
  const { modules, tenants, table, log } = await import('./dist/tenant.js');
  const { businessRoles } = await import('./dist/access.js');
  const { id, secret, reset, verify } = JSON.parse(process.env.DEMO_INPUT);
  assert.equal(process.env.MAIL_MODE, 'sandbox');
  assert.equal(new URL(process.env.APP_ORIGIN).hostname, '127.0.0.1');
  assert.match(id, /^[a-f0-9]{10}$/);
  const rand = () => randomBytes(8).toString('hex');
  const credentials = [];
  const roles = [
    'organization-owner',
    'organization-admin',
    'inventory-manager',
    'auditor',
    'employee',
    ...businessRoles.filter((r) => r !== 'organization-owner'),
  ];
  const branches = ['Chennai', 'Coimbatore', 'Hyderabad', 'Pune', 'Bengaluru'];
  const teams = [
    'Sales',
    'Field support',
    'IT',
    'Service desk',
    'HR',
    'Payroll',
    'Projects',
    'Finance',
    'Purchasing',
    'Stores',
  ];
  const names = [
    'Arun',
    'Priya',
    'Karthik',
    'Divya',
    'Vijay',
    'Nisha',
    'Sameer',
    'Lakshmi',
    'Aditya',
    'Anjali',
  ];
  const family = ['Kumar', 'Rao', 'Sharma', 'Anand', 'Nair', 'Raj'];
  const encrypt = (email) => createHmac('sha256', secret).update(email).digest('base64url') + '@9zA';
  const marker = createHmac('sha256', secret).update('demo').digest('hex');
  const now = new Date();
  await mongoose.connect(process.env.MONGODB_URI);
  for (const [n, name] of ['Meridian IT Infrastructure', 'Orchid Cloud Services'].entries()) {
    const code = 'DEMO' + n + id.toUpperCase();
    const org = 'org-' + createHmac('sha256', secret).update(code).digest('hex').slice(0, 32);
    const existing = await tenants().findOne({ code });
    if (existing) assert(existing.demo === marker && existing.org === org);
    const domain = '@' + code.toLowerCase() + '.example.test';
    const users = [],
      people = [],
      shifts = [],
      records = [],
      assets = [];
    for (let i = 0; i < 54; i++) {
      const role = i === 53 ? 'platform-admin' : roles[i] || 'employee',
        email = role + '-' + i + domain;
      const password = encrypt(email),
        salt = rand() + rand();
      const portal = ['platform-admin', 'organization-owner', 'vendor', 'customer'].includes(role);
      const row = {
        org: role === 'platform-admin' ? 'demo-' + id : org,
        email,
        role,
        access: 'Active',
        demo: marker,
      };
      if (!existing || reset) row.password = salt + ':' + scryptSync(password, salt, 64).toString('hex');
      users.push(row);
      credentials.push({ email, password, code: role === 'platform-admin' ? '' : code, role });
      if (portal) continue;
      const employeeId = 'EMP' + String(i).padStart(3, '0');
      people.push({
        org,
        email,
        employeeId,
        name: names[i % 10] + ' ' + family[Math.floor(i / 10)],
        company: name,
        manager: users[0].email,
        role,
        designation: role === 'employee' ? 'Support Engineer' : role.replaceAll('-', ' '),
        department: teams[i % 10],
        site: branches[i % 5],
        status: 'active',
        revision: 0,
      });
      for (let j = 1; j <= 90; j++) {
        const start = new Date(now.getTime() - j * 86400000);
        start.setUTCHours(4, 0, 0, 0);
        const end = new Date(start.getTime() + 9 * 3600000);
        shifts.push({
          org,
          email,
          day: start.toISOString().slice(0, 10),
          start,
          end,
          open: false,
          rest: 3600000,
          duration: 28800000,
          events: [
            { at: start, action: 'In' },
            { at: end, action: 'Out' },
          ],
        });
      }
    }
    const admin = users[0].email,
      customer = users.find((u) => u.role === 'customer').email,
      vendor = users.find((u) => u.role === 'vendor').email;
    const insert = (kind, title, fields = {}) => {
      const row = {
        org,
        ref: rand(),
        kind,
        title,
        person: admin,
        actor: admin,
        status: 'Ready',
        at: new Date(now.getTime() - (records.length % 90) * 86400000),
        ...fields,
      };
      records.push(row);
      return row;
    };
    const products = Array.from({ length: 200 }, (_, i) =>
      insert(
        'Products',
        ['Workstation', 'Network switch', 'Notebook', 'Rack server', 'Access point'][i % 5] +
          ' • ' +
          (1000 + i),
        { stock: i % 18, amount: 300000 + i * 10000 },
      ),
    );
    for (let i = 0; i < 40; i++)
      insert(
        'Services',
        ['Cloud migration', 'Onsite support', 'Network design', 'Managed backup'][i % 4] + ' ' + (i + 1),
        { amount: 120000 + i * 1000 },
      );
    for (let i = 0; i < 30; i++)
      insert('Vendors', 'Distribution partner ' + (i + 1), { vendor: i === 0 ? vendor : undefined });
    for (let i = 0; i < 100; i++) {
      const company =
        ['Bluehill', 'Amber', 'Fern', 'Pearl', 'Westport'][i % 5] +
        ' ' +
        ['Industries', 'Medical', 'Labs', 'Logistics', 'Retail'][Math.floor(i / 5) % 5] +
        ' ' +
        (Math.floor(i / 25) + 1);
      let previous;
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
        if (
          (i >= 60 && kind === 'Customers') ||
          (i >= 50 && kind === 'Customer PO') ||
          (i >= 25 && kind === 'Payments')
        )
          break;
        const row = insert(kind, company + ' • ' + kind, {
          parent: previous?.ref,
          product: products[i].ref,
          quantity: 2,
          amount: products[i].amount * 2,
          cost: products[i].amount,
          customer: i === 0 ? customer : undefined,
          vendor: i === 0 ? vendor : undefined,
          status: kind === 'Quotations' && i >= 50 ? 'Pending' : 'Ready',
        });
        if (previous) {
          previous.next = row.ref;
          previous.status = 'Processed';
        }
        previous = row;
      }
    }
    for (let i = 0; i < 10; i++) insert('FMS', branches[i % 5] + ' onsite support ' + (i + 1));
    for (let i = 0; i < 200; i++) {
      const person = people[i % people.length].email;
      const task = { person, status: ['Ready', 'In progress', 'Completed'][i % 3] };
      const ticket = insert(
        'Tickets',
        ['Network unavailable', 'Email sync', 'Replace keyboard', 'VPN setup'][i % 4] + ' #' + (100 + i),
        { ...task, customer: i % 10 === 0 ? customer : undefined },
      );
      if (i < 50) {
        insert('Tasks', 'Verify inventory ' + (i + 1), task);
        insert('Visits', 'Site ' + branches[i % 5], { ...task, parent: ticket.ref });
        insert('Leave', 'Annual leave', {
          person,
          actor: person,
          quantity: 2,
          status: ['Pending', 'Rejected', 'Ready'][i % 3],
        });
        for (let m = 1; m <= 3; m++) {
          const payMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - m, 1))
            .toISOString()
            .slice(0, 7);
          insert('Payroll', 'Salary ' + payMonth, {
            person,
            payMonth,
            date: payMonth + '-01',
            hours: 160,
            amount: 5600000,
          });
        }
      }
      if (i < 100) {
        insert('Expenses', 'Customer travel ' + (i + 1), {
          person,
          actor: person,
          amount: 82500,
          status: i % 2 ? 'Pending' : 'Ready',
        });
        insert('Daily reports', 'Field support ' + (i + 1), { person, quantity: 8 });
      }
      if (i < 150)
        assets.push({
          org,
          tag: 'DEMO-' + (1000 + i),
          name: products[i].title,
          category: 'Laptops',
          company: name,
          site: branches[i % 5],
          status: 'available',
          createdAt: now,
          updatedAt: now,
          version: 0,
        });
    }
    if (!verify && (!existing || reset))
      await mongoose.connection.transaction(async (session) => {
        if (existing) {
          const matches = { org, demo: marker };
          assert(await tenants().findOne(matches, { session }));
          const accounts = await table('users')
            .find({ demo: marker, email: { $in: users.map((u) => u.email) } }, { session })
            .toArray();
          await table('sessions').deleteMany({ user: { $in: accounts.map((a) => a._id) } }, { session });
          await table('users').deleteMany({ _id: { $in: accounts.map((a) => a._id) } }, { session });
          for (const c of ['business', 'employees', 'workdays', 'assets', 'enterprise_audit'])
            await table(c).deleteMany({ org, demo: marker }, { session });
          await tenants().deleteOne(matches, { session });
        }
        await tenants().insertOne(
          {
            org,
            code,
            name,
            admin,
            contact: 'Demo Owner',
            phone: '0000000000',
            address: 'Demo campus',
            city: 'Chennai',
            country: 'India',
            industry: 'IT',
            plan: 'Enterprise',
            seats: 100,
            used: users.length - 1,
            modules,
            expires: '2035-12-31',
            state: 'Active',
            created: now,
            activated: now,
            license: rand() + rand(),
            revision: 0,
            demo: marker,
          },
          { session },
        );
        for (const [c, rows] of Object.entries({
          users,
          employees: people,
          workdays: shifts,
          business: records,
          assets,
        }))
          await table(c).insertMany(
            rows.map((r) => ({ ...r, demo: marker })),
            { session },
          );
        await log(session, org, admin, 'Demo seeded', code);
      });
    assert.equal(await table('employees').countDocuments({ org, demo: marker }), 50);
    assert.equal(await table('workdays').countDocuments({ org, demo: marker }), 4500);
    if (verify && n === 0) {
      const tested = new Set();
      for (const account of credentials) {
        if (tested.has(account.role)) continue;
        const { email, code, password, role } = account;
        const url = 'http://127.0.0.1:4000/api/v1/';
        const login = await fetch(url + 'auth/login', {
          method: 'POST',
          headers: { Origin: process.env.APP_ORIGIN, 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password, code }),
        });
        assert.equal(login.status, 201, role);
        const headers = {
          Cookie: login.headers.get('set-cookie').split(';')[0],
          Origin: process.env.APP_ORIGIN,
        };
        const platform = role === 'platform-admin';
        const page = await fetch(url + 'enterprise/' + (platform ? 'platform' : 'overview'), { headers });
        assert.equal(page.status, 200, role);
        const overview = await page.json();
        if (!platform) {
          assert.equal(overview.code, code);
          assert.equal((await fetch(url + 'enterprise/platform', { headers })).status, 403);
          if (['customer', 'vendor'].includes(role))
            assert(overview.records.every((g) => g.rows.every((r) => !r.actor && !r.person && !r.notes)));
          if (role === 'employee')
            assert(overview.records.every((g) => g.rows.every((r) => r.person === email)));
        }
        await fetch(url + 'auth/logout', { method: 'POST', headers });
        tested.add(role);
      }
      assert.equal(tested.size, 28);
    }
  }
  await mongoose.disconnect();
  process.stdout.write(JSON.stringify(credentials));
}
const accounts = JSON.parse(
  execFileSync(
    'docker',
    [
      'compose',
      'exec',
      '-T',
      '-w',
      '/srv/apps/api',
      '-e',
      'DEMO_INPUT',
      'api',
      'node',
      '--input-type=module',
      '-',
    ],
    {
      input: 'await (' + seed.toString() + ')()',
      env: {
        ...process.env,
        DEMO_INPUT: JSON.stringify({ id: setup.id, secret: setup.secret, reset, verify }),
      },
      encoding: 'utf8',
    },
  ),
);
fs.writeFileSync(file, JSON.stringify({ ...setup, accounts }, null, 2), { mode: 0o600 });
console.log(
  verify
    ? 'PASS 28 distinct role login and API visibility checks'
    : 'PASS two isolated sandbox demo organizations',
);
