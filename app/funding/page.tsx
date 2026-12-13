import type { Metadata } from "next"
import { FundingApp } from "@/components/funding-app"

export const metadata: Metadata = {
  title: "Funding",
  description: "See who is funding the family holiday budget, and add to it by text.",
}

export default function FundingPage() {
  return <FundingApp />
}
