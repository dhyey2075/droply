import { describe, expect, it } from "vitest";
import { isTrustedImageKitUrl } from "./token";

const endpoint = "https://ik.imagekit.io/droply";

describe("isTrustedImageKitUrl (normalized comparison)", () => {
  it("accepts a URL under the endpoint", () => {
    expect(isTrustedImageKitUrl(`${endpoint}/files/a.png`, endpoint)).toBe(true);
  });

  it("accepts a URL with a query string under the endpoint (query is preserved by the parser)", () => {
    expect(isTrustedImageKitUrl(`${endpoint}/files/a.png?tr=w-100`, endpoint)).toBe(true);
  });

  it("accepts when the endpoint has a trailing slash", () => {
    expect(isTrustedImageKitUrl(`${endpoint}/files/a.png`, `${endpoint}/`)).toBe(true);
  });

  it("rejects a different host", () => {
    expect(isTrustedImageKitUrl("https://evil.com/droply/a.png", endpoint)).toBe(false);
  });

  it("rejects endpoint.evil.com", () => {
    expect(isTrustedImageKitUrl("https://ik.imagekit.io.evil.com/droply/a.png", endpoint)).toBe(false);
  });

  it("rejects a prefix lookalike without a slash boundary", () => {
    expect(isTrustedImageKitUrl(`${endpoint}evil/a.png`, endpoint)).toBe(false);
  });

  it("rejects userinfo tricks", () => {
    expect(isTrustedImageKitUrl("https://ik.imagekit.io@evil.com/x", endpoint)).toBe(false);
    expect(isTrustedImageKitUrl("https://ik.imagekit.io/droply@evil.com/x", endpoint)).toBe(false);
    expect(isTrustedImageKitUrl("https://user:pass@ik.imagekit.io/droply/x", endpoint)).toBe(false);
  });

  it("rejects a ../ segment that escapes the endpoint path", () => {
    expect(isTrustedImageKitUrl(`${endpoint}/../attacker/evil.html`, endpoint)).toBe(false);
  });

  it("rejects a ../ segment even when it stays inside the endpoint (value would be rewritten)", () => {
    expect(isTrustedImageKitUrl(`${endpoint}/a/../b.png`, endpoint)).toBe(false);
  });

  it("rejects encoded dot segments", () => {
    expect(isTrustedImageKitUrl(`${endpoint}/%2e%2e/attacker/evil.html`, endpoint)).toBe(false);
    expect(isTrustedImageKitUrl(`${endpoint}/%2E%2E/attacker/evil.html`, endpoint)).toBe(false);
  });

  it("rejects backslash variants", () => {
    expect(isTrustedImageKitUrl(`${endpoint}/..\\attacker\\evil.html`, endpoint)).toBe(false);
    expect(isTrustedImageKitUrl(`${endpoint}\\..\\attacker/evil.html`, endpoint)).toBe(false);
    expect(isTrustedImageKitUrl(`${endpoint}/files\\a.png`, endpoint)).toBe(false);
  });

  it("rejects an uppercase host (the parser would lowercase it)", () => {
    expect(isTrustedImageKitUrl("https://IK.IMAGEKIT.IO/droply/a.png", endpoint)).toBe(false);
  });

  it("rejects an uppercase scheme", () => {
    expect(isTrustedImageKitUrl("HTTPS://ik.imagekit.io/droply/a.png", endpoint)).toBe(false);
  });

  it("rejects the http scheme", () => {
    expect(isTrustedImageKitUrl("http://ik.imagekit.io/droply/a.png", endpoint)).toBe(false);
  });

  it("rejects an http endpoint", () => {
    expect(isTrustedImageKitUrl("http://ik.imagekit.io/droply/a.png", "http://ik.imagekit.io/droply")).toBe(false);
  });

  it("rejects an unexpected port", () => {
    expect(isTrustedImageKitUrl("https://ik.imagekit.io:8443/droply/a.png", endpoint)).toBe(false);
  });

  it("rejects empty or undefined endpoint, and empty url", () => {
    expect(isTrustedImageKitUrl(`${endpoint}/a.png`, undefined)).toBe(false);
    expect(isTrustedImageKitUrl(`${endpoint}/a.png`, "")).toBe(false);
    expect(isTrustedImageKitUrl("", endpoint)).toBe(false);
  });

  it("rejects unparseable input", () => {
    expect(isTrustedImageKitUrl("not a url", endpoint)).toBe(false);
    expect(isTrustedImageKitUrl("//evil.com/a.png", endpoint)).toBe(false);
    expect(isTrustedImageKitUrl("javascript:alert(1)", endpoint)).toBe(false);
  });

  it("rejects the bare endpoint (no path boundary); endpoint plus a trailing slash is accepted", () => {
    expect(isTrustedImageKitUrl(endpoint, endpoint)).toBe(false);
    expect(isTrustedImageKitUrl(`${endpoint}/`, endpoint)).toBe(true);
  });

  it("rejects a URL that only matches the endpoint in its query string", () => {
    expect(isTrustedImageKitUrl(`https://evil.com/?u=${endpoint}/a.png`, endpoint)).toBe(false);
    expect(isTrustedImageKitUrl(`https://ik.imagekit.io/other?x=${endpoint}/a.png`, endpoint)).toBe(false);
  });
});
