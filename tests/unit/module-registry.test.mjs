import assert from 'node:assert/strict';
import test from 'node:test';
import { navigation } from '../../apps/web/app/navigation.ts';
import { modulePages, registers } from '../../apps/api/src/module-registry.ts';

test('every previously planned submenu has an explicit module design and declared readiness', () => {
  const pages = navigation.flatMap(group => group.children).filter(menu => menu.screen === 'status');
  assert.deepEqual(pages.map(page => page.id).sort(), Object.keys(modulePages).sort());
  for (const page of pages) {
    const definition = modulePages[page.id];
    const status = definition.kind === 'pending' ? 'Planned' :
      definition.kind === 'register' && !definition.partial ? 'Functional' : 'In Development';
    assert.equal(page.status, status, page.id);
    assert.equal(page.permission, 'features.read');
    if (definition.kind === 'register') {
      const register = registers[definition.register];
      assert.ok(register.fields[0]?.required, page.id);
      for (const [key, value] of Object.entries(definition.filter ?? {})) {
        assert.ok(register.fields.find(field => field.key === key)?.options?.includes(value), page.id);
      }
    }
  }
});
