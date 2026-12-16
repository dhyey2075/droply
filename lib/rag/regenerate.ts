export type ChatRow = { id: string; role: "user" | "assistant" | "system"; content: string };

export function pickRegenerateTarget(
  rows: ChatRow[]
): { userMessageId: string; question: string; assistantIdToDelete: string | null } | null {
  let lastUserIndex = -1;
  for (let i = rows.length - 1; i >= 0; i--) {
    if (rows[i].role === "user") {
      lastUserIndex = i;
      break;
    }
  }
  if (lastUserIndex === -1) return null;

  const trailing = rows.slice(lastUserIndex + 1);
  const assistant = trailing.find((r) => r.role === "assistant");
  return {
    userMessageId: rows[lastUserIndex].id,
    question: rows[lastUserIndex].content,
    assistantIdToDelete: assistant ? assistant.id : null,
  };
}
