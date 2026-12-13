import { fail, json, live } from "@/lib/http"
import { getFundingView } from "@/lib/store"

export async function GET() {
  try {
    await live()
    return json(await getFundingView())
  } catch (error) {
    return fail(error)
  }
}
