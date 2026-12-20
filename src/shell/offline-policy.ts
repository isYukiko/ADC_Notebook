/**
 * Offline security and resource-loading policy for ADC Notebook.
 * Blocks all external network protocols and CDN references at build and runtime.
 */

export const ALLOWED_LOCAL_PROTOCOLS = new Set(['file:', 'data:', 'blob:', 'about:']);
export const BLOCKED_NETWORK_PROTOCOLS = new Set([
  'http:',
  'https:',
  'ws:',
  'wss:',
  'ftp:',
  'ftps:',
]);

const FORBIDDEN_URL_PATTERNS: readonly RegExp[] = [
  /https?:\/\//i,
  /wss?:\/\//i,
  /\/\/cdn\./i,
  /unpkg\.com/i,
  /jsdelivr\.net/i,
  /cdnjs\.cloudflare\.com/i,
  /fonts\.googleapis\.com/i,
  /fonts\.gstatic\.com/i,
];

/**
 * Returns true if the URL targets an external network protocol.
 */
export function isExternalNetworkUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return false;
  }
  if (trimmed.startsWith('//')) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return BLOCKED_NETWORK_PROTOCOLS.has(parsed.protocol.toLowerCase());
  } catch {
    return false;
  }
}

/**
 * Returns true only when the URL uses an allowed local/offline protocol.
 */
export function isAllowedLocalUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.startsWith('//')) {
    return false;
  }
  try {
    const parsed = new URL(trimmed);
    return ALLOWED_LOCAL_PROTOCOLS.has(parsed.protocol.toLowerCase());
  } catch {
    return false;
  }
}

/**
 * Builds the strict Content-Security-Policy header enforced on renderer responses.
 * Disables all network connections (connect-src 'none') and remote resources.
 */
export function buildOfflineCspHeader(): string {
  return [
    "default-src 'self' file:",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self' file: data:",
    "img-src 'self' file: data: blob:",
    "connect-src 'none'",
    "object-src 'none'",
    "frame-src 'none'",
    "base-uri 'self'",
  ].join('; ');
}

/**
 * Scans text (HTML, CSS, or config) and throws if any external URL or CDN reference exists.
 */
export function assertNoCdnReferences(content: string, sourceLabel = 'asset'): void {
  // XML namespace identifiers are static strings, not network requests.
  const sanitized = content.replace(
    /xmlns(?::\w+)?=["']http:\/\/www\.w3\.org\/(?:1998\/Math\/MathML|2000\/svg|1999\/xlink)["']/gi,
    '',
  );
  for (const pattern of FORBIDDEN_URL_PATTERNS) {
    const match = sanitized.match(pattern);
    if (match) {
      throw new Error(
        `Offline policy violation in ${sourceLabel}: forbidden external reference "${match[0]}"`,
      );
    }
  }
}
