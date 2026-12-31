import { prisma } from "@/utils/prisma";

export const dynamic = "force-dynamic";

// Tells the middleware whether a post is public (lib/blogAddress.ts). It answers no text of the post.
export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const post = await prisma.blog.findFirst({ where: { slug: (await params).slug, published: true }, select: { id: true } });
  return new Response(null, { status: post ? 204 : 404, headers: { "Cache-Control": "no-store" } });
}
