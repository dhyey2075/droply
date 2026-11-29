import { describe, expect, it } from "vitest";
import { buildFolderPath } from "./path";
import { ROOT_PARENT_ID } from "./tree";

const byId = new Map([
  ["a", { name: "Work", parentId: null }],
  ["b", { name: "Reports", parentId: "a" }],
]);

describe("buildFolderPath", () => {
  it("returns My files for root", () => {
    expect(buildFolderPath(ROOT_PARENT_ID, byId)).toBe("My files");
    expect(buildFolderPath(null, byId)).toBe("My files");
  });

  it("builds the full chain for nested folders", () => {
    expect(buildFolderPath("b", byId)).toBe("My files / Work / Reports");
  });
});
