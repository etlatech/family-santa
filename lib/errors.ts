export class StoreError extends Error {
  status: number

  constructor(message: string, status = 400) {
    super(message)
    this.name = "StoreError"
    this.status = status
  }
}

export function logError(error: unknown) {
  const message = error instanceof Error ? error.message : "Unknown error"
  if (/postgres:\/\//i.test(message) || /password/i.test(message) || /private_key/i.test(message)) {
    console.error("Request failed")
    return
  }
  console.error(message)
}
