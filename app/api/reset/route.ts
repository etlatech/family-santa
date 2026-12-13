import { fail, json, readJson } from "@/lib/http"
import { resetDemo } from "@/lib/store"

export async function POST(request: Request) {
  try {
    const body = await readJson(request)
    if (body.confirm !== "reset-demo") return json({ error: "Confirm the demo reset." }, 400)
    await resetDemo()
    return json({ ok: true })
  } catch (error) {
    return fail(error)
  }
}
