import { pushWorkbook, sheetsMode } from "@/lib/google-sheets"
import { fail, json, live, readJson } from "@/lib/http"
import { isSheetTab, SHEET_TABS, toCsv, toTsv } from "@/lib/sheets-format"
import { currentWorkbook } from "@/lib/store"
import { zipStored } from "@/lib/zip"

function download(body: string | Buffer, contentType: string, filename: string) {
  const payload = typeof body === "string" ? body : new Uint8Array(body)
  return new Response(payload, {
    headers: {
      "Content-Type": contentType,
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  })
}

export async function GET(request: Request) {
  try {
    await live()
    const url = new URL(request.url)
    const format = url.searchParams.get("format")
    const tab = url.searchParams.get("tab")
    const book = await currentWorkbook()
    if (format === "csv" || format === "tsv") {
      const ext = format === "csv" ? "csv" : "tsv"
      const render = format === "csv" ? toCsv : toTsv
      const contentType = format === "csv" ? "text/csv; charset=utf-8" : "text/tab-separated-values; charset=utf-8"
      if (tab) {
        if (!isSheetTab(tab)) return json({ error: "Unknown sheet tab." }, 400)
        return download(render(book[tab]), contentType, `${tab}.${ext}`)
      }
      const archive = zipStored(SHEET_TABS.map((name) => ({ name: `${name}.${ext}`, data: render(book[name]) })))
      return download(archive, "application/zip", `family-santa-${format}.zip`)
    }
    return json({ tabs: book, sheets: { mode: sheetsMode() } })
  } catch (error) {
    return fail(error)
  }
}

export async function POST(request: Request) {
  try {
    const body = await readJson(request)
    if (body.action !== "sync") return json({ error: "Unknown sheets action." }, 400)
    const result = await pushWorkbook(await currentWorkbook())
    return json(result)
  } catch (error) {
    return fail(error)
  }
}
