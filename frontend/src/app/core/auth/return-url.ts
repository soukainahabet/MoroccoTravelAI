/**
 * Where to go after signing in: only an internal path of the application (never another site, never the
 * authentication pages themselves), otherwise the home page.
 */
export function safeReturnUrl(raw: string | null | undefined): string {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//') || raw.startsWith('/\\') || raw.startsWith('/auth')) {
    return '/';
  }
  return raw;
}

/** Reason shown on the login page when the user is sent there. */
export type LoginReason = 'expired' | 'required' | 'password-changed';
