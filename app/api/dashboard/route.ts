import { fail, json, live } from "@/lib/http"
import { sheetsMode } from "@/lib/google-sheets"
import { onePasswordStatus } from "@/lib/onepassword"
import { getDashboard } from "@/lib/store"

export async function GET() {
  try {
    await live()
    const dashboard = await getDashboard()
    return json({ ...dashboard, sheets: { mode: sheetsMode() }, onePassword: onePasswordStatus() })
  } catch (error) {
    return fail(error)
  }
}
