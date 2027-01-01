"use client"

import ViewAsControls from "@/components/portal/ViewAsControls"
import Link from "next/link"
import { usePathname } from "next/navigation"

const nav = [
  { href: "/dashboard/designers/britton-mane", label: "Designer Commissions" },
  { href: "/dashboard/stations", label: "Detroit Fire Stations" },
  { href: "/dashboard", label: "Overview", exact: true },
  { href: "/dashboard/users", label: "Users & Access" },
  { href: "/dashboard/organizations", label: "Departments" },
  { href: "/dashboard/onboarding", label: "Onboarding" },
  { href: "/dashboard/campaigns", label: "Campaigns" },
  { href: "/dashboard/orders", label: "Orders" },
  { href: "/dashboard/payouts", label: "Payout Engine" },
  { href: "/dashboard/applications", label: "Applications" },
  { href: "/dashboard/email-studio", label: "Email Studio" },
  { href: "/dashboard/feature-updates", label: "Feature updates" },
  { href: "/dashboard/shopify", label: "Shopify" },
  { href: "/dashboard/launch-check", label: "Launch Check" },
]

export default function DashboardChrome({ children, showActivity=false }: { children: React.ReactNode; showActivity?:boolean }) {
  const pathname = usePathname()

  const navigation = [...nav, ...(showActivity ? [{ href: "/dashboard/manakoa-help", label: "Manakoa Help" },{ href: "/dashboard/activity", label: "Activity Log" }] : [])]

  return (
    <div className="fc-app">
      <aside className="fc-app-sidebar">
        <Link href="/dashboard" className="fc-app-brand">
          <span className="fc-app-brand-mark">FC</span>
          <span className="fc-app-brand-copy">
            <strong>Fundraising Command</strong>
            <small>Platform Administration</small>
          </span>
        </Link>

        <div className="fc-nav-label">PLATFORM</div>
        <nav className="fc-app-nav" aria-label="Platform administration">
          {navigation.map((item) => {
            const active = item.exact ? pathname === item.href : pathname.startsWith(item.href)
            return <Link key={item.href} href={item.href} className={active ? "active" : ""}>{item.label}</Link>
          })}
        </nav>

        <ViewAsControls launcher/>
        <div className="fc-nav-label">PREVIEW</div>
        <nav className="fc-app-nav">
          <Link href={pathname.startsWith("/dashboard/stations") ? "/station" : "/portal"} target="_blank">{pathname.startsWith("/dashboard/stations") ? "Station Portal ↗" : "Department Portal ↗"}</Link>
          <Link href="/demo/breast-cancer-awareness" target="_blank">BCA Demo ↗</Link>
        </nav>

        <div className="fc-app-sidebar-footer">
          <Link href="/fundraisers" target="_blank">Public Fundraisers ↗</Link>
          <Link href="/apply" target="_blank">Public Application ↗</Link>
        </div>
      </aside>

      <main className="fc-app-main">
        <div className="fc-app-mobile-brand">
          <span className="fc-app-brand-mark">FC</span>
          <strong>Fundraising Command</strong>
        </div>
        <details className="fc-mobile-menu" key={pathname}>
          <summary>☰ <span>Menu</span></summary>
          <nav aria-label="Mobile platform administration"><ViewAsControls launcher/>
            {navigation.map((item) => {
              const active = item.exact ? pathname === item.href : pathname.startsWith(item.href)
              return <Link key={item.href} href={item.href} aria-current={active ? "page" : undefined}>{item.label}</Link>
            })}
            <Link href={pathname.startsWith("/dashboard/stations") ? "/station" : "/portal"} target="_blank">{pathname.startsWith("/dashboard/stations") ? "Station Portal ↗" : "Department Portal ↗"}</Link>
            <Link href="/demo/breast-cancer-awareness" target="_blank">BCA Demo ↗</Link>
            <Link href="/fundraisers" target="_blank">Public Fundraisers ↗</Link>
            <Link href="/apply" target="_blank">Public Application ↗</Link>
          </nav>
        </details>
        <div className="fc-app-content">{children}</div>
      </main>
    </div>
  )
}
