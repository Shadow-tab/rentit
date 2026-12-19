import { ImageIcon } from "lucide-react"
import Image from "next/image"
import { photoSource } from "@/lib/marketplace/presentation"

export function ProductPhoto({ url, alt, sizes }: { url?: string | null; alt: string; sizes: string }) {
  if (!url) return <div className="photo-placeholder"><ImageIcon size={32} aria-label="No product photo" role="img" /></div>
  const src = photoSource(url)
  return <Image src={src} alt={alt} fill sizes={sizes} unoptimized={!src.startsWith("/")} referrerPolicy="no-referrer" className="object-cover" />
}
