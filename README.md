# Rent!t

Pakistan-first rental marketplace for everyday equipment and businesses.

## Development

Install dependencies and start the development server:

```bash
npm install
cp .env.example .env.local
npm run dev
```

Set `DATABASE_URL` in `.env.local` to the Neon PostgreSQL connection string.
Keep local environment files private; only `.env.example` with placeholders
belongs in Git.

Run the production build and quality checks:

```bash
npm run build
npm run lint
npm run typecheck
```

## UI foundation

The project uses Next.js App Router, TypeScript, Tailwind CSS v4, and shadcn/ui
with Radix primitives. Add shadcn components with:

```bash
npx shadcn@latest add button
```

The `@react-bits` registry is configured in `components.json`; its components can
be added the same way:

```bash
npx shadcn@latest add @react-bits/Aurora-TS-TW
```

Components are added locally and can be imported from `@/components/ui`, for
example:

```tsx
import { Button } from "@/components/ui/button"
```
