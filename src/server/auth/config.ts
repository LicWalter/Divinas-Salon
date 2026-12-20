import { createServerClient, type CookieMethodsServer } from "@supabase/ssr";
export const localAuth = () =>
  !process.env.VERCEL &&
  !process.env.DATABASE_URL &&
  !process.env.NEXT_PUBLIC_SUPABASE_URL &&
  !process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
export const googleActivo = () =>
  process.env.GOOGLE_AUTH_ENABLED === "true" && !localAuth();
export function callback() {
  const url = new URL(process.env.APP_URL || "http://127.0.0.1:3017");
  return new URL("/auth/callback", url).href;
}
export function cliente(cookies: CookieMethodsServer) {
  const local = localAuth();
  if (
    !local &&
    (!process.env.DATABASE_URL ||
      !process.env.NEXT_PUBLIC_SUPABASE_URL ||
      !process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
      !process.env.APP_URL)
  )
    throw Error("Configuración de acceso incompleta");
  const url = local
    ? "http://127.0.0.1:55438"
    : process.env.NEXT_PUBLIC_SUPABASE_URL!;
  return createServerClient(
    url,
    local ? "local-auth" : process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies,
      cookieOptions: {
        name: local ? "salonya-local" : "salonya-auth",
        sameSite: "lax",
        httpOnly: true,
        secure: !local && process.env.APP_URL?.startsWith("https:"),
      },
      // GoTrue local escucha directamente, sin el prefijo de la pasarela de Supabase.
      global: {
        fetch: (input, init) => {
          const path = String(input);
          return fetch(
            local ? path.replace(url + "/auth/v1/", url + "/") : path,
            { ...init, cache: "no-store" },
          );
        },
      },
    },
  );
}
