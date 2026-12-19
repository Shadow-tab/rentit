import { SignOutButton } from "@/components/sign-out-button"
import { requirePageSession } from "@/lib/auth/access"

export default async function AccountPage() {
  const { user } = await requirePageSession()
  return (
    <main className="mx-auto max-w-md space-y-4 px-6 py-16">
      <h1 className="text-2xl font-semibold">Your account</h1>
      <p>{user.name}</p>
      <p className="text-sm text-muted-foreground">{user.email}</p>
      <SignOutButton />
    </main>
  )
}
