import { setup } from "@/lib/mcp/setup";

// Render the standalone connector's setup document without the app's scripts or account UI.
export const dynamic = "force-dynamic";

export function GET(request: Request) {
  return setup(request, true);
}
