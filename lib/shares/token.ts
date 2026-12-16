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
 * True only when `url` is already in normalized form and lives under the configured ImageKit endpoint.
 *
 * The checked value must be exactly the value that gets redirected to, so any input the URL parser
 * would rewrite (dot segments, %2e%2e, uppercase host/scheme, backslashes) is rejected rather than
 * normalized. Fails closed when the endpoint is unset or either value does not parse.
 * A bare endpoint without a path boundary is rejected; endpoint + "/" is accepted.
 */
export function isTrustedImageKitUrl(url: string, endpoint: string | undefined): boolean {
  const rawEndpoint = (endpoint ?? "").trim();
  if (!rawEndpoint || !url) return false;
  if (url.includes("\\")) return false;

  try {
    const base = new URL(rawEndpoint);
    const target = new URL(url);

    if (base.protocol !== "https:" || target.protocol !== "https:") return false;
    if (target.username || target.password) return false;
    if (target.port && target.port !== base.port) return false;
    if (target.host !== base.host) return false;

    const basePath = base.pathname.replace(/\/+$/, "");
    if (!target.pathname.startsWith(`${basePath}/`)) return false;

    return target.href === url;
  } catch {
    return false;
  }
}
