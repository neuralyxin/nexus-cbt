import { AuthForm } from "@/components/auth/auth-form";
import { safeNext } from "@/lib/safe-next";

export const metadata = { title: "Sign in · Nexus CBT" };

export default async function SignInPage({ searchParams }: PageProps<"/signin">) {
  const q = await searchParams;
  const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  return <AuthForm initialMode={first(q.mode) === "signup" ? "signup" : "signin"} next={safeNext(first(q.next))} />;
}
