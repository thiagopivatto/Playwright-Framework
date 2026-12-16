import {
  CONTRACTS_VERSION,
  PluginManifestSchema,
  type PluginKind,
  type PluginManifest,
  type UqePlugin,
} from '@uqe/contracts';
import { UqeError, createLogger, type Result, err, ok } from '@uqe/shared';
import { createPluginHost } from './host.js';

export interface RegisteredPlugin {
  readonly plugin: UqePlugin;
  readonly registeredAt: Date;
  readonly started: boolean;
}

export class PluginRegistry {
  private readonly plugins = new Map<string, RegisteredPlugin>();
  private readonly logger = createLogger('plugin-registry');

  list(kind?: PluginKind): readonly RegisteredPlugin[] {
    const all = [...this.plugins.values()];
    return kind ? all.filter((entry) => entry.plugin.manifest.kind === kind) : all;
  }

  get(id: string): RegisteredPlugin | undefined {
    return this.plugins.get(id);
  }

  has(id: string): boolean {
    return this.plugins.has(id);
  }

  async register(
    plugin: UqePlugin,
    config: Record<string, unknown> = {},
  ): Promise<Result<RegisteredPlugin, UqeError>> {
    const manifestResult = PluginManifestSchema.safeParse(plugin.manifest);
    if (!manifestResult.success) {
      return err(
        new UqeError({
          code: 'PLUGIN_ERROR',
          message: `Invalid plugin manifest for '${plugin.manifest.id}'`,
          details: { issues: manifestResult.error.issues },
        }),
      );
    }

    const manifest: PluginManifest = manifestResult.data;
    if (manifest.contractsVersion !== CONTRACTS_VERSION) {
      return err(
        new UqeError({
          code: 'PLUGIN_ERROR',
          message: `Plugin '${manifest.id}' contractsVersion '${manifest.contractsVersion}' is incompatible with '${CONTRACTS_VERSION}'`,
        }),
      );
    }

    if (this.plugins.has(manifest.id)) {
      return err(
        new UqeError({
          code: 'PLUGIN_ERROR',
          message: `Plugin '${manifest.id}' is already registered`,
        }),
      );
    }

    const host = createPluginHost({ pluginId: manifest.id, config });
    try {
      await plugin.init(host);
    } catch (cause) {
      return err(
        new UqeError({
          code: 'PLUGIN_ERROR',
          message: `Plugin '${manifest.id}' failed during init`,
          cause,
        }),
      );
    }

    const registered: RegisteredPlugin = {
      plugin,
      registeredAt: new Date(),
      started: false,
    };
    this.plugins.set(manifest.id, registered);
    this.logger.info({ pluginId: manifest.id, kind: manifest.kind }, 'Plugin registered');
    return ok(registered);
  }

  async start(id: string): Promise<Result<void, UqeError>> {
    const entry = this.plugins.get(id);
    if (!entry) {
      return err(new UqeError({ code: 'NOT_FOUND', message: `Plugin '${id}' is not registered` }));
    }
    if (entry.started) {
      return ok(undefined);
    }
    try {
      await entry.plugin.start?.();
      this.plugins.set(id, { ...entry, started: true });
      return ok(undefined);
    } catch (cause) {
      return err(
        new UqeError({
          code: 'PLUGIN_ERROR',
          message: `Plugin '${id}' failed during start`,
          cause,
        }),
      );
    }
  }

  async stop(id: string): Promise<Result<void, UqeError>> {
    const entry = this.plugins.get(id);
    if (!entry) {
      return err(new UqeError({ code: 'NOT_FOUND', message: `Plugin '${id}' is not registered` }));
    }
    try {
      await entry.plugin.stop?.();
      this.plugins.set(id, { ...entry, started: false });
      return ok(undefined);
    } catch (cause) {
      return err(
        new UqeError({
          code: 'PLUGIN_ERROR',
          message: `Plugin '${id}' failed during stop`,
          cause,
        }),
      );
    }
  }

  async unregister(id: string): Promise<Result<void, UqeError>> {
    const entry = this.plugins.get(id);
    if (!entry) {
      return err(new UqeError({ code: 'NOT_FOUND', message: `Plugin '${id}' is not registered` }));
    }
    try {
      if (entry.started) {
        await entry.plugin.stop?.();
      }
      await entry.plugin.dispose();
      this.plugins.delete(id);
      this.logger.info({ pluginId: id }, 'Plugin unregistered');
      return ok(undefined);
    } catch (cause) {
      return err(
        new UqeError({
          code: 'PLUGIN_ERROR',
          message: `Plugin '${id}' failed during dispose`,
          cause,
        }),
      );
    }
  }

  async disposeAll(): Promise<void> {
    const ids = [...this.plugins.keys()];
    for (const id of ids) {
      await this.unregister(id);
    }
  }
}
