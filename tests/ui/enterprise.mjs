import { chromium } from 'playwright';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import path from 'node:path';
const dir = process.env.UI_EVIDENCE_DIR;
const origin = process.env.APP_ORIGIN;
assert.equal(new URL(origin).hostname, '127.0.0.1');
const accounts = JSON.parse(fs.readFileSync(path.join(dir, 'test-accounts.json')));
const browser = await chromium.launch({ channel: process.env.UI_BROWSER_CHANNEL, headless: true });
const errors = [];
try {
  for (const key of ['root', 'a', 'emp']) {
    const mobile = key === 'emp';
    const page = await browser.newPage({
      viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 },
    });
    page.on('pageerror', (e) => errors.push(e.message));
    page.setDefaultTimeout(15000);
    await page.goto(origin + (key === 'root' ? '/' : '/org/' + accounts.codes[0] + '/login'), {
      waitUntil: 'networkidle',
    });
    await page.locator('[name=email]').fill(accounts[key]);
    await page.locator('[name=password]').fill(accounts.password);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await page.locator('.ent-stats').first().waitFor();
    const screenshot = async (name) => {
      assert(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
        'Overflow on ' + name,
      );
      await page.screenshot({ path: path.join(dir, name + '.png') });
    };
    await screenshot(key);
    if (mobile) {
      for (const tab of ['Attendance', 'Work', 'Requests', 'Profile', 'Home']) {
        await page.locator('footer').getByText(tab, { exact: true }).click();
        await screenshot('phone-' + tab);
      }
      await page.locator('.ent-short').getByText('Daily reports').click();
      await page.getByText('+ New record').click();
      await page.locator('[name=title]').fill('Inventory verification');
      await page.locator('[name=quantity]').fill('4');
      await page.getByText('Save record').click();
      await page.getByText('Record saved').waitFor();
    } else {
      const names = await page.locator('.ent aside button').allTextContents();
      for (const name of names) {
        await page.locator('.ent aside').getByRole('button', { name, exact: true }).click();
        await page
          .getByRole('heading', {
            name: name === 'Dashboard' && key === 'root' ? 'Platform overview' : name,
            level: 1,
            exact: true,
          })
          .waitFor();
        if (name === 'Employee access' || name === 'New organization' || name === 'Mail delivery')
          await screenshot(name);
      }
      console.log(key, names.length, 'sections');
    }
    await page.getByRole('button', { name: 'Sign out' }).click();
    await page.getByRole('heading', { name: 'Sign in' }).waitFor();
    await page.close();
  }
  assert.deepEqual(errors, []);
  console.log('PASS platform, owner and mobile browser checks');
} finally {
  await browser.close();
}
