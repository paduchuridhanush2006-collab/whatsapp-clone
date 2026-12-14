/** Form validation helpers. Return an error string, or null when valid. */

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateName(value) {
  const name = value.trim();
  if (!name) return 'Name is required.';
  if (name.length < 2) return 'Use at least 2 characters.';
  if (name.length > 60) return 'Keep it under 60 characters.';
  return null;
}

export function validateEmail(value) {
  const email = value.trim();
  if (!email) return 'Email is required.';
  if (!EMAIL_RE.test(email)) return 'Enter a valid email address.';
  return null;
}

export function validatePassword(value) {
  if (!value) return 'Password is required.';
  if (value.length < 8) return 'Use at least 8 characters.';
  return null;
}

export function validateConfirm(password, confirm) {
  if (!confirm) return 'Confirm your password.';
  if (password !== confirm) return 'Passwords do not match.';
  return null;
}

export function validateRequired(value, label = 'This field') {
  return value.trim() ? null : `${label} is required.`;
}
