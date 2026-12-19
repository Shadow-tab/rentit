"use client"

import { CalendarDays, Compass, House, Moon, Plus, Sun, UserRound } from "lucide-react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useTheme } from "next-themes"
import { Brand } from "./brand"
import { Button } from "./ui/button"

const links = [
  { href: "/", label: "Home", icon: House },
  { href: "/explore", label: "Explore", icon: Compass },
  { href: "/list", label: "List Item", icon: Plus },
  { href: "/bookings", label: "Bookings", icon: CalendarDays },
  { href: "/account", label: "Profile", icon: UserRound },
]

export function SiteNavigation({ signedIn }: { signedIn: boolean }) {
  const pathname = usePathname()
  const { resolvedTheme, setTheme } = useTheme()
  const current = (href: string) => {
    if (pathname === href) return true
    if (href === "/explore" && pathname.startsWith("/listings/")) return true
    return href !== "/" && pathname.startsWith(`${href}/`)
  }
  return (
    <>
      <header className="site-header">
        <div className="shell nav-inner">
          <Link href="/" className="wordmark" aria-label="Rent!t home"><Brand /></Link>
          <nav className="desktop-nav" aria-label="Main navigation">
            {links.filter(({ href }) => href !== "/list" && href !== "/account").map(({ href, label }) => (
              <Link key={href} href={href} aria-current={current(href) ? "page" : undefined}>{label}</Link>
            ))}
          </nav>
          <div className="nav-actions">
            <Button variant="ghost" size="icon" className="theme-toggle" type="button" aria-label="Toggle light or dark theme" onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}>
              <Moon className="dark:hidden" aria-hidden="true" /><Sun className="hidden dark:block" aria-hidden="true" />
            </Button>
            <Link className="nav-profile" href={signedIn ? "/account" : "/sign-in"}>{signedIn ? "Account" : "Sign in"}</Link>
            <Link className="action action-primary nav-list" href="/list"><Plus size={17} aria-hidden="true" /> List an item</Link>
          </div>
        </div>
      </header>
      <nav className="mobile-nav" aria-label="Mobile navigation">
        {links.map(({ href, label, icon: Icon }) => (
          <Link key={href} href={href} aria-current={current(href) ? "page" : undefined}>
            <Icon size={19} aria-hidden="true" /><span>{label}</span>
          </Link>
        ))}
      </nav>
    </>
  )
}
