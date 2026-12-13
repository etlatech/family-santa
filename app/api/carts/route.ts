import { fail, json, readJson } from "@/lib/http"
import { createCarts } from "@/lib/store"

export async function POST(request: Request) {
  try {
    const body = await readJson(request)
    const wishIds = Array.isArray(body.wishIds) ? body.wishIds.filter((id): id is string => typeof id === "string") : undefined
    const result = await createCarts({ wishIds, autoGroup: body.autoGroup === true })
    return json(result)
  } catch (error) {
    return fail(error)
  }
}
