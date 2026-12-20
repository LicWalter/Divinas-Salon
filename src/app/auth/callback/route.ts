import { redirect } from "next/navigation";
import { auth } from "@/server/auth/sesion";
export async function GET(request: Request) {
  const code = new URL(request.url).searchParams.get("code");
  if (code) {
    const client = await auth(true);
    const { error } = await client.exchangeCodeForSession(code);
    if (!error) redirect("/agenda");
  }
  redirect("/login?error=enlace");
}
