import { deleteRequest } from "@/lib/files/delete-request"

export function DELETE(request: Request) {
  return deleteRequest(request, false)
}
