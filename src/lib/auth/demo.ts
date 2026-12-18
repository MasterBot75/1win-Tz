/**
 * Determines whether an email address belongs to an internal/test Demo Account.
 * Live accounts use real wallets (starting at 0.00 in TZS, KES, or UGX);
 * demo credits and demo top-ups are strictly restricted to demo emails.
 */
export function isDemoEmail(email?: string | null): boolean {
  if (!email) return false;
  const lower = email.trim().toLowerCase();
  return lower.endsWith("@1wintz.demo") || lower.endsWith(".demo");
}
