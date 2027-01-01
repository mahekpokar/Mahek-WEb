import { NextRequest, NextResponse } from "next/server";

const COOKIE_NAME = "ml_live_auth";

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const password = process.env.DASHBOARD_PASSWORD;

  if (!password) {
    return NextResponse.next();
  }

  if (pathname === "/ml-live/login" || pathname === "/api/ml-auth") {
    return NextResponse.next();
  }

  const cookie = req.cookies.get(COOKIE_NAME)?.value;
  if (cookie === password) {
    return NextResponse.next();
  }

  const loginUrl = new URL("/ml-live/login", req.url);
  loginUrl.searchParams.set("next", pathname);
  return NextResponse.redirect(loginUrl);
}

export const config = {
  matcher: ["/ml-live/:path*"],
};
