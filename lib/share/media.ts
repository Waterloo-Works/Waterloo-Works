import { createHash } from "node:crypto";
import { after } from "next/server";
import { decode } from "fast-png";
import { encode } from "jpeg-js";
import { getCard } from "@/lib/publicListings";
import { origin } from "@/lib/listingBrand";
import { cardAssets, renderCard } from "@/lib/shareCard";
import { glimmerVideo } from "./glimmer";
import { videoResponse } from "./range";

export type MediaContext = { params: Promise<{ kind: string; id: string }> };

const digest = (bytes: Uint8Array | string) => createHash("sha256").update(bytes).digest("hex");

// Limit expensive cache misses in a single isolate without storing visitor identifiers.
let minute = 0;
let renders = 0;
function allowRender() {
  const now = Math.floor(Date.now() / 60000);
  if (now !== minute) { minute = now; renders = 0; }
  return ++renders <= 120;
}

export async function media(request: Request, { params }: MediaContext, video: boolean) {
  const { kind, id } = await params;
  if (!id || id.length > 240 || !["company", "job", "partner", "collection"].includes(kind))
    return new Response(null, { status: 404 });

  // All URL variants use one short-lived edge entry per template, card and format.
  // Never include cookies, request headers, or user-provided text in the artwork.
  const card = await getCard(kind, id);
  if (!card) return new Response(null, { status: 404 });
  const key = new URL("/share/" + card.key + (video ? "/preview.mp4" : ""), origin);
  key.searchParams.set("v", digest((process.env.NEXT_DEPLOYMENT_ID || "glass-1") + ":" + JSON.stringify(card)).slice(0, 20));
  const cache = (globalThis.caches as (CacheStorage & { default?: Cache }) | undefined)?.default;
  const hit = await cache?.match(key.href).catch(() => undefined);
  let bytes: ArrayBuffer;
  if (hit) bytes = await hit.arrayBuffer();
  else {
    if (!allowRender()) return new Response(null, { status: 429, headers: { "Retry-After": "60" } });
    const art = renderCard(card, await cardAssets(card));
    const { width, height, data, depth, channels } = decode(new Uint8Array(await art.arrayBuffer()));
    if (depth !== 8 || channels !== 4 || data instanceof Uint16Array) throw new Error("Unexpected card format");
    bytes = video ? await glimmerVideo(data, width, height)
      : Uint8Array.from(encode({ data, width, height }, 78).data).buffer;
  }
  const tag = '"' + digest(new Uint8Array(bytes)).slice(0, 24) + '"';
  const headers = new Headers({
    "Content-Type": video ? "video/mp4" : "image/jpeg",
    "Cache-Control": "public, max-age=300, no-transform",
    "Content-Length": String(bytes.byteLength),
    ETag: tag,
    "X-Content-Type-Options": "nosniff",
  });
  if (!hit && cache) {
    const full = new Response(bytes.slice(0), { headers });
    after(async () => { await cache.put(key.href, full).catch(() => undefined); });
  }
  headers.set("X-Preview-Cache", hit ? "hit" : "miss");
  if (request.headers.get("if-none-match") === tag) {
    headers.delete("Content-Length");
    return new Response(null, { status: 304, headers });
  }
  if (video) return videoResponse(request, bytes, headers);
  return new Response(request.method === "HEAD" ? null : bytes, { headers });
}
