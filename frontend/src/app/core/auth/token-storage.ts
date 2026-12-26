/**
 * Persistence of the refresh token, so that a session survives a page reload (the backend returns tokens in the
 * response body, without cookies). The access token is never stored: it stays in memory.
 * Storage failures (private mode, disabled storage) degrade to a session limited to the current page.
 */
export const REFRESH_TOKEN_KEY = 'mt.refreshToken';

export function readRefreshToken(): string | null {
  try {
    return localStorage.getItem(REFRESH_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function writeRefreshToken(token: string | null): void {
  try {
    if (token === null) {
      localStorage.removeItem(REFRESH_TOKEN_KEY);
    } else {
      localStorage.setItem(REFRESH_TOKEN_KEY, token);
    }
  } catch {
    // Storage unavailable: the session simply ends with the page.
  }
}
