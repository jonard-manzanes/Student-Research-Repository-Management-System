export function validateNewPassword(password: string, confirmPassword: string): string {
  const bytes = new TextEncoder().encode(password).length;
  if (bytes < 8 || bytes > 72) return 'Password must be between 8 and 72 characters.';
  if (password !== confirmPassword) return 'Passwords do not match.';
  return '';
}
