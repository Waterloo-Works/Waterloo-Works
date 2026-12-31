import { NextResponse } from "next/server";
import { PUBLIC_APP_URL } from "@/lib/config";

export function GET() {
  // Old bookmarks must not start OAuth without the login button's account chooser.
  return NextResponse.redirect(new URL("/login", PUBLIC_APP_URL));
}
