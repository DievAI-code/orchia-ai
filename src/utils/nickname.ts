// ============================================================================
// Shared, reusable nickname validation (single source of truth).
// Rules (must match DB CHECK constraint profiles_nickname_format_check):
//   - only lowercase a-z, 0-9, underscore
//   - 3..30 characters
//   - no spaces, no cyrillic, no leading '@'
// ============================================================================
export const NICKNAME_PATTERN = /^[a-z0-9_]{3,30}$/;

export type NicknameValidationResult =
  | { ok: true; value: string }
  | { ok: false; error: 'invalid' | 'too_short' | 'too_long' };

/**
 * Normalize a raw nickname input: strip a leading '@', trim whitespace,
 * and lowercase it. Returns an error code when the value is not a valid
 * candidate nickname.
 */
export function validateNickname(raw: string): NicknameValidationResult {
  let value = String(raw ?? '').trim();
  value = value.replace(/^@+/, '').toLowerCase();
  if (value.length === 0) {
    return { ok: false, error: 'invalid' };
  }
  if (value.length < 3) {
    return { ok: false, error: 'too_short' };
  }
  if (value.length > 30) {
    return { ok: false, error: 'too_long' };
  }
  if (!NICKNAME_PATTERN.test(value)) {
    return { ok: false, error: 'invalid' };
  }
  return { ok: true, value };
}
