import { PUBLIC_APP_URL } from "@/lib/config";
import { createWaterlooMcp } from "@/lib/mcp/handler";
import { getAvailableJobIds, getJob, searchJobs } from "@/lib/mcp/jobCatalog";

export const dynamic = "force-dynamic";

const handler = createWaterlooMcp(PUBLIC_APP_URL, { searchJobs, getJob, getAvailableJobIds });

export { handler as GET, handler as POST, handler as DELETE };
