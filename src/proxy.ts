import { NextResponse, type NextRequest } from "next/server";
import { cliente } from "@/server/auth/config";
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const client = cliente({
    getAll: () => request.cookies.getAll(),
    setAll(values, headers) {
      for (const { name, value } of values) request.cookies.set(name, value);
      response = NextResponse.next({ request });
      for (const { name, value, options } of values)
        response.cookies.set(name, value, options);
      for (const [key, value] of Object.entries(headers ?? {}))
        response.headers.set(key, value);
    },
  });
  await client.auth.getClaims();
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
export const config = { matcher: ["/agenda/:path*", "/onboarding/:path*"] };
