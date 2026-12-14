/**
 * Frontend runtime configuration.
 *
 * Everything here is build-time configuration, not a secret: Vite inlines
 * VITE_-prefixed variables into the public bundle. Secrets must NEVER appear
 * in frontend code — private encryption keys are generated on-device (Phase 6)
 * and server credentials live only on the server.
 */

const DEFAULT_API_BASE = '/api';

export const API_BASE = (
  import.meta.env.VITE_API_BASE_URL || DEFAULT_API_BASE
).replace(/\/+$/, '');

export const APP_NAME = import.meta.env.VITE_APP_NAME || 'Cipher';

/** Build a full API URL from a path, e.g. apiUrl('health') -> "<base>/health". */
export function apiUrl(path) {
  return `${API_BASE}/${String(path).replace(/^\/+/, '')}`;
}
