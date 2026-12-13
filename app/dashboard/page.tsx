import type { Metadata } from "next"
import { DashboardApp } from "@/components/dashboard-app"

export const metadata: Metadata = {
  title: "Dashboard",
  description: "Prep carts, approve purchases, and watch the family wish list fill in.",
}

export default function DashboardPage() {
  return <DashboardApp />
}
