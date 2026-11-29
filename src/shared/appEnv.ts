export type ExtensionAppEnv = 'dev' | 'staging' | 'production';

declare const __HELM_ENV__: string | undefined;

export function getExtensionAppEnv(): ExtensionAppEnv {
  const raw = (typeof __HELM_ENV__ === 'string' ? __HELM_ENV__ : 'production')
    .trim()
    .toLowerCase();
  if (raw === 'dev' || raw === 'development') return 'dev';
  if (raw === 'staging' || raw === 'stage') return 'staging';
  return 'production';
}
