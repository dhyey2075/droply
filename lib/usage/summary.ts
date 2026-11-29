import { formatFileLimit, isUnlimitedLimit } from "@/lib/admin";

export type UsageRow = {
  size: number;
  isFolder: boolean;
  isTrash: boolean;
  indexingStatus: string;
};

export type UsageSummary = {
  usedBytes: number;
  fileCount: number;
  indexedCount: number;
  conversationCount: number;
  fileLimit: number;
  isUnlimited: boolean;
  limitLabel: string;
};

export function summarizeUsage(input: {
  rows: UsageRow[];
  conversationCount: number;
  fileLimit: number;
}): UsageSummary {
  const active = input.rows.filter((r) => !r.isFolder && !r.isTrash);
  const isUnlimited = isUnlimitedLimit(input.fileLimit);
  return {
    usedBytes: active.reduce((sum, r) => sum + (r.size || 0), 0),
    fileCount: active.length,
    indexedCount: active.filter((r) => r.indexingStatus === "COMPLETED").length,
    conversationCount: input.conversationCount,
    fileLimit: input.fileLimit,
    isUnlimited,
    limitLabel: `${formatFileLimit(input.fileLimit)} files`,
  };
}
