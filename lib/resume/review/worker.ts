import { extract, PreviewError } from "./extract.ts";
import { parse } from "./parse.ts";

self.onmessage = async ({ data }: MessageEvent<File>) => {
  try {
    const { pages, links, marks } = await extract(data);
    const review = parse(pages, links, marks);
    self.postMessage({ type: "resume", review, links });
  } catch (error) {
    self.postMessage({
      type: "resume",
      error: error instanceof PreviewError ? error.message : "Couldn't read this file.",
    });
  }
};
