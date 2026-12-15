import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const dir = process.env.UI_EVIDENCE_DIR;
const origin = process.env.APP_ORIGIN;
assert.equal(new URL(origin).hostname, '127.0.0.1');
assert.match(process.env.COMPOSE_PROJECT_NAME, /test/);
const { emp, codes } = JSON.parse(fs.readFileSync(path.join(dir, 'test-accounts.json')));
const email = emp.replace('employee-', 'extra-');
const token = execFileSync(
  'docker',
  [
    'compose',
    'exec',
    '-T',
    '-e',
    'BOOTSTRAP_EMAIL',
    'api',
    'node',
    'apps/api/dist/main.js',
    '--sandbox-invite',
  ],
  {
    env: { ...process.env, BOOTSTRAP_EMAIL: email },
    encoding: 'utf8',
  },
).trim();
assert(/^[a-f0-9]{64}$/.test(token), 'Run the enterprise integration fixture first');
const browser = await chromium.launch({ channel: process.env.UI_BROWSER_CHANNEL });
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const password = randomBytes(20).toString('hex') + '1@aB';
  await page.goto(origin + '/enterprise/activate#' + token, { waitUntil: 'networkidle' });
  await page.locator('[name=password]').fill(password);
  await page.locator('[name=confirm]').fill('mismatch');
  await page.locator('[name=accept]').check();
  await page.getByRole('button', { name: 'Activate account' }).click();
  await page.getByText('Passwords must match').waitFor();
  await page.locator('[name=confirm]').fill(password);
  await page.getByRole('button', { name: 'Activate account' }).click();
  await page.waitForURL(origin + '/org/' + codes[0] + '/login');
  await page.locator('[name=email]').fill(email);
  await page.locator('[name=password]').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByRole('button', { name: 'Punch In', exact: true }).click();
  await page.getByRole('button', { name: 'Break', exact: true }).click();
  await page.getByRole('button', { name: 'Resume', exact: true }).click();
  await page.getByRole('button', { name: 'Punch Out', exact: true }).click();
  await page.getByText('Finished', { exact: true }).waitFor();
  console.log('PASS invitation, password mismatch, activation, sign-in, punch, break and return');
} finally {
  await browser.close();
}
