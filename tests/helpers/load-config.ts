import {
  flattenProjectParams,
  getActiveBaseUrl,
  getCredentialProfile,
  getEnvLink,
  getEnvVariable,
  loadProjectConfig,
} from '@uqe/configuration';
import { readSecret } from '@uqe/security';

/** Load project config + flattened active-environment bag for Playwright specs. */
export async function loadTargets(projectRoot: string = process.cwd()) {
  const loaded = await loadProjectConfig(projectRoot);
  if (!loaded.ok) {
    throw loaded.error;
  }
  const { config } = loaded.value;
  const env = config.environments[config.activeEnvironment];
  const webUrl = getActiveBaseUrl(config);
  const apiUrl = env?.apiBaseUrl;
  const adminUrl = env?.adminUrl;
  const params = flattenProjectParams(config);
  const credential = getCredentialProfile(config);
  return {
    config,
    env,
    webUrl,
    apiUrl,
    adminUrl,
    params,
    credential,
    getVar: (key: string) => getEnvVariable(config, key),
    getLink: (name: string) => getEnvLink(config, name),
    getSecret: (name: string) => readSecret(projectRoot, name),
  };
}
