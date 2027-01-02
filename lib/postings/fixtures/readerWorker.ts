// The description reader as a Worker, for sources.workers.test.ts.
import { scrape } from "../sources.ts";

const worker = {
  async fetch(request: Request) {
    const { docs, failed } = await scrape(await request.json());
    return Response.json({
      text: Object.fromEntries(Object.entries(docs).map(([id, doc]) => [id, doc.body])),
      failed: [...failed],
    });
  },
};
export default worker;
