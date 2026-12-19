import { Armchair, Camera, CookingPot, Drill, PartyPopper, Projector, TentTree, WashingMachine, Zap, type LucideIcon } from "lucide-react"
import Link from "next/link"
import { marketplaceHref, type Query } from "@/lib/marketplace/filters"
import { categoryLabels } from "@/lib/marketplace/presentation"
import type { CatalogOptions } from "@/lib/marketplace/catalog"

const icons: Record<string, LucideIcon> = {
  "photography-videography": Camera, "generators-power": Zap, "tools-machinery": Drill,
  events: PartyPopper, "catering-equipment": CookingPot, electronics: Projector,
  "home-appliances": WashingMachine, furniture: Armchair, "sports-outdoors": TentTree,
}

export function CategoryLinks({ groups, query = {} }: { groups: CatalogOptions["groups"]; query?: Query }) {
  const available = new Set(groups.filter((group) => group.enabled).map(({ slug }) => slug))
  return (
    <div className="category-grid">
      {Object.entries(icons).filter(([slug]) => available.has(slug)).map(([slug, Icon]) => (
        <Link className="category-tile" key={slug} href={marketplaceHref(query, { category: slug, page: "" })}>
          <span className="category-icon"><Icon size={23} aria-hidden="true" /></span>
          <span>{categoryLabels[slug]}</span>
        </Link>
      ))}
    </div>
  )
}
