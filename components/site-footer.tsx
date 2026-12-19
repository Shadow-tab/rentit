import Link from "next/link"
import { Brand } from "./brand"

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="shell footer-inner">
        <div><Link href="/" className="wordmark" aria-label="Rent!t home"><Brand /></Link><p>Rent nearby. Own less.</p></div>
        <nav aria-label="Footer navigation">
          <Link href="/explore">Explore</Link><Link href="/list">List an item</Link><Link href="/#how-it-works">How it works</Link>
        </nav>
        <small>Built for Pakistan · Rent!t</small>
      </div>
    </footer>
  )
}
