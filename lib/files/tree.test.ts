import { describe, expect, it } from "vitest";
import {
  collectSubtreeIds,
  isInvalidMove,
  normalizeParentId,
  ROOT_PARENT_ID,
  type TreeNode,
} from "./tree";

const nodes: TreeNode[] = [
  { id: "a", parentId: null },
  { id: "b", parentId: "a" },
  { id: "c", parentId: "b" },
  { id: "d", parentId: ROOT_PARENT_ID },
  { id: "e", parentId: "d" },
];

describe("collectSubtreeIds", () => {
  it("returns the folder and every descendant", () => {
    expect([...collectSubtreeIds(["a"], nodes)].sort()).toEqual(["a", "b", "c"]);
  });

  it("returns only the item itself when it has no children", () => {
    expect([...collectSubtreeIds(["c"], nodes)]).toEqual(["c"]);
  });

  it("handles several roots without duplicates", () => {
    expect([...collectSubtreeIds(["a", "b"], nodes)].sort()).toEqual(["a", "b", "c"]);
  });
});

describe("isInvalidMove", () => {
  it("rejects moving a folder into itself", () => {
    expect(isInvalidMove(["a"], "a", nodes)).toBe(true);
  });

  it("rejects moving a folder into one of its descendants", () => {
    expect(isInvalidMove(["a"], "c", nodes)).toBe(true);
  });

  it("allows moving into a sibling branch", () => {
    expect(isInvalidMove(["b"], "d", nodes)).toBe(false);
  });

  it("allows moving to the root sentinel", () => {
    expect(isInvalidMove(["c"], ROOT_PARENT_ID, nodes)).toBe(false);
  });

  it("allows moving to null (root)", () => {
    expect(isInvalidMove(["c"], null, nodes)).toBe(false);
  });
});

describe("normalizeParentId", () => {
  it("maps null and undefined to the root sentinel", () => {
    expect(normalizeParentId(null)).toBe(ROOT_PARENT_ID);
    expect(normalizeParentId(undefined)).toBe(ROOT_PARENT_ID);
  });

  it("keeps real folder ids", () => {
    expect(normalizeParentId("abc")).toBe("abc");
  });
});
