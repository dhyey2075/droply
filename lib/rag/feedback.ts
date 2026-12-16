/**
 * messages.feedback is a smallint column (1 = up, -1 = down, null = none).
 * The public API uses "up" | "down" | null.
 */
export type FeedbackValue = "up" | "down" | null;

export function feedbackToDb(value: FeedbackValue): 1 | -1 | null {
  if (value === "up") return 1;
  if (value === "down") return -1;
  return null;
}

export function feedbackFromDb(value: number | null | undefined): FeedbackValue {
  if (value === 1) return "up";
  if (value === -1) return "down";
  return null;
}
