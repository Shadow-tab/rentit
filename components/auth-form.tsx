"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState, type FormEvent } from "react"
import { Button } from "@/components/ui/button"
import { authClient } from "@/lib/auth/client"

export function AuthForm({ registration = false }: { registration?: boolean }) {
  const router = useRouter()
  const [error, setError] = useState("")
  const [pending, setPending] = useState(false)
  const title = registration ? "Create an account" : "Sign in"

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError("")
    setPending(true)
    const data = new FormData(event.currentTarget)
    const email = String(data.get("email")).trim()
    const password = String(data.get("password"))

    try {
      const result = registration
        ? await authClient.signUp.email({ email, password, name: String(data.get("name")).trim() })
        : await authClient.signIn.email({ email, password, rememberMe: true })
      if (result.error) {
        setError(result.error.status === 429 ? "Too many attempts. Try again in a minute." :
          registration ? "Couldn’t create an account with those details." : "Couldn’t sign in with those credentials.")
        return
      }
      router.replace("/account")
      router.refresh()
    } catch {
      setError("Something went wrong. Try again.")
    } finally {
      setPending(false)
    }
  }

  const inputStyle = "w-full rounded-md border border-input bg-background px-3 py-2"
  return (
    <main className="mx-auto max-w-md space-y-6 px-6 py-16">
      <Link href="/" className="font-semibold">Rent!t</Link>
      <h1 className="text-2xl font-semibold">{title}</h1>
      <form onSubmit={submit} className="space-y-4">
        {registration && (
          <label className="block space-y-1 text-sm">
            <span>Name</span>
            <input className={inputStyle} name="name" autoComplete="name" required maxLength={100} />
          </label>
        )}
        <label className="block space-y-1 text-sm">
          <span>Email</span>
          <input className={inputStyle} name="email" type="email" autoComplete="email" required maxLength={254} />
        </label>
        <label className="block space-y-1 text-sm">
          <span>Password</span>
          <input className={inputStyle} name="password" type="password" autoComplete={registration ? "new-password" : "current-password"} required minLength={12} maxLength={128} />
        </label>
        {registration && <p className="text-sm text-muted-foreground">Use at least 12 characters.</p>}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <Button type="submit" disabled={pending}>{pending ? "Please wait…" : title}</Button>
      </form>
      <Link className="text-sm underline" href={registration ? "/sign-in" : "/register"}>
        {registration ? "Already have an account? Sign in" : "Create an account"}
      </Link>
    </main>
  )
}
