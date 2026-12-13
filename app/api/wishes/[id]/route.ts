import { asString, fail, json, readJson } from "@/lib/http"
import { updateWish } from "@/lib/store"
import { isPriority, isWishStatus, type Priority, type WishStatus } from "@/lib/types"

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params
    const body = await readJson(request)
    let status: WishStatus | undefined
    let priority: Priority | undefined
    if (body.status != null) {
      const value = asString(body.status)
      if (!isWishStatus(value)) return json({ error: "Unknown status." }, 400)
      status = value
    }
    if (body.priority != null) {
      const value = asString(body.priority)
      if (!isPriority(value)) return json({ error: "Unknown priority." }, 400)
      priority = value
    }
    let estimatedPrice: number | null | undefined
    if ("estimatedPrice" in body) {
      if (body.estimatedPrice == null || body.estimatedPrice === "") estimatedPrice = null
      else estimatedPrice = Number(body.estimatedPrice)
    }
    const wish = await updateWish(id, {
      productUrl: "productUrl" in body ? asString(body.productUrl) : undefined,
      store: "store" in body ? asString(body.store) : undefined,
      notes: "notes" in body ? asString(body.notes) : undefined,
      status,
      priority,
      estimatedPrice,
    })
    return json({ wish })
  } catch (error) {
    return fail(error)
  }
}
