import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { navigation, routes, menuForPath, canVisit, visibleMenu } from '../../apps/web/app/navigation.ts';
import { permissionsFor } from '../../apps/api/src/access.ts';

test('matches the functional specification exactly and resolves each unique route', () => {
  const spec = readFileSync(new URL('../../docs/FUNCTIONAL_SPEC.md', import.meta.url), 'utf8').split('## 2. Dashboard')[0];
  const expected = spec.split(/^### \d+\. /m).slice(1).map(part => [
    part.split(/\r?\n/)[0], [...part.matchAll(/^- (.+)/gm)].map(match => match[1].trim()),
  ]);
  assert.deepEqual(navigation.map(group => [group.label, group.children.map(child => child.label)]), expected);
  assert.equal(navigation.length, 17);
  assert.equal(routes.length, 150);
  assert.equal(new Set(routes.map(route => route.id)).size, routes.length);
  assert.equal(new Set(routes.map(route => route.path)).size, routes.length);
  for (const route of routes) assert.equal(menuForPath(route.path)?.id, route.id);
  assert.equal(menuForPath('/overview')?.id, menuForPath('/')?.id);
  assert.equal(menuForPath('/unknown'), undefined);
});

test('readiness pages, live links and search respect the API capability grants', () => {
  const administrator = permissionsFor('super-admin');
  assert.equal(visibleMenu(administrator).length, 17);
  assert.equal(visibleMenu(administrator).flatMap(item => item.children).length, 133);
  assert.equal(visibleMenu(administrator, 'scan & verify')[0].children[0].path, '/audits/scan-and-verify');
  const readOnly = permissionsFor('read-only');
  for (const path of ['/audits', '/invoices', '/assets/add-asset']) assert.equal(canVisit(menuForPath(path), readOnly), false);
  assert.equal(canVisit(menuForPath('/assets'), readOnly), true);
  assert.equal(visibleMenu(permissionsFor('employee')).length, 2);
  assert.equal(menuForPath('/procurement'), undefined);
  assert.deepEqual(visibleMenu(permissionsFor('unknown')), []);
});
