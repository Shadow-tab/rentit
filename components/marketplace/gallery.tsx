"use client"

import { useState } from "react"
import { ProductPhoto } from "./product-photo"

export function Gallery({ title, photos }: { title: string; photos: { url: string; alt: string }[] }) {
  const [position, setPosition] = useState(0)
  const current = photos[position]
  return (
    <div className="gallery">
      <div className="gallery-main"><ProductPhoto url={current?.url} alt={current?.alt || title} sizes="(max-width: 767px) 94vw, 680px" /></div>
      {photos.length > 1 && <div className="gallery-thumbs" aria-label="Product photos">
        {photos.map(({ url, alt }, index) => <button key={`${url}-${index}`} type="button" aria-pressed={position === index} aria-label={`Show photo ${index + 1}`} onClick={() => setPosition(index)}>
          <ProductPhoto url={url} alt={alt} sizes="72px" />
        </button>)}
      </div>}
    </div>
  )
}
