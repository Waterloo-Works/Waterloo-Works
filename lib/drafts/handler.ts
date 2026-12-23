import { checkDraft, type Access, type Draft } from "./policy.ts";

const reply = (status: number, data: object) => Response.json(data, {status, headers: {
  "Cache-Control": "private, no-store, no-transform", "X-Content-Type-Options": "nosniff",
}});

export async function validateRequest(req: Request, access: () => Promise<Access>, duplicate: (d: Draft) => Promise<boolean>) {
  try {
    const url = new URL(req.url);
    if (url.search || req.headers.has("authorization") || req.headers.get("origin") !== url.origin ||
        !["same-origin", null].includes(req.headers.get("sec-fetch-site"))) {
      return reply(403, { errors: ["Use the signed-in draft editor."] });
    }
    const actor = await access();
    if (!("employers" in actor)) return reply(actor.role === "guest" ? 401 : 403, { errors: ["Sign in with a verified employer account."] });
    if (req.headers.get("content-type")?.split(";")[0].trim() !== "application/json") return reply(415, { errors: ["Use JSON."] });
    const max = 8192;
    const oversized = () => reply(413, { errors: ["Keep one draft under 8 KB."] });
    if (Number(req.headers.get("content-length")) > max) return oversized();
    const bytes = new Uint8Array(max);
    const reader = req.body?.getReader();
    let size = 0;
    while (reader) {
      const { value, done } = await reader.read();
      if (done) break;
      if (size + value.length > max) { await reader.cancel(); return oversized(); }
      bytes.set(value, size);
      size += value.length;
    }
    let body: unknown;
    try { body = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(0, size))); }
    catch { return reply(400, { errors: ["Paste one JSON object without code fences."] }); }
    const result = checkDraft(body, actor);
    if ("errors" in result) return reply(422, result);
    if (!("kind" in result.draft) && await duplicate(result.draft)) return reply(409, { errors: ["This role or link is already on the public board."] });
    return reply(200, { status: "draft", ...result });
  } catch { return reply(503, { errors: ["Could not check the draft. Try again later."] }); }
}
