import { redirect } from "next/navigation"
import { AuthForm } from "@/components/auth-form"
import { getSession } from "@/lib/auth/access"
import { googleSignInEnabled } from "@/lib/auth/server"
import { returnPath } from "@/lib/auth/return-path"

export const metadata = { title: "Create an account" }

export default async function RegistrationPage({ searchParams }: PageProps<"/register">) {
  const query = await searchParams
  const destination = returnPath(query.next)
  const googleError = query.googleError === "1"
  if (await getSession()) redirect(googleError ? "/account?googleError=1" : destination)
  return <AuthForm registration destination={destination} googleEnabled={googleSignInEnabled} googleError={googleError} />
}
