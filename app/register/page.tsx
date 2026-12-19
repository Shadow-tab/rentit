import { redirect } from "next/navigation"
import { AuthForm } from "@/components/auth-form"
import { getSession } from "@/lib/auth/access"
import { returnPath } from "@/lib/auth/return-path"

export const metadata = { title: "Create an account" }

export default async function RegistrationPage({ searchParams }: PageProps<"/register">) {
  const destination = returnPath((await searchParams).next)
  if (await getSession()) redirect(destination)
  return <AuthForm registration destination={destination} />
}
