import { asString, fail, json, readJson } from "@/lib/http"
import { updateWisher } from "@/lib/store"

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params
    const body = await readJson(request)
    const budget = body.budgetLimit == null || body.budgetLimit === "" ? undefined : Number(body.budgetLimit)
    const wisher = await updateWisher(id, {
      budgetLimit: budget,
      notes: body.notes == null ? undefined : asString(body.notes),
      group: body.group == null ? undefined : asString(body.group),
    })
    return json({ wisher })
  } catch (error) {
    return fail(error)
  }
}
