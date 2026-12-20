"use client"

import { ArrowRight, Eye, EyeOff } from "lucide-react"
import Image from "next/image"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState, type FormEvent } from "react"
import { GoogleAuthButton } from "./google-auth-button"
import { authClient } from "@/lib/auth/client"

export function AuthForm({ registration = false, destination = "/account", googleEnabled, googleError }: {
  registration?: boolean; destination?: string; googleEnabled: boolean; googleError: boolean
}) {
  const router = useRouter()
  const [error, setError] = useState("")
  const [pending, setPending] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const title = registration ? "Create an account" : "Sign in"
  const nextQuery = destination === "/account" ? "" : `?next=${encodeURIComponent(destination)}`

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
          registration ? "Couldn’t create an account with those details. Check your information or sign in." : "Couldn’t sign in. Check your email and password.")
        return
      }
      router.replace(destination)
      router.refresh()
    } catch {
      setError("Something went wrong. Try again.")
    } finally {
      setPending(false)
    }
  }

  return (
    <main className="shell inner-page">
      <div className="auth-layout">
        <div className="auth-photo">
          <Image src="/equipment/hero.webp" fill sizes="(max-width: 767px) 1px, 500px" alt="" className="object-cover" />
          <p>Rent nearby.<br />Own less.</p>
        </div>
        <div className="auth-content">
          <header className="page-heading"><h1>{title}</h1><p>{registration ? "Join Rent!t to rent equipment or list your own." : "Continue to your Rent!t account."}</p></header>
          <GoogleAuthButton enabled={googleEnabled} failed={googleError} destination={destination}
            errorPath={`${registration ? "/register" : "/sign-in"}${nextQuery}`} />
          {googleEnabled && <p className="auth-separator">or use email</p>}
          <form onSubmit={submit} className="auth-fields" aria-busy={pending}>
            {registration && <label className="field"><span>Name</span><input name="name" autoComplete="name" required maxLength={100} /></label>}
            <label className="field"><span>Email</span><input name="email" type="email" autoComplete="email" required maxLength={254} /></label>
            <div className="field">
              <label htmlFor="auth-password">Password</label>
              <div className="password-field">
                <input id="auth-password" name="password" type={showPassword ? "text" : "password"} aria-describedby={registration ? "password-requirements" : undefined} autoComplete={registration ? "new-password" : "current-password"} required minLength={12} maxLength={128} />
                <button type="button" aria-label={showPassword ? "Hide password" : "Show password"} onClick={() => setShowPassword(!showPassword)}>{showPassword ? <EyeOff size={19} aria-hidden="true" /> : <Eye size={19} aria-hidden="true" />}</button>
              </div>
            </div>
            {registration && <p id="password-requirements" className="muted-copy">Use at least 12 characters.</p>}
            {error && <p role="alert" className="form-error">{error}</p>}
            <button className="action action-primary" type="submit" disabled={pending}>{pending ? "Please wait…" : title}<ArrowRight size={17} aria-hidden="true" /></button>
          </form>
          <p className="auth-switch">{registration ? "Already have an account?" : "New to Rent!t?"}{" "}<Link className="text-action" href={registration ? `/sign-in${nextQuery}` : `/register${nextQuery}`}>{registration ? "Sign in" : "Create an account"}</Link></p>
        </div>
      </div>
    </main>
  )
}
