import { describe, expect, it } from 'vitest';
import { CONTRACTS_VERSION, type PluginHost, type UqePlugin } from '@uqe/contracts';
import { PluginRegistry } from './registry.js';

function createTestPlugin(id = '@uqe/test-plugin'): UqePlugin & { initialized: boolean } {
  const plugin: UqePlugin & { initialized: boolean; disposed: boolean } = {
    initialized: false,
    disposed: false,
    manifest: {
      id,
      kind: 'engine',
      version: '0.1.0',
      contractsVersion: CONTRACTS_VERSION,
      displayName: 'Test Plugin',
      entry: './index.js',
      capabilities: ['test.capability'],
      platform: 'web',
    },
    async init(_host: PluginHost) {
      plugin.initialized = true;
    },
    async dispose() {
      plugin.disposed = true;
    },
  };
  return plugin;
}

describe('PluginRegistry', () => {
  it('registers, lists, and unregisters plugins', async () => {
    const registry = new PluginRegistry();
    const plugin = createTestPlugin();

    const registered = await registry.register(plugin, { mode: 'test' });
    expect(registered.ok).toBe(true);
    expect(plugin.initialized).toBe(true);
    expect(registry.list('engine')).toHaveLength(1);
    expect(registry.has(plugin.manifest.id)).toBe(true);

    const removed = await registry.unregister(plugin.manifest.id);
    expect(removed.ok).toBe(true);
    expect(registry.list()).toHaveLength(0);
  });

  it('rejects duplicate registration', async () => {
    const registry = new PluginRegistry();
    const plugin = createTestPlugin();
    await registry.register(plugin);
    const duplicate = await registry.register(createTestPlugin());
    expect(duplicate.ok).toBe(false);
    await registry.disposeAll();
  });

  it('rejects incompatible contracts version', async () => {
    const registry = new PluginRegistry();
    const plugin = createTestPlugin('@uqe/bad');
    (plugin.manifest as { contractsVersion: string }).contractsVersion = '0';
    const result = await registry.register(plugin);
    expect(result.ok).toBe(false);
  });
});
