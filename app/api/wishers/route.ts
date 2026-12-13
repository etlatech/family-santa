import { asString, fail, json, live, readJson } from "@/lib/http"
import { createWisher, listWishers } from "@/lib/store"

export async function GET() {
  try {
    await live()
    return json({ wishers: await listWishers() })
  } catch (error) {
    return fail(error)
  }
}

export async function POST(request: Request) {
  try {
    const body = await readJson(request)
    const wisher = await createWisher({ name: asString(body.name) })
    return json({ wisher })
  } catch (error) {
    return fail(error)
  }
}
