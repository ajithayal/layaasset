import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright';
const origin = process.env.APP_ORIGIN || 'http://127.0.0.1:8081';
assert.match(origin, /^http:\/\/(127\.0\.0\.1|localhost):\d+$/);
const org = 'profile-' + randomUUID(),
  password = randomUUID(),
  admin = 'owner-' + org + '@example.test';
async function account(email, role = 'admin', scope = {}) {
  execFileSync(
    'docker',
    [
      'compose',
      'exec',
      '-T',
      ...['EMAIL', 'ORG', 'ROLE', 'PASSWORD', 'COMPANY', 'SITE'].flatMap((k) => ['-e', 'BOOTSTRAP_' + k]),
      'api',
      'node',
      'apps/api/dist/main.js',
      '--create-user',
    ],
    {
      env: {
        ...process.env,
        BOOTSTRAP_EMAIL: email,
        BOOTSTRAP_ORG: org,
        BOOTSTRAP_PASSWORD: password,
        BOOTSTRAP_ROLE: role,
        ...scope,
      },
    },
  );
  const r = await fetch(origin + '/api/v1/auth/login', {
    method: 'POST',
    headers: { Origin: origin, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  assert.equal(r.status, 201);
  return r.headers.get('set-cookie').split(';')[0];
}
const cookie = await account(admin);
async function call(path, body, who = cookie, extra = {}) {
  return fetch(origin + '/api/' + path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { Origin: origin, Cookie: who, 'Content-Type': 'application/json', ...extra },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}
async function json(path, body, who, extra) {
  const r = await call(path, body, who, extra);
  const content = await r.text();
  assert.ok(r.ok, path + ' ' + r.status + ' ' + content.slice(0, 160));
  return JSON.parse(content);
}
const catalog = await json('asset-categories');
assert.ok(catalog.categories.find((c) => c.name === 'Laptop'));
const base = {
  name: 'Profile QA workstation',
  category: 'Laptop',
  company: 'HQ',
  site: 'North',
  details: { cpu: 'i7', osLicenseKey: 'synthetic-test-value' },
};
const draft = await json('assets', { draft: true });
assert.equal((await json('assets?draft=1')).total, 1);
assert.equal((await json('assets')).total, 0);
const first = await json('assets/' + draft.id + '/edit', {
  ...base,
  version: draft.version,
  serial: 'QA-01',
  details: { ...base.details, macAddresses: '02:00:00:00:00:01' },
});
const path = 'assets/' + first.id;
const profile = await json(path);
assert.ok(profile.asset.assetId);
assert.equal(profile.asset.details.cpu, 'i7');
assert.match(profile.asset.details.osLicenseKey, /^•+$/);
assert.ok(!JSON.stringify(profile).includes('synthetic-test-value'));
assert.equal((await call('assets', { ...base, serial: 'qa-01' })).status, 409);
assert.equal((await call('assets', { ...base, tag: profile.asset.tag })).status, 409);
assert.equal((await call('assets', { ...base, details: { macAddresses: '020000000001' } })).status, 409);
const restricted = await account('reader-' + org + '@example.test', 'read-only', {
  BOOTSTRAP_COMPANY: 'HQ',
  BOOTSTRAP_SITE: 'South',
});
assert.equal((await call(path, undefined, restricted)).status, 404);
assert.equal((await call(path, undefined, restricted, { 'X-Laya-Site': 'North' })).status, 403);
assert.equal((await call('assets', base, restricted)).status, 403);
const url = profile.asset.qr.value;
assert.equal((await json('assets/scan', { url })).id, first.id);
assert.ok((await (await call(path + '/qr.svg')).text()).includes('<svg'));
await json(path + '/qr', {});
assert.equal((await call('assets/scan', { url })).status, 409);
const second = await json('assets', { ...base, name: 'Second asset', details: {} });
for (const size of ['50×25', '38×25', '100×50', 'A4']) {
  const r = await call('assets/labels/print', {
    ids: [first.id, second.id],
    size,
    fields: ['assetId', 'name', 'logo'],
  });
  assert.ok(r.ok, await (r.ok ? Promise.resolve('') : r.text()));
  const document = Buffer.from(await r.arrayBuffer()).toString('latin1');
  assert.ok(document.startsWith('%PDF'));
  const boxes = [...document.matchAll(/\/MediaBox\s*\[0 0 ([\d.]+) ([\d.]+)\]/g)];
  assert.equal(boxes.length, size === 'A4' ? 1 : 2);
  const [width, height] = size === 'A4' ? [210, 297] : size.split('×').map(Number);
  for (const box of boxes) {
    assert.ok(Math.abs((Number(box[1]) * 25.4) / 72 - width) < 0.05);
    assert.ok(Math.abs((Number(box[2]) * 25.4) / 72 - height) < 0.05);
  }
}
await json(path + '/attachments', {
  name: 'qa.pdf',
  data: Buffer.from('%PDF-1.4\n%test').toString('base64'),
});
const doc = (await json(path)).documents[0];
assert.ok((await call(path + '/attachments/' + doc._id)).ok);
const rows = await json('assets/import', {
  name: 'test.csv',
  data: Buffer.from(
    'name,category,company,site,serial\nOne,Monitor,HQ,North,IMPORT\nTwo,Monitor,HQ,North,IMPORT',
  ).toString('base64'),
});
assert.ok(rows.report[0].id);
assert.ok(rows.report[1].error);
const events = (await json(path + '/history')).records;
for (const action of [
  'CREATED',
  'UPDATED',
  'QR_GENERATED',
  'QR_REGENERATED',
  'QR_PRINTED',
  'QR_SCANNED',
  'DOCUMENT_ADDED',
])
  assert.ok(
    events.some((e) => e.action === action),
    action,
  );
assert.equal((await json(path)).asset.qr.printedCount, 4);
assert.equal(
  (await call(path + '/export/xlsx')).headers.get('content-type'),
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
);
const unique = await Promise.all(
  Array.from({ length: 4 }, (_, i) => json('assets', { ...base, name: 'Concurrent ' + i, details: {} })),
);
assert.equal(new Set(unique.map((a) => a.id)).size, 4);
const excel = createRequire(new URL('../../apps/api/package.json', import.meta.url))('exceljs');
const book = new excel.Workbook();
const sheet = book.addWorksheet('Register');
sheet.addRow(['name', 'category', 'company', 'site']);
sheet.addRow(['Spreadsheet monitor', 'Monitor', 'HQ', 'North']);
const xlsxImport = await json('assets/import', {
  name: 'assets.xlsx',
  data: Buffer.from(await book.xlsx.writeBuffer()).toString('base64'),
});
assert.ok(xlsxImport.report[0].id);
await json('asset-categories', {
  name: 'QA device',
  code: 'QA',
  fields: [{ key: 'custom_voltage', label: 'Voltage', type: 'number', required: true }],
});
const unit = {
  name: 'Field test',
  company: 'HQ',
  site: 'North',
  category: 'QA device',
  details: { custom_voltage: '230' },
};
assert.equal((await call('assets', { ...unit, details: {} })).status, 400);
const primary = await json('assets', unit);
const spare = await json('assets', { ...unit, name: 'Spare' });
const root = 'assets/' + primary.id;
let state = await json(root + '/assign', {
  version: primary.version,
  type: 'Employee',
  holder: admin,
  remarks: 'Test allocation',
});
assert.equal((await call(root + '/edit', { ...unit, version: primary.version })).status, 409);
state = await json(root + '/replace', {
  version: state.version,
  replacement: spare.id,
  remarks: 'Test replacement',
});
assert.equal((await json('assets/' + spare.id)).asset.assignee, admin);
await json('assets/' + spare.id + '/return', {
  version: (await json('assets/' + spare.id)).asset.version,
  condition: 'Good',
  remarks: 'Returned',
});
state = await json(root + '/transfer', {
  version: state.version,
  company: 'HQ',
  site: 'South',
  location: 'Workshop',
  remarks: 'Site transfer',
});
assert.equal((await json(root, undefined, restricted)).asset.site, 'South');
state = await json(root + '/ticket', { version: state.version, remarks: 'Display check' });
assert.equal((await json(root)).service.length, 1);
state = await json(root + '/status', { version: state.version, status: 'retired', remarks: 'End of life' });
state = await json(root + '/dispose', { version: state.version, remarks: 'Dispose retired device' });
assert.equal(
  (await call(root + '/approve-disposal', { version: state.version, remarks: 'self' })).status,
  403,
);
const approver = await account('approver-' + org + '@example.test');
state = await json(root + '/approve-disposal', { version: state.version, remarks: 'Approved' }, approver);
assert.equal((await json(root)).asset.status, 'disposed');
await json(root + '/delete', { version: state.version, remarks: 'Archive disposed record' });
assert.equal((await call(root)).status, 404);
const browser = await chromium.launch({ channel: process.env.UI_BROWSER_CHANNEL || 'msedge' });
try {
  const context = await browser.newContext({ baseURL: origin });
  await context.addCookies([{ name: cookie.split('=')[0], value: cookie.split('=')[1], url: origin }]);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/asset-management');
  await page.getByRole('link', { name: 'Add asset', exact: true }).click();
  await page.getByRole('heading', { name: 'Add asset' }).waitFor();
  await page.getByLabel(/^Asset name/).fill('Browser profile');
  await page.getByLabel(/^Category/).selectOption('Monitor');
  await page.getByRole('tab', { name: 'Location', exact: true }).click();
  await page.getByLabel(/^Company \*/).fill('HQ');
  await page.getByLabel(/^Site \*/).fill('North');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await page.getByRole('heading', { name: 'Browser profile' }).waitFor();
  const tabs = page.getByRole('tablist', { name: 'Asset profile' }).getByRole('tab');
  assert.equal(await tabs.count(), 12);
  for (const t of await tabs.all()) {
    await t.click();
    await page.waitForLoadState('networkidle');
  }
  await page.goto((await json(path)).asset.qr.value);
  await page.waitForURL('**/asset-management/' + first.id);
  await page.getByRole('heading', { name: base.name }).waitFor();
  if(process.env.UI_EVIDENCE_DIR){await mkdir(process.env.UI_EVIDENCE_DIR,{recursive:true});await page.screenshot({path:join(process.env.UI_EVIDENCE_DIR,'phase-two-profile.png')});}
  await page.setViewportSize({width:390,height:844});await page.goto('/qr-barcode');
  const image=Buffer.from(await (await call(path+'/qr.png')).arrayBuffer()).toString('base64');
  await page.evaluate(async data=>{
    const qr=new Image();qr.src='data:image/png;base64,'+data;await qr.decode();
    const canvas=document.createElement('canvas');canvas.width=640;canvas.height=480;const drawing=canvas.getContext('2d');
    const paint=()=>{drawing.fillStyle='white';drawing.fillRect(0,0,640,480);drawing.drawImage(qr,120,40,400,400);};
    paint();const stream=canvas.captureStream(10);const interval=setInterval(paint,80);
    stream.getVideoTracks()[0].addEventListener('ended',()=>clearInterval(interval));
    Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async()=>stream});
  },image);
  await page.getByRole('button',{name:'Start camera'}).click();await page.waitForURL('**/asset-management/'+first.id);await page.getByRole('heading',{name:base.name}).waitFor();
  if(process.env.UI_EVIDENCE_DIR)await page.screenshot({path:join(process.env.UI_EVIDENCE_DIR,'phase-two-mobile.png')});
  assert.deepEqual(errors, []);
  console.log(
    'Profile API and browser checks passed for registration, drafts, duplicates, scope, encrypted fields, QR rotation, scans, four bulk PDF sizes, attachments, imports, history and 12 tabs.',
  );
} finally {
  await browser.close();
}
