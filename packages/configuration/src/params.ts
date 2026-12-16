import type { CredentialProfile, EnvironmentConfig, UqeConfig } from './schema.js';

export function listEnvironmentNames(config: UqeConfig): string[] {
  return Object.keys(config.environments).sort();
}

export function getActiveEnvironment(config: UqeConfig): EnvironmentConfig | undefined {
  return config.environments[config.activeEnvironment];
}

export function getEnvLink(
  config: UqeConfig,
  linkName: string,
  envName?: string,
): string | undefined {
  const env = config.environments[envName ?? config.activeEnvironment];
  return env?.links?.[linkName];
}

export function getEnvVariable(
  config: UqeConfig,
  key: string,
  envName?: string,
): string | undefined {
  const env = config.environments[envName ?? config.activeEnvironment];
  return env?.variables?.[key] ?? config.parameters?.[key];
}

export function getCredentialProfile(
  config: UqeConfig,
  profileName?: string,
  envName?: string,
): CredentialProfile | undefined {
  const env = config.environments[envName ?? config.activeEnvironment];
  const name = profileName ?? config.auth?.defaultCredential ?? 'default';
  return env?.credentials?.[name];
}

/** Flatten active env into a simple bag for dashboards / test helpers. */
export function flattenProjectParams(config: UqeConfig): Record<string, string> {
  const env = getActiveEnvironment(config);
  const out: Record<string, string> = {
    ...(config.parameters ?? {}),
    ...(env?.variables ?? {}),
  };
  if (env?.baseUrl) out['baseUrl'] = env.baseUrl;
  if (env?.apiBaseUrl) out['apiBaseUrl'] = env.apiBaseUrl;
  if (env?.databaseUrl) out['databaseUrl'] = env.databaseUrl;
  if (env?.adminUrl) out['adminUrl'] = env.adminUrl;
  out['activeEnvironment'] = config.activeEnvironment;
  if (config.project.slug) out['projectSlug'] = config.project.slug;
  if (config.project.name) out['projectName'] = config.project.name;
  for (const [k, v] of Object.entries(env?.links ?? {})) {
    out[`link.${k}`] = v;
  }
  return out;
}
