import { z } from "zod";
import { verifyLoginCode } from "@/app/actions/email-login";
import { PUBLIC_APP_URL } from "@/lib/config";
import { readCapped } from "@/lib/postings/publicFetch";

const fields = z.object({ email: z.string(), code: z.string() }).strict();

export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(PUBLIC_APP_URL).origin ||
      ![null, "same-origin"].includes(request.headers.get("sec-fetch-site"))) return new Response(null, { status: 403 });
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json") return new Response(null, { status: 415 });
  let input;
  try {
    const body = await readCapped(new Response(request.body), 4096, AbortSignal.timeout(3000));
    input = fields.parse(JSON.parse(body));
  } catch {
    return new Response(null, { status: 400 });
  }
  // Keep the named action for pages opened before deployment. Return the verdict with the cookie headers
  // so a stalled body cannot make a successful sign-in look like a timeout.
  const result = await verifyLoginCode(input.email, input.code);
  return new Response(null, { status: 204, headers: { "Cache-Control": "private, no-store", "X-Sign-In-Result": result } });
}
