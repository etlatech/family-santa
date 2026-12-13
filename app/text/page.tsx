import type { Metadata } from "next"
import { TextApp } from "@/components/text-app"

export const metadata: Metadata = {
  title: "Text Santa",
  description: "Text a wish to the family Santa. No account required.",
}

export default function TextPage() {
  return <TextApp />
}
