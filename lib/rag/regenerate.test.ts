import { describe, expect, it } from "vitest";
import { pickRegenerateTarget } from "./regenerate";

const msg = (id: string, role: "user" | "assistant", content = "x") => ({ id, role, content });

describe("pickRegenerateTarget", () => {
  it("returns the last user question and the trailing assistant answer to replace", () => {
    const target = pickRegenerateTarget([
      msg("u1", "user", "first"),
      msg("a1", "assistant"),
      msg("u2", "user", "second"),
      msg("a2", "assistant"),
    ]);
    expect(target).toEqual({ userMessageId: "u2", question: "second", assistantIdToDelete: "a2" });
  });

  it("works when the answer is still missing", () => {
    const target = pickRegenerateTarget([msg("u1", "user", "q")]);
    expect(target).toEqual({ userMessageId: "u1", question: "q", assistantIdToDelete: null });
  });

  it("returns null when there is no user message", () => {
    expect(pickRegenerateTarget([])).toBeNull();
  });
});
