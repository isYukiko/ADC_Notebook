import katex from 'katex';

export interface ShellEnvironmentInfo {
  appName: string;
  appVersion: string;
  platform: string;
  offlineOnly: boolean;
  mountElementId: string;
  katexVersion: string;
}

export interface ShellMountHandle {
  mountId: string;
  unmount: () => void;
}

export const DEFAULT_MOUNT_ELEMENT_ID = 'adcn-app-root';

/**
 * Renders a TeX expression using local KaTeX with untrusted commands disabled.
 * Follows PRD 5.2: trust=false, no external resource loading.
 */
export function renderLocalKatexSample(tex: string, displayMode: boolean): string {
  return katex.renderToString(tex, {
    displayMode,
    throwOnError: true,
    strict: 'warn',
    trust: false,
    output: 'html',
  });
}

/**
 * Builds the runtime environment metadata exposed to the shell mount point.
 */
export function createShellEnvironmentInfo(
  platform: string,
  appVersion: string = require('../../../package.json').version,
): ShellEnvironmentInfo {
  const katexWithVersion = katex as unknown as { version?: string };
  return {
    appName: 'ADC Notebook',
    appVersion,
    platform,
    offlineOnly: true,
    mountElementId: DEFAULT_MOUNT_ELEMENT_ID,
    katexVersion: katexWithVersion.version ?? '0.16.21',
  };
}
