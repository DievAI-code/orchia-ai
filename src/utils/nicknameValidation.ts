/**
 * Single source of truth for nickname validation, reused across the app.
 *
 * Requirements (stored WITHOUT a leading '@'):
 *  - a-z, 0-9, underscore only
 *  - 3–30 characters
 *  - lowercase, no spaces, no non-ASCII (e.g. Cyrillic)
 */

export const NICKNAME_MIN = 3;
export const NICKNAME_MAX = 30;

export type NicknameValidation =
  | { status: 'ok'; value: string }
  | { status: 'error'; reason: 'empty' | 'invalid_chars' | 'too_short' | 'too_long' };

const NICKNAME_RE = /^[a-z0-9_]+$/;

/**
 * Validate a raw nickname input (may still contain a leading '@' or uppercase;
 * these are normalized, not treated as errors).
 */
export function validateNickname(raw: string): NicknameValidation {
  // Normalize: strip a leading '@', trim whitespace, lowercase.
  const value = raw.trim().replace(/^@+/, '').toLowerCase();

  if (!value) {
    return { status: 'error', reason: 'empty' };
  }
  if (!NICKNAME_RE.test(value)) {
    return { status: 'error', reason: 'invalid_chars' };
  }
  if (value.length < NICKNAME_MIN) {
    return { status: 'error', reason: 'too_short' };
  }
  if (value.length > NICKNAME_MAX) {
    return { status: 'error', reason: 'too_long' };
  }

  return { status: 'ok', value };
}
