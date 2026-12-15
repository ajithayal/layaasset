import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const dir = process.env.UI_EVIDENCE_DIR;
const origin = process.env.APP_ORIGIN;
assert.equal(new URL(origin).hostname, '127.0.0.1');
const { accounts } = JSON.parse(fs.readFileSync(path.join(dir, 'demo-logins.json')));
const browser = await chromium.launch({ channel: process.env.UI_BROWSER_CHANNEL });
const results = {};
const errors = [];
try {
  for (const { email, password, code, role } of accounts) {
    if (Object.hasOwn(results, role)) continue;
    const page = await browser.newPage({
      viewport: { width: role === 'employee' ? 390 : 1366, height: 850 },
    });
    page.on('pageerror', (error) => errors.push(error.message));
    try {
      const start = Date.now();
      await page.goto(origin + (code ? '/org/' + code + '/login' : '/'), { waitUntil: 'networkidle' });
      await page.locator('[name=email]').fill(email);
      await page.locator('[name=password]').fill(password);
      for (let attempt = 0; attempt < 4; attempt++) {
        const response = page.waitForResponse((r) => r.url().endsWith('/api/v1/auth/login'));
        await page.getByRole('button', { name: 'Sign in', exact: true }).click();
        const status = (await response).status();
        if (status === 429) {
          await delay(12500);
          continue;
        }
        assert.equal(status, 201, role);
        break;
      }
      await page.locator('.ent-stats').first().waitFor();
      const sections = await page.locator('.ent aside button').allTextContents();
      assert.equal(sections.includes('Mail delivery'), role === 'platform-admin');
      assert.equal(
        sections.includes('Employee access'),
        ['organization-admin', 'organization-owner'].includes(role),
      );
      if (['vendor', 'customer'].includes(role)) {
        for (const forbidden of ['Leads', 'Payroll', 'Attendance', 'Approvals', 'Employee access'])
          assert(!sections.includes(forbidden));
        assert(sections.includes(role === 'vendor' ? 'Purchase orders' : 'Invoices'));
      }
      if (role === 'employee') await page.getByRole('button', { name: 'Punch In', exact: true }).waitFor();
      results[role] = { sections, elapsedMsIncludingThrottle: Date.now() - start };
      if (['organization-owner', 'employee', 'vendor', 'customer', 'field-support-engineer'].includes(role))
        await page.screenshot({ path: path.join(dir, 'demo-' + role + '.png') });
      await page.getByRole('button', { name: 'Sign out' }).click();
      await page.getByRole('heading', { name: 'Sign in' }).waitFor();
      console.log('PASS', role);
    } finally {
      await page.close();
    }
  }
  assert.equal(Object.keys(results).length, 28);
  assert.deepEqual(errors, []);
} finally {
  fs.writeFileSync(path.join(dir, 'roles.json'), JSON.stringify({ results, errors }, null, 2));
  await browser.close();
}
