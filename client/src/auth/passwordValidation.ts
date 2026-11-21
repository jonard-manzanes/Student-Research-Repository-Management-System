export function validateNewPassword(password: string, confirmPassword: string): string {
  const bytes = new TextEncoder().encode(password).length;
  if (bytes < 8 || bytes > 72) return 'Password must be between 8 and 72 characters.';
  if (!/[A-Z]/.test(password)) return 'Password must include at least one uppercase letter.';
  if (!/[a-z]/.test(password)) return 'Password must include at least one lowercase letter.';
  if (!/[0-9]/.test(password)) return 'Password must include at least one number.';
  if (!/[^A-Za-z0-9]/.test(password)) return 'Password must include at least one special character.';
  if (password !== confirmPassword) return 'Passwords do not match.';
  return '';
}
