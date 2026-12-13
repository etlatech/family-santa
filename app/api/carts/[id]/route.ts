import { asString, fail, json, readJson } from "@/lib/http"
import { updateCart } from "@/lib/store"

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params
    const body = await readJson(request)
    const action = asString(body.action)
    if (action !== "approve" && action !== "reject" && action !== "purchase") {
      return json({ error: "Unknown cart action." }, 400)
    }
    const cart = await updateCart(id, action, asString(body.approvedBy), asString(body.note))
    return json({ cart })
  } catch (error) {
    return fail(error)
  }
}
