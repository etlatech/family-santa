import { StoreError, logError } from "@/lib/errors"
import { live } from "@/lib/http"
import { recordIncoming, resolveTwilioWisher } from "@/lib/store"
import { twilioSignatureValid, twimlMessage } from "@/lib/twilio"

function xml(message: string, status = 200) {
  return new Response(twimlMessage(message), {
    status,
    headers: {
      "Content-Type": "text/xml; charset=utf-8",
      "Cache-Control": "no-store",
    },
  })
}

async function readTwilio(request: Request): Promise<{ params: URLSearchParams; from: string; body: string; profileName: string; sid: string }> {
  const type = request.headers.get("content-type") ?? ""
  if (type.includes("application/json")) {
    const json = (await request.json().catch(() => ({}))) as Record<string, unknown>
    const params = new URLSearchParams()
    for (const key of ["From", "Body", "ProfileName", "MessageSid"]) {
      const value = json[key]
      if (typeof value === "string") params.set(key, value)
    }
    return {
      params,
      from: params.get("From") ?? "",
      body: (params.get("Body") ?? "").slice(0, 2000),
      profileName: params.get("ProfileName") ?? "",
      sid: params.get("MessageSid") ?? "",
    }
  }
  const text = await request.text()
  const params = new URLSearchParams(text)
  return {
    params,
    from: params.get("From") ?? "",
    body: (params.get("Body") ?? "").slice(0, 2000),
    profileName: params.get("ProfileName") ?? "",
    sid: params.get("MessageSid") ?? "",
  }
}

export async function GET() {
  await live()
  return xml("Family Santa is listening. Point a Twilio SMS or WhatsApp webhook at this address.")
}

export async function POST(request: Request) {
  try {
    const token = process.env.TWILIO_AUTH_TOKEN?.trim() ?? ""
    const incoming = await readTwilio(request)
    if (token) {
      const signature = request.headers.get("x-twilio-signature") ?? ""
      const signedUrl = process.env.TWILIO_WEBHOOK_URL?.trim() || request.url
      if (!twilioSignatureValid(signedUrl, incoming.params, signature, token)) {
        return xml("I couldn't verify that message.", 403)
      }
    }
    const wisher = await resolveTwilioWisher(incoming.from, incoming.profileName)
    const result = await recordIncoming({
      wisherId: wisher.id,
      text: incoming.body,
      channel: "twilio",
      externalSid: incoming.sid,
    })
    return xml(result.reply)
  } catch (error) {
    logError(error)
    const message = error instanceof StoreError ? error.message : "I couldn't write that down. Send it once more."
    return xml(message)
  }
}
