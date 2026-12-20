import type { Metadata } from "next"
import { headers } from "next/headers"
import { Plus_Jakarta_Sans } from "next/font/google"
import "./globals.css"
import { ThemeProvider } from "@/components/theme-provider"
import { SiteNavigation } from "@/components/site-navigation"
import { SiteFooter } from "@/components/site-footer"
import { getSession } from "@/lib/auth/access"

const jakarta = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font-jakarta", display: "swap" })

export const metadata: Metadata = {
  title: { default: "Rent!t — Rent nearby. Own less.", template: "%s · Rent!t" },
  description: "Rent equipment from your neighborhood in Islamabad and Rawalpindi.",
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [session, requestHeaders] = await Promise.all([getSession().catch(() => null), headers()])
  return (
    <html lang="en-PK" suppressHydrationWarning className={jakarta.variable}>
      <body>
        <ThemeProvider defaultTheme="light" nonce={requestHeaders.get("x-nonce") ?? undefined}>
          <a className="skip-link" href="#main-content">Skip to content</a>
          <SiteNavigation signedIn={Boolean(session)} />
          <div id="main-content" tabIndex={-1} className="page-content">{children}</div>
          <SiteFooter />
        </ThemeProvider>
      </body>
    </html>
  )
}
