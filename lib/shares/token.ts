import { randomBytes } from "node:crypto";

export function generateShareToken(): string {
  return randomBytes(24).toString("base64url");
}

export function expiryFromDays(days: 1 | 7 | 30 | null, now: Date = new Date()): Date | null {
  if (days === null) return null;
  return new Date(now.getTime() + days * 24 * 60 * 60 * 1000);
}

export function isShareActive(
  link: { revokedAt: Date | null; expiresAt: Date | null },
  file: { isTrash: boolean; isFolder: boolean },
  now: Date = new Date()
): boolean {
  if (link.revokedAt) return false;
  if (link.expiresAt && link.expiresAt.getTime() <= now.getTime()) return false;
  if (file.isTrash || file.isFolder) return false;
  return true;
}

/**
 * True only when `url` lives under the configured ImageKit endpoint.
 * Requires a "/" boundary so "https://ik.imagekit.io/droplyevil.com" does not match
 * "https://ik.imagekit.io/droply". Fails closed when the endpoint is unset.
 */
export function isTrustedImageKitUrl(url: string, endpoint: string | undefined): boolean {
  const base = (endpoint ?? "").trim().replace(/\/+$/, "");
  if (!base || !/^https:\/\//i.test(base)) return false;
  return url.startsWith(`${base}/`);
}
