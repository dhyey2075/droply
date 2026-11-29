import { describe, expect, it } from "vitest";
import { expiryFromDays, generateShareToken, isShareActive } from "./token";

describe("generateShareToken", () => {
  it("returns a long url-safe token", () => {
    const token = generateShareToken();
    expect(token).toMatch(/^[A-Za-z0-9_-]{30,}$/);
    expect(generateShareToken()).not.toBe(token);
  });
});

describe("expiryFromDays", () => {
  const now = new Date("2026-11-30T00:00:00Z");
  it("returns null for never", () => {
    expect(expiryFromDays(null, now)).toBeNull();
  });
  it("adds whole days", () => {
    expect(expiryFromDays(7, now)?.toISOString()).toBe("2026-12-07T00:00:00.000Z");
  });
});

describe("isShareActive", () => {
  const now = new Date("2026-11-30T00:00:00Z");
  const file = { isTrash: false, isFolder: false };
  it("is active before expiry", () => {
    expect(isShareActive({ revokedAt: null, expiresAt: new Date("2026-12-01T00:00:00Z") }, file, now)).toBe(true);
  });
  it("is inactive after expiry", () => {
    expect(isShareActive({ revokedAt: null, expiresAt: new Date("2026-11-29T00:00:00Z") }, file, now)).toBe(false);
  });
  it("is inactive when revoked", () => {
    expect(isShareActive({ revokedAt: now, expiresAt: null }, file, now)).toBe(false);
  });
  it("is inactive when the file is in trash", () => {
    expect(isShareActive({ revokedAt: null, expiresAt: null }, { isTrash: true, isFolder: false }, now)).toBe(false);
  });
});
