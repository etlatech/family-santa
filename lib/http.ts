import { connection } from "next/server"
import { StoreError, logError } from "./errors"

export async function live() {
  await connection()
}

export function json(data: unknown, status = 200) {
  return Response.json(data, {
    status,
    headers: { "Cache-Control": "no-store" },
  })
}

export function fail(error: unknown) {
  if (error instanceof StoreError) return json({ error: error.message }, error.status)
  logError(error)
  return json({ error: "Something went wrong on the list." }, 500)
}

export async function readJson(request: Request): Promise<Record<string, unknown>> {
  const body = await request.json().catch(() => null)
  if (!body || typeof body !== "object" || Array.isArray(body)) return {}
  return body as Record<string, unknown>
}

export function asString(value: unknown): string {
  return typeof value === "string" ? value : ""
}
