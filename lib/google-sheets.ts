import crypto from "node:crypto"
import { StoreError } from "./errors"
import { SHEET_TABS, type Workbook } from "./sheets-format"

export type SheetsMode = "service_account" | "apps_script" | "none"

type ServiceAccount = {
  client_email: string
  private_key: string
}

let tokenCache: { email: string; token: string; exp: number } | null = null

export function sheetsMode(): SheetsMode {
  const id = process.env.GOOGLE_SHEET_ID?.trim()
  const account = process.env.GOOGLE_SERVICE_ACCOUNT_JSON?.trim()
  const hook = process.env.GOOGLE_APPS_SCRIPT_URL?.trim()
  if (id && account) return "service_account"
  if (hook) return "apps_script"
  return "none"
}

function sheetId(): string {
  const id = process.env.GOOGLE_SHEET_ID?.trim() ?? ""
  if (!/^[a-zA-Z0-9_-]{10,}$/.test(id)) {
    throw new StoreError("Set GOOGLE_SHEET_ID to the id in the spreadsheet URL.")
  }
  return id
}

function loadServiceAccount(): ServiceAccount {
  const raw = process.env.GOOGLE_SERVICE_ACCOUNT_JSON?.trim() ?? ""
  if (!raw.startsWith("{")) throw new StoreError("Set GOOGLE_SERVICE_ACCOUNT_JSON to the service account JSON.")
  try {
    const parsed = JSON.parse(raw) as { client_email?: string; private_key?: string }
    if (!parsed.client_email || !parsed.private_key) {
      throw new StoreError("The service account JSON needs client_email and private_key.")
    }
    const privateKey = parsed.private_key.includes("\\n") ? parsed.private_key.replace(/\\n/g, "\n") : parsed.private_key
    return { client_email: parsed.client_email, private_key: privateKey }
  } catch (error) {
    if (error instanceof StoreError) throw error
    throw new StoreError("The service account JSON could not be read.")
  }
}

async function accessToken(account: ServiceAccount): Promise<string> {
  const now = Math.floor(Date.now() / 1000)
  if (tokenCache && tokenCache.email === account.client_email && tokenCache.exp > now + 60) return tokenCache.token
  const header = Buffer.from(JSON.stringify({ alg: "RS256", typ: "JWT" })).toString("base64url")
  const claim = Buffer.from(
    JSON.stringify({
      iss: account.client_email,
      scope: "https://www.googleapis.com/auth/spreadsheets",
      aud: "https://oauth2.googleapis.com/token",
      iat: now,
      exp: now + 3600,
    }),
  ).toString("base64url")
  const unsigned = `${header}.${claim}`
  const signature = crypto.createSign("RSA-SHA256").update(unsigned).sign(account.private_key).toString("base64url")
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: `${unsigned}.${signature}`,
    }),
    signal: AbortSignal.timeout(15000),
  })
  if (!response.ok) throw new StoreError("Google rejected the service account.", 502)
  const payload = (await response.json()) as { access_token?: string }
  if (!payload.access_token) throw new StoreError("Google did not return an access token.", 502)
  tokenCache = { email: account.client_email, token: payload.access_token, exp: now + 3600 }
  return payload.access_token
}

function sheetsFailure(status: number): string {
  if (status === 401 || status === 403) return "Google refused the update. Share the sheet with the service account as an editor."
  if (status === 404) return "That spreadsheet was not found."
  return "Google Sheets did not accept the update."
}

async function ensureTabs(token: string, id: string) {
  const response = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${id}?fields=sheets.properties.title`, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(15000),
  })
  if (!response.ok) throw new StoreError(sheetsFailure(response.status), 502)
  const payload = (await response.json()) as { sheets?: { properties?: { title?: string } }[] }
  const existing = new Set((payload.sheets ?? []).map((sheet) => sheet.properties?.title).filter((title): title is string => Boolean(title)))
  const missing = SHEET_TABS.filter((tab) => !existing.has(tab))
  if (missing.length === 0) return
  const created = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${id}:batchUpdate`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ requests: missing.map((title) => ({ addSheet: { properties: { title } } })) }),
    signal: AbortSignal.timeout(15000),
  })
  if (!created.ok) throw new StoreError(sheetsFailure(created.status), 502)
}

async function writeTab(token: string, id: string, title: string, rows: string[][]) {
  const clearTarget = encodeURIComponent(`${title}!A:Z`)
  await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${id}/values/${clearTarget}:clear`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: "{}",
    signal: AbortSignal.timeout(15000),
  })
  const range = encodeURIComponent(`${title}!A1`)
  const response = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${id}/values/${range}?valueInputOption=RAW`,
    {
      method: "PUT",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ range: `${title}!A1`, majorDimension: "ROWS", values: rows }),
      signal: AbortSignal.timeout(15000),
    },
  )
  if (!response.ok) throw new StoreError(sheetsFailure(response.status), 502)
}

async function pushServiceAccount(book: Workbook) {
  const id = sheetId()
  const token = await accessToken(loadServiceAccount())
  await ensureTabs(token, id)
  for (const tab of SHEET_TABS) await writeTab(token, id, tab, book[tab])
}

async function pushAppsScript(book: Workbook) {
  const raw = process.env.GOOGLE_APPS_SCRIPT_URL?.trim() ?? ""
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    throw new StoreError("GOOGLE_APPS_SCRIPT_URL is not a valid URL.")
  }
  if (url.protocol !== "https:") throw new StoreError("GOOGLE_APPS_SCRIPT_URL must start with https.")
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      spreadsheetId: process.env.GOOGLE_SHEET_ID?.trim() || undefined,
      tabs: book,
    }),
    signal: AbortSignal.timeout(20000),
  })
  if (!response.ok) throw new StoreError("The Apps Script webhook did not accept the sheet.", 502)
}

export async function pushWorkbook(book: Workbook): Promise<{ ok: boolean; mode: SheetsMode; message: string }> {
  const mode = sheetsMode()
  if (mode === "none") {
    return {
      ok: false,
      mode,
      message: "Google Sheets is not connected. CSV and TSV export work now. Add GOOGLE_SHEET_ID plus a service account, or GOOGLE_APPS_SCRIPT_URL.",
    }
  }
  if (mode === "service_account") await pushServiceAccount(book)
  else await pushAppsScript(book)
  return { ok: true, mode, message: "The four sheet tabs were updated." }
}
