import { getToken } from "next-auth/jwt";
import { NextResponse, type NextRequest } from "next/server";
import { randomBytes } from "node:crypto";

const publicPages = new Set(["/", "/signin", "/start", "/about", "/privacy"]);
const publicSections = ["/backing-tracks", "/finder", "/progressions"];

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const nonce = randomBytes(16).toString("base64");
  const dev = process.env.NODE_ENV === "development";
  const policy = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    `style-src 'self' 'nonce-${nonce}'`,
    // Inline style attributes are used by music tools; scripts and style elements remain nonce-controlled.
    "style-src-attr 'unsafe-inline'",
    "img-src 'self' data: blob: https://i.ytimg.com https://img.youtube.com https://lh3.googleusercontent.com",
    "font-src 'self' data:",
    "media-src 'self' blob: data:",
    "connect-src 'self'",
    "frame-src https://www.youtube.com https://www.youtube-nocookie.com",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
  const forwarded = new Headers(request.headers);
  forwarded.set("x-nonce", nonce);
  forwarded.set("Content-Security-Policy", policy);

  let response: NextResponse;
  if (
    publicPages.has(pathname) ||
    publicSections.some((path) => pathname === path || pathname.startsWith(`${path}/`)) ||
    /\.[^/]+$/.test(pathname)
  ) {
    response = NextResponse.next({ request: { headers: forwarded } });
  } else {
    const token = await getToken({ req: request });
    if (token) {
      response = NextResponse.next({ request: { headers: forwarded } });
    } else {
      const signIn = new URL("/signin", request.url);
      signIn.searchParams.set("callbackUrl", pathname + search);
      response = NextResponse.redirect(signIn);
    }
  }
  response.headers.set("Content-Security-Policy", policy);
  response.headers.set("Cache-Control", "private, no-store");
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  return response;
}

export const config = {
  matcher: ["/((?!api/|api$|_next/|favicon.ico|robots.txt|sitemap.xml).*)"],
};
