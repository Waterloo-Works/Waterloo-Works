import { getCard } from "@/lib/publicListings";
import { cardAssets, renderCard } from "@/lib/shareCard";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ kind: string; id: string }> }) {
  const { kind, id } = await params;
  const card = await getCard(kind, id);
  if (!card) return new Response(null, { status: 404 });
  return renderCard(card, await cardAssets(card));
}
