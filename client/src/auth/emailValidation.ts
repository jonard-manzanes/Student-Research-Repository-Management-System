// The backend enforces the configured email domain policy for both platforms.
export const EMAIL_ERROR = "Use a valid email address";

export function isValidEmail(email: string): boolean {
  return email.trim().length <= 254 && /^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/.test(email.trim());
}
