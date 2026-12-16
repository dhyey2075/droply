import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const state = vi.hoisted(() => ({
  rows: [] as unknown[],
  updates: 0,
  urlCalls: [] as { src: string }[],
}));

vi.mock("@/lib/db", () => {
  const selectChain = {
    from: () => selectChain,
    innerJoin: () => selectChain,
    where: () => Promise.resolve(state.rows),
  };
  const updateChain = {
    set: () => updateChain,
    where: () => {
      state.updates += 1;
      return Promise.resolve();
    },
  };
  return { db: { select: () => selectChain, update: () => updateChain } };
});

vi.mock("imagekit", () => ({
  default: class {
    url(opts: { src: string }) {
      state.urlCalls.push(opts);
      return `${opts.src}?ik-s=signed`;
    }
  },
}));

import { GET } from "./route";

const TOKEN = "A".repeat(32);
const ENDPOINT = "https://ik.imagekit.io/droply";

function rowWith(fileUrl: string) {
  return [
    {
      link: { id: "link-1", token: TOKEN, revokedAt: null, expiresAt: null },
      file: { fileUrl, isTrash: false, isFolder: false },
    },
  ];
}

async function call() {
  const request = new NextRequest(`http://localhost:3000/s/${TOKEN}`);
  return GET(request, { params: Promise.resolve({ token: TOKEN }) });
}

describe("GET /s/[token]", () => {
  beforeEach(() => {
    state.rows = [];
    state.updates = 0;
    state.urlCalls = [];
    vi.stubEnv("NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT", ENDPOINT);
    vi.stubEnv("NEXT_PUBLIC_IMAGEKIT_PUBLIC_KEY", "pub");
    vi.stubEnv("IMAGEKIT_PRIVATE_KEY", "priv");
  });

  it("redirects to /share-unavailable for a path-traversal fileUrl and never signs or counts a view", async () => {
    state.rows = rowWith(`${ENDPOINT}/../attacker/x`);
    const response = await call();
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toMatch(/\/share-unavailable$/);
    expect(state.urlCalls).toHaveLength(0);
    expect(state.updates).toBe(0);
  });

  it("redirects to /share-unavailable for an encoded-dot traversal fileUrl", async () => {
    state.rows = rowWith(`${ENDPOINT}/%2e%2e/attacker/x`);
    const response = await call();
    expect(response.headers.get("location")).toMatch(/\/share-unavailable$/);
  });

  it("redirects to a signed URL for a trusted fileUrl and counts the view", async () => {
    state.rows = rowWith(`${ENDPOINT}/files/a.png`);
    const response = await call();
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe(`${ENDPOINT}/files/a.png?ik-s=signed`);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(state.urlCalls).toHaveLength(1);
    expect(state.updates).toBe(1);
  });

  it("redirects to /share-unavailable when no row is found", async () => {
    state.rows = [];
    const response = await call();
    expect(response.headers.get("location")).toMatch(/\/share-unavailable$/);
  });
});
