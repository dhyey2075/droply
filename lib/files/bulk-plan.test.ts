import { describe, expect, it } from "vitest";
import { planRestore, planTrash, type PlanNode } from "./bulk-plan";
import { ROOT_PARENT_ID } from "./tree";

const at = (iso: string) => new Date(iso);

const nodes: PlanNode[] = [
  { id: "f", parentId: null, isFolder: true, isTrash: false, trashedAt: null },
  { id: "g", parentId: "f", isFolder: false, isTrash: false, trashedAt: null },
  { id: "h", parentId: "f", isFolder: false, isTrash: false, trashedAt: null },
  { id: "x", parentId: null, isFolder: false, isTrash: false, trashedAt: null },
];

describe("planTrash", () => {
  it("includes the folder and all its children", () => {
    expect(planTrash(["f"], nodes).sort()).toEqual(["f", "g", "h"]);
  });

  it("does not include unrelated items", () => {
    expect(planTrash(["x"], nodes)).toEqual(["x"]);
  });

  it("skips items that are already trashed", () => {
    const withTrashed = nodes.map((n) =>
      n.id === "g" ? { ...n, isTrash: true, trashedAt: at("2026-11-01T10:00:00Z") } : n
    );
    expect(planTrash(["f"], withTrashed).sort()).toEqual(["f", "h"]);
  });

  it("never expands the root sentinel into the whole root level", () => {
    const rooted: PlanNode[] = nodes.map((n) =>
      n.parentId === null ? { ...n, parentId: ROOT_PARENT_ID } : n
    );
    expect(planTrash([ROOT_PARENT_ID], rooted)).toEqual([]);
  });
});

describe("planRestore", () => {
  const trashedAt = at("2026-11-01T10:00:00Z");
  const trashed: PlanNode[] = [
    { id: "f", parentId: null, isFolder: true, isTrash: true, trashedAt },
    { id: "g", parentId: "f", isFolder: false, isTrash: true, trashedAt },
    { id: "h", parentId: "f", isFolder: false, isTrash: true, trashedAt: at("2026-11-02T10:00:00Z") },
  ];

  it("restores only the same trash batch as the root", () => {
    const plan = planRestore(["f"], trashed);
    expect(plan.ids.sort()).toEqual(["f", "g"]);
  });

  it("re-parents a restored root whose parent is still trashed", () => {
    const withTrashedParent: PlanNode[] = [
      { id: "p", parentId: null, isFolder: true, isTrash: true, trashedAt },
      { id: "c", parentId: "p", isFolder: true, isTrash: true, trashedAt },
    ];
    const plan = planRestore(["c"], withTrashedParent);
    expect(plan.reparentIds).toEqual(["c"]);
  });

  it("does not re-parent when the parent is active", () => {
    const plan = planRestore(["g"], trashed.map((n) => (n.id === "f" ? { ...n, isTrash: false, trashedAt: null } : n)));
    expect(plan.reparentIds).toEqual([]);
  });

  it("ignores roots that are not trashed", () => {
    expect(planRestore(["x"], nodes)).toEqual({ ids: [], reparentIds: [] });
  });
});
