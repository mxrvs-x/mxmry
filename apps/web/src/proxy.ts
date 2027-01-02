import { NextResponse, type NextRequest } from "next/server";
import { createWebSupabase, getSignedInAccount } from "@/lib/supabase";

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const supabase = createWebSupabase({
    getAll: () => request.cookies.getAll(),
    setAll(cookiesToSet, headers) {
      for (const { name, value } of cookiesToSet) {
        request.cookies.set(name, value);
      }

      const updatedResponse = NextResponse.next({ request });
      for (const cookie of response.cookies.getAll()) {
        updatedResponse.cookies.set(cookie);
      }
      for (const { name, value, options } of cookiesToSet) {
        updatedResponse.cookies.set(name, value, options);
      }
      for (const [name, value] of Object.entries(headers)) {
        updatedResponse.headers.set(name, value);
      }
      response = updatedResponse;
    },
  });

  const account = await getSignedInAccount(supabase);
  const isLogin = request.nextUrl.pathname === "/login";

  if (Boolean(account) === isLogin && (request.method === "GET" || request.method === "HEAD")) {
    const destination = isLogin ? "/" : "/login";
    const redirect = NextResponse.redirect(new URL(destination, request.url));
    for (const cookie of response.cookies.getAll()) {
      redirect.cookies.set(cookie);
    }
    for (const name of ["expires", "pragma"]) {
      const value = response.headers.get(name);
      if (value) redirect.headers.set(name, value);
    }
    response = redirect;
  }

  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export const config = {
  matcher: ["/", "/login", "/journal/:path*", "/poems/:path*", "/search", "/bucket-list/:path*"],
};
