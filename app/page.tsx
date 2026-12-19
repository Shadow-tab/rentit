import Link from "next/link"
import { buttonVariants } from "@/components/ui/button"

export default function Page() {
  return (
    <main className="mx-auto max-w-lg space-y-6 px-6 py-16">
      <h1 className="text-3xl font-semibold">Rent!t</h1>
      <p className="text-muted-foreground">A neighborhood rental marketplace for everyday equipment and business inventory.</p>
      <div className="flex flex-wrap gap-3">
        <Link href="/register" className={buttonVariants()}>Create an account</Link>
        <Link href="/sign-in" className={buttonVariants({ variant: "outline" })}>Sign in</Link>
      </div>
    </main>
  )
}
