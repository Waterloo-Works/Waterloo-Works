import { ImageResponse } from "next/og";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { origin, touchIcon, type Card } from "./listingBrand";

type Assets = { fetch: (request: Request) => Promise<Response> };

async function asset(path: string) {
  // Only static assets from this build. Never fetch a URL supplied by a job or request.
  if (!/^\/(share-assets|company-icons)\/[a-z0-9.-]+$/i.test(path)) throw new Error("Invalid card asset");
  let assets: Assets | undefined;
  try {
    assets = (getCloudflareContext().env as { ASSETS?: Assets }).ASSETS;
  } catch { /* next dev and standalone Node */ }
  const request = new Request(new URL(path, origin));
  const res = await (assets ? assets.fetch(request) : fetch(request));
  if (!res.ok) throw new Error("Missing card asset");
  return res.arrayBuffer();
}

const inline = (data: ArrayBuffer, mime: string) => "data:image/" + mime + ";base64," + Buffer.from(data).toString("base64");

export async function cardAssets(card: Card) {
  const [font, campus, icon] = await Promise.all([
    asset("/share-assets/heading.woff"), asset("/share-assets/campus.jpg"), asset(touchIcon(card.icon)),
  ]);
  return { font, campus: inline(campus, "jpeg"), icon: inline(icon, "png") };
}

export function renderCard(card: Card, assets: Awaited<ReturnType<typeof cardAssets>>) {
  const heading = card.heading.trim();
  const size = heading.length < 16 ? 88 : heading.length < 32 ? 69 : heading.length < 52 ? 58 : 49;
  return new ImageResponse(
    <div style={{ display: "flex", width: "100%", height: "100%", backgroundColor: "#fbf6ec", color: "#251f1b" }}>
      <img alt="" src={assets.campus} width={960} height={630} style={{ position: "absolute", right: 0, top: 0 }}/>
      <div style={{ display: "flex", width: "100%", height: "100%", flexDirection: "column", padding: "64px 72px",
        backgroundImage: "linear-gradient(90deg, #fbf6ec 22%, rgba(251,246,236,0.97) 44%, rgba(251,246,236,0.80) 62%, rgba(251,246,236,0.04) 93%)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 26 }}>
          <div style={{ display: "flex", background: "#ffffff", border: "1px solid #e3d9cb", borderRadius: 26, padding: 9 }}>
            <img alt="" src={assets.icon} width={96} height={96} style={{ borderRadius: 18 }}/>
          </div>
          <div style={{ fontFamily: "Baskerville", fontSize: 36, letterSpacing: "-0.05em", color: "#684734" }}>waterloo.app</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", flexGrow: 1, justifyContent: "center", width: 790 }}>
          <div style={{ fontFamily: "Baskerville", fontSize: size, letterSpacing: "-0.046em", lineHeight: 1.16, lineClamp: 4, wordBreak: "break-word" }}>
            {heading}
          </div>
          <div style={{ marginTop: 22, fontSize: card.caption.length > 40 ? 31 : 39, color: "#245644", lineHeight: 1.25, lineClamp: 2 }}>{card.caption}</div>
        </div>
      </div>
    </div>,
    { width: 1200, height: 630, fonts: [{ name: "Baskerville", data: assets.font, weight: 400 }],
      headers: { "Cache-Control": "public, max-age=300, s-maxage=600" } },
  );
}
