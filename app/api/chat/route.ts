import { asString, fail, json, readJson } from "@/lib/http"
import { recordIncoming } from "@/lib/store"

export async function POST(request: Request) {
  try {
    const body = await readJson(request)
    const result = await recordIncoming({
      wisherId: asString(body.wisherId),
      text: asString(body.text),
      channel: "web",
    })
    return json(result)
  } catch (error) {
    return fail(error)
  }
}
