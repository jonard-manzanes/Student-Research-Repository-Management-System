export const EVSU_EMAIL_ERROR = "Use a valid EVSU email address ending in @evsu.edu.ph";

export function isEvsuEmail(email: string): boolean {
  return email.trim().length <= 254 && /^[^\s@]+@evsu\.edu\.ph$/i.test(email.trim());
}
