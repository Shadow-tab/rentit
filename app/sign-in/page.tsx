import { redirect } from "next/navigation"
import { AuthForm } from "@/components/auth-form"
import { getSession } from "@/lib/auth/access"
import { returnPath } from "@/lib/auth/return-path"

export const metadata = { title: "Sign in" }

export default async function SignInPage({ searchParams }: PageProps<"/sign-in">) {
  const destination = returnPath((await searchParams).next)
  if (await getSession()) redirect(destination)
  return <AuthForm destination={destination} />
}
