import { describe, expect, it, vi } from "vitest"
import { expiresAt } from "./retention"
import { removeObject } from "./cleanup"

describe("Trash retention", () => {
  it("expires after exactly 30 days, including across month and timezone boundaries", () => {
    expect(new Date(expiresAt("2026-02-14T10:00:00+05:30")).toISOString())
      .toBe("2026-03-16T04:30:00.000Z")
  })

  it("allows a retry to finish if the storage object is already gone", async () => {
    const deleteFile = vi.fn().mockRejectedValue({ $ResponseMetadata: { statusCode: 404 } })
    await expect(removeObject({ deleteFile }, "object")).resolves.toBeUndefined()
    expect(deleteFile).toHaveBeenCalledWith("object")
  })

  it.each([403, 429, 500])("keeps storage failures retryable on HTTP %d", async statusCode => {
    const error = { $ResponseMetadata: { statusCode } }
    const deleteFile = vi.fn().mockRejectedValue(error)
    await expect(removeObject({ deleteFile }, "object")).rejects.toBe(error)
  })
})
