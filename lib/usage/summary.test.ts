import { describe, expect, it } from "vitest";
import { summarizeUsage } from "./summary";

describe("summarizeUsage", () => {
  it("sums sizes and counts only non-folder active files", () => {
    const summary = summarizeUsage({
      rows: [
        { size: 100, isFolder: false, isTrash: false, indexingStatus: "COMPLETED" },
        { size: 50, isFolder: false, isTrash: false, indexingStatus: "PENDING" },
        { size: 0, isFolder: true, isTrash: false, indexingStatus: "INVALID" },
        { size: 999, isFolder: false, isTrash: true, indexingStatus: "COMPLETED" },
      ],
      conversationCount: 2,
      fileLimit: 5,
    });
    expect(summary.usedBytes).toBe(150);
    expect(summary.fileCount).toBe(2);
    expect(summary.indexedCount).toBe(1);
    expect(summary.conversationCount).toBe(2);
    expect(summary.isUnlimited).toBe(false);
  });

  it("reports unlimited accounts", () => {
    const summary = summarizeUsage({ rows: [], conversationCount: 0, fileLimit: -1 });
    expect(summary.isUnlimited).toBe(true);
    expect(summary.limitLabel).toBe("Unlimited files");
  });
});
