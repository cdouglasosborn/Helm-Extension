export type ExtensionAppEnv = 'dev' | 'staging' | 'production';

export const PROD_BRIDGE_PORT = 13793;
export const DEV_BRIDGE_PORT = 23793;

export const PROD_OAUTH_LOOPBACK_PORT = 13791;
export const DEV_OAUTH_LOOPBACK_PORT = 23791;

declare const __HELM_ENV__: string | undefined;
declare const __HELM_BRIDGE_URL__: string | undefined;

export function getExtensionAppEnv(): ExtensionAppEnv {
  const raw = (typeof __HELM_ENV__ === 'string' ? __HELM_ENV__ : 'production')
    .trim()
    .toLowerCase();
  if (raw === 'dev' || raw === 'development') return 'dev';
  if (raw === 'staging' || raw === 'stage') return 'staging';
  return 'production';
}

export function getBridgePort(env: ExtensionAppEnv = getExtensionAppEnv()): number {
  return env === 'dev' ? DEV_BRIDGE_PORT : PROD_BRIDGE_PORT;
}

export function getBridgeBaseUrl(env?: ExtensionAppEnv): string {
  if (
    env === undefined &&
    typeof __HELM_BRIDGE_URL__ === 'string' &&
    __HELM_BRIDGE_URL__.trim().length > 0
  ) {
    return __HELM_BRIDGE_URL__.trim().replace(/\/+$/, '');
  }
  return `http://127.0.0.1:${getBridgePort(env ?? getExtensionAppEnv())}`;
}

export function getOAuthLoopbackPort(env: ExtensionAppEnv = getExtensionAppEnv()): number {
  return env === 'dev' ? DEV_OAUTH_LOOPBACK_PORT : PROD_OAUTH_LOOPBACK_PORT;
}
