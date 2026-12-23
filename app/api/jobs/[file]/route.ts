import { posting } from "@/lib/postings/catalog";
import { markdownResponse, renderJob } from "@/lib/postings/render";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  const id = file.endsWith(".md") ? file.slice(0, -3) : "";
  try {
    const info = await posting(id);
    const body = info && renderJob(info.row, info.doc);
    return body ? markdownResponse(body) : markdownResponse("Listing unavailable.\n", 404);
  } catch {
    return markdownResponse("Listing temporarily unavailable.\n", 503);
  }
}
