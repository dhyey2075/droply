import { describe, expect, it } from "vitest";
import { buildViewConditions, isTrashRoot } from "./view";

describe("isTrashRoot", () => {
  it("is a trash root when trashed and its parent is not trashed", () => {
    const byId = new Map([["p", { isTrash: false }]]);
    expect(isTrashRoot({ isTrash: true, parentId: "p" }, byId)).toBe(true);
  });

  it("is not a trash root when its parent is also trashed", () => {
    const byId = new Map([["p", { isTrash: true }]]);
    expect(isTrashRoot({ isTrash: true, parentId: "p" }, byId)).toBe(false);
  });

  it("keeps separate deletion batches visible under a trashed folder", () => {
    const trashedAt = new Date("2026-10-10T00:00:00Z");
    const parent = new Map([["p", { isTrash: true, trashedAt }]]);
    const child = { isTrash: true, parentId: "p", trashedAt: new Date(trashedAt) };
    expect(isTrashRoot(child, parent)).toBe(false);
    expect(isTrashRoot({ ...child, trashedAt: new Date("2026-10-01T00:00:00Z") }, parent)).toBe(true);
  });

  it("is a trash root when it has no parent", () => {
    expect(isTrashRoot({ isTrash: true, parentId: null }, new Map())).toBe(true);
  });

  it("is never a trash root when not trashed", () => {
    expect(isTrashRoot({ isTrash: false, parentId: null }, new Map())).toBe(false);
  });
});

describe("buildViewConditions", () => {
  it("scopes folder view to the parent folder", () => {
    const v = buildViewConditions("folder", "user_1");
    expect(v.scopeToParent).toBe(true);
    expect(v.limit).toBeUndefined();
    expect(v.order).toBe("name");
    expect(v.conditions).toHaveLength(2);
  });

  it("starred view ignores the parent and adds a starred condition", () => {
    const v = buildViewConditions("starred", "user_1");
    expect(v.scopeToParent).toBe(false);
    expect(v.order).toBe("name");
    expect(v.conditions).toHaveLength(3);
  });

  it("trash view ignores the parent and filters trash roots in JS", () => {
    const v = buildViewConditions("trash", "user_1");
    expect(v.scopeToParent).toBe(false);
    expect(v.trashRootsOnly).toBe(true);
    expect(v.conditions).toHaveLength(2);
  });

  it("recent view ignores the parent, excludes folders, orders by update, limits to 8", () => {
    const v = buildViewConditions("recent", "user_1");
    expect(v.scopeToParent).toBe(false);
    expect(v.order).toBe("updatedAt");
    expect(v.limit).toBe(8);
    expect(v.conditions).toHaveLength(3);
  });
});
