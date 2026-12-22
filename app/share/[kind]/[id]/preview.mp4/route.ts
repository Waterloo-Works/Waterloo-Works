import { media, type MediaContext } from "@/lib/share/media";

export const dynamic = "force-dynamic";

export function GET(request: Request, context: MediaContext) {
  return media(request, context, true);
}

export const HEAD = GET;
