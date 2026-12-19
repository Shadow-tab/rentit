# Rent!t marketplace

Explore uses URL parameters for search, city, neighborhood, category, PKR price bounds, and ordering. Results are server-rendered and paginated in groups of 12. Guests can browse; a session is required to publish, save or request a listing. Public listing pages expose an item’s area and city plus an explicitly chosen display name or business name. Exact pickup details are arranged directly between the parties.

The marketplace presentation migration adds optional condition and owner display fields and marks demonstration inventory. Development seeding creates nine published, labeled demo listings across the available categories. These listings can be browsed and saved. Requests are available on genuine, published listings and are processed by the existing booking engine. A request stays pending until the owner accepts it. The booking view supports existing participant transitions, and the detail page shows reservation dates and a daily-rate estimate. There is no hosted payment, delivery, or in-app messaging.

## Local development

Use only the confirmed Rent!t development database.

```bash
npm run db:check
RENTIT_CONFIRM_DEV_DB=yes npm run db:migrate
RENTIT_CONFIRM_DEV_DB=yes npm run db:seed
npm run dev
```

The integration command `RENTIT_CONFIRM_DEV_DB=yes npm run db:verify` exercises database-backed account and rental flows against the local server and removes temporary fixtures.

## Design and imagery

The application uses Plus Jakarta Sans, Lucide, shadcn/Radix primitives and the existing React Bits registry. Spotlight Card highlights the rental instructions. Glass Surface is used as a decorative Mobility treatment with refraction disabled. Native links, forms and listings work independently of the effects. The custom loader only appears during route suspension. Reduced-motion CSS keeps its brand mark static. The [upstream React Bits license notice](third-party/react-bits.md) covers the two registry components.

The original studio images in [public/equipment](../public/equipment/) were generated with the built-in ImageGen tool, then cropped and encoded as local WebP assets. They depict illustrative equipment without vendor branding.

- Hero prompt. “Ads-marketing product photography, landscape 3:2, silent brand-free editorial still life in a dark violet photographic studio. On two low matte purple plinths a black mirrorless camera with an imposing lens on the left, a compact yellow-black cordless drill upright in the middle and an unbranded charcoal portable generator with a black frame on the right. All three pieces clearly recognizable, composed as premium real equipment, camera at three-quarter view; violet rim light and soft lilac background spotlight. Objects fully inside frame with spare space at all edges and positioned centrally. Deep violet soft realistic shadows, subtly textured surfaces. No people, no lettering, no logos, no borders, no UI.”
- Catalog prompt. “Product-mockup photo contact sheet, exactly 3 columns by 3 rows of equal size, no margin, exact horizontal and vertical thirds, no gutters, each cell is its own independent landscape studio product photo on softly tinted seamless background, product centered with padding to fit each cell. Row 1: black mirrorless camera on lavender; yellow portable generator on light sand; green cordless drill on pale violet. Row 2: two black stage speakers on warm gray; stainless catering chafing dish on pale beige; portable white projector on pale lavender. Row 3: white compact carpet cleaner on lavender gray; two tan folding wooden chairs on peach; dark green two-person dome tent on sage. Natural photorealistic texture and commercial studio shadows, no people, no text, no labels, no branding, no additional objects.”
