// The santas-helper vault is hackathon-only. It may hold fake store logins
// and fake payment instruments. Never log or return the token.
export function onePasswordStatus(): { configured: boolean; vault: string } {
  const token = process.env.OP_SERVICE_ACCOUNT_TOKEN?.trim() ?? ""
  return {
    configured: token.length > 0,
    vault: "santas-helper",
  }
}
