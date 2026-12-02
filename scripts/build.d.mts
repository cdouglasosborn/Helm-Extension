export const PROD_BRIDGE_PORT: 13793;
export const DEV_BRIDGE_PORT: 23793;
export const PROD_BRIDGE_HOST_PERMISSION: 'http://127.0.0.1:13793/*';
export const DEV_BRIDGE_HOST_PERMISSION: 'http://127.0.0.1:23793/*';

export interface ExtensionBuildConfig {
  buildEnv: string;
  bridgePort: number;
  bridgeBaseUrl: string;
  hostPermissions: string[];
  iconPrefix: string;
  firefoxGeckoId: string;
}

export function resolveBuildConfig(env?: string): ExtensionBuildConfig;

export function validateGeneratedManifestHostPermissions(
  manifest: Record<string, unknown>,
  env?: string,
): void;

export function buildManifestForTarget<T extends Record<string, unknown>>(
  baseManifest: T,
  target: 'chromium' | 'firefox' | 'safari',
  env?: string,
): T & Record<string, unknown>;
