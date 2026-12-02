export type ExtensionTarget = 'chromium' | 'firefox' | 'safari';
export type ExtensionBuildEnv = 'production' | 'staging' | 'dev';

export interface ManifestBuildOptions {
  devHostPermissions?: string[];
  firefoxGeckoId?: string;
}

export interface ExtensionManifest {
  manifest_version: number;
  name: string;
  short_name?: string;
  version: string;
  description?: string;
  icons?: Record<string, string>;
  action?: {
    default_popup?: string;
    default_title?: string;
    default_icon?: Record<string, string>;
  };
  background?: {
    service_worker?: string;
    scripts?: string[];
  };
  permissions?: string[];
  optional_permissions?: string[];
  host_permissions?: string[];
  content_scripts?: Array<{
    matches: string[];
    js?: string[];
    run_at?: string;
  }>;
  commands?: Record<string, unknown>;
  browser_specific_settings?: {
    gecko?: {
      id: string;
      strict_min_version?: string;
    };
  };
  [key: string]: unknown;
}

export declare const PROD_BRIDGE_HOST_PERMISSION: 'http://127.0.0.1:13793/*';
export declare const DEV_BRIDGE_HOST_PERMISSION: 'http://127.0.0.1:23793/*';
export declare const ALLOWED_PERMISSIONS: readonly ['tabs', 'storage', 'alarms', 'idle'];
export declare const ALLOWED_OPTIONAL_PERMISSIONS: readonly ['history'];

export declare function validateBaseManifest(baseManifest: ExtensionManifest): void;

export declare function buildManifestForTarget(
  baseManifest: ExtensionManifest,
  target: ExtensionTarget,
  buildEnv?: ExtensionBuildEnv,
  options?: ManifestBuildOptions,
): ExtensionManifest;

export declare function validateTargetManifest(
  manifest: ExtensionManifest,
  context: { target: ExtensionTarget; buildEnv?: ExtensionBuildEnv },
): void;
