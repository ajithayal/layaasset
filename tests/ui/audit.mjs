import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { navigation, routes } from '../../apps/web/app/navigation.ts';

const origin = process.env.APP_ORIGIN ?? 'http://127.0.0.1:8081';
assert.match(origin, /^http:\/\/(127\.0\.0\.1|localhost):\d+$/, 'Use the isolated loopback deployment');
const email = process.env.UI_TEST_EMAIL;
const password = process.env.UI_TEST_PASSWORD;
assert.ok(email && password, 'Supply a synthetic administrator account through environment variables');
const output = resolve(process.env.UI_EVIDENCE_DIR ?? 'ui-evidence');
await mkdir(output, { recursive: true });
const widths = [1920, 1440, 1280, 1024, 768, 390, 360];
const browser = await chromium.launch(process.env.UI_BROWSER_CHANNEL ? { channel: process.env.UI_BROWSER_CHANNEL } : {});
const results = [];
const pending = [...routes];
let expectedRouteCount = routes.length;
const groupNames = new Map(navigation.map(group => [group.id, group.label]));
const loginErrors = [];
try {
  const setup = await browser.newContext({ baseURL: origin, viewport: { width: 1440, height: 900 } });
  const login = await setup.newPage();
  login.on('pageerror', error => loginErrors.push(error.message));
  login.on('console', message => {
    const anonymousSessionCheck = message.location().url === origin + '/api/v1/auth/me' && /\b401\b/.test(message.text());
    if (message.type() === 'error' && !anonymousSessionCheck) loginErrors.push(message.text());
  });
  await login.goto('/dashboard');
  await login.getByRole('heading', { name: 'Sign in' }).waitFor();
  await login.screenshot({ path: resolve(output, 'after-login.png') });
  await login.getByRole('textbox', { name: 'Username or email' }).fill(email);
  await login.getByLabel('Password', { exact: true }).fill(password);
  await login.getByRole('button', { name: 'Sign in' }).click();
  await login.getByRole('heading', { name: 'Dashboard' }).waitFor();
  await login.getByRole('button', { name: 'Search menu', exact: true }).click();
  const menuSearch = login.getByRole('textbox', { name: 'Search menu' });
  await menuSearch.fill('Laptop Replacement');
  await login.getByRole('link', { name: 'Laptop Replacement', exact: true }).waitFor();
  await menuSearch.fill('');
  await login.getByRole('button', { name: 'Search menu', exact: true }).click();
  const primaryLinks = await login.locator('.sidebar .group-toggle').evaluateAll(links =>
    links.map(link => ({ path: link.pathname, label: link.getAttribute('aria-label') })));
  assert.equal(primaryLinks.length, 26);
  const extraPages = [
    ...primaryLinks,
    { path: '/asset-management/new', label: 'Add asset' },
    { path: '/asset-management/settings', label: 'Asset settings' },
    { path: '/', label: 'Home' },
    { path: '/overview', label: 'Overview' },
  ];
  for (const { path, label } of extraPages) {
    if (pending.some(route => route.path === path)) continue;
    const id = 'workspace-' + (path.slice(1).replaceAll('/', '-') || 'home');
    groupNames.set(id, 'Workspace');
    pending.push({ id, path, label, status: 'See implementation status' });
  }
  expectedRouteCount = pending.length;
  const storageState = await setup.storageState();
  await setup.close();
  async function worker() {
    const context = await browser.newContext({ baseURL: origin, storageState, reducedMotion: 'reduce' });
    const page = await context.newPage();
    let errors = [];
    let apiErrors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
    page.on('response', response => { if (new URL(response.url()).pathname.startsWith('/api/') && response.status() >= 400) {
      apiErrors.push(response.status() + ' ' + new URL(response.url()).pathname);
    } });
    for (let route = pending.shift(); route; route = pending.shift()) {
      const report = { group: groupNames.get(route.parentId ?? route.id), submenu: route.label, url: route.path,
        readiness: route.status, desktop: {}, mobile: {}, accessibility: 'Unchecked', screenshots: [], issues: [] };
      errors = []; apiErrors = [];
      try {
        await page.setViewportSize({ width: 1440, height: 900 });
        const response = await page.goto(route.path);
        report.load = response?.status();
        assert.equal(report.load, 200);
        await page.locator('main h1').waitFor({ timeout: 7000 });
        assert.notEqual(await page.locator('main h1').textContent(), 'Sign in');
        assert.equal(await page.locator('main h1').count(), 1);
        assert.equal(await page.getByRole('link', { name: 'Skip to content' }).count(), 1);
        report.accessibility = 'Heading and skip-link checks passed';
        if (route.parentId && route.status === 'Planned') await page.getByText('This workspace is scheduled for a future release.', { exact: true }).waitFor();
        for (const mode of ['light', 'dark']) {
          await page.evaluate(theme => localStorage.setItem('layaasset.theme', theme), mode);
          await page.reload();
          await page.locator('.workspace[data-theme="' + mode + '"] main h1').waitFor();
          await page.waitForLoadState('networkidle');
          const paint = await page.evaluate(() => ({
            surface: getComputedStyle(document.body).getPropertyValue('--surface').trim(),
            colorScheme: getComputedStyle(document.body).colorScheme,
          }));
          assert.ok(paint.surface && paint.colorScheme === mode);
          for (const width of widths) {
            await page.setViewportSize({ width, height: 900 });
            const fitting = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
            (width >= 900 ? report.desktop : report.mobile)[mode + '-' + width] = fitting ? 'Pass' : 'Overflow';
            if (!fitting) report.issues.push(mode + ' page overflow at ' + width);
          }
          if (mode === 'light' || ['dashboard', 'assets-all-assets', 'assets-laptop-replacement', 'invoices-add-invoice'].includes(route.id)) {
            await page.setViewportSize({ width: 1440, height: 900 });
            const file = 'after-' + route.id + '-' + mode + '.png';
            await page.screenshot({ path: resolve(output, file) });
            report.screenshots.push(file);
          }
        }
        report.designSystem = 'Theme, status and layout checks passed';
      } catch (error) { report.issues.push(error.message); }
      report.consoleErrors = [...new Set(errors)];
      report.apiErrors = [...new Set(apiErrors)];
      report.verified = !(report.issues.length || errors.length || apiErrors.length);
      results.push(report);
    }
    await context.close();
  }
  await Promise.all(Array.from({ length: 4 }, () => worker()));
  const mobile = await browser.newContext({ baseURL: origin, storageState, viewport: { width: 390, height: 844 } });
  const page = await mobile.newPage();
  await page.goto('/dashboard');
  await page.getByRole('button', { name: 'Open navigation' }).click();
  await page.getByRole('navigation', { name: 'Main navigation' }).waitFor();
  await page.screenshot({ path: resolve(output, 'after-mobile-navigation.png') });
  await mobile.close();
  const interaction = await browser.newContext({ baseURL: origin, storageState, viewport: { width: 1440, height: 900 } });
  const assetPage = await interaction.newPage();
  await assetPage.goto('/assets/all-assets');
  const intro = assetPage.locator('main .intro');
  await intro.waitFor();
  assert.equal(await intro.evaluate(element => getComputedStyle(element).animationName), 'laya-reveal');
  await assetPage.emulateMedia({ reducedMotion: 'reduce' });
  assert.equal(await intro.evaluate(element => getComputedStyle(element).animationName), 'none');
  const details = assetPage.getByRole('button', { name: 'View details' }).first();
  if (await details.count()) {
    await details.click();
    const detailsDrawer = assetPage.getByRole('dialog', { name: 'Asset details' });
    await detailsDrawer.waitFor();
    await assetPage.screenshot({ path: resolve(output, 'after-asset-drawer.png') });
    await detailsDrawer.getByRole('button', { name: 'Dismiss details' }).click();
    await detailsDrawer.waitFor({ state: 'hidden' });
  }
  await interaction.close();
} finally {
  await browser.close();
  const failed = results.filter(route => !route.verified);
  await writeFile(resolve(output, 'audit.json'), JSON.stringify({ checked: results.length, failed: failed.length, loginErrors, results }, null, 2));
  console.log(JSON.stringify({ checked: results.length, failed: failed.map(route => ({
    url: route.url, issues: route.issues, consoleErrors: route.consoleErrors, apiErrors: route.apiErrors,
  })) }, null, 2));
  if (results.length !== expectedRouteCount || failed.length || loginErrors.length) process.exitCode = 1;
}
