import { fail, json, live } from "@/lib/http"
import { listMessages } from "@/lib/store"

export async function GET(request: Request) {
  try {
    await live()
    const url = new URL(request.url)
    const wisherId = url.searchParams.get("wisherId") ?? undefined
    return json({ messages: await listMessages(80, wisherId) })
  } catch (error) {
    return fail(error)
  }
}
