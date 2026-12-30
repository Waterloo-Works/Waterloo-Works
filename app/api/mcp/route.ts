import { PUBLIC_APP_URL } from "@/lib/config";
import { saveFeedback } from "@/lib/feedback/store";
import { createWaterlooMcp } from "@/lib/mcp/handler";
import { getAvailableJobIds, getJob, searchJobs } from "@/lib/mcp/jobCatalog";

export const dynamic = "force-dynamic";

const handler = createWaterlooMcp(PUBLIC_APP_URL, { searchJobs, getJob, getAvailableJobIds }, saveFeedback);

export { handler as GET, handler as POST, handler as DELETE };
