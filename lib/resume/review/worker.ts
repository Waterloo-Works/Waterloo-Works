import { extract, PreviewError } from "./extract.ts";
import { parse } from "./parse.ts";

self.onmessage = async ({ data }: MessageEvent<File>) => {
  try {
    const { pages, links } = await extract(data);
    const review = parse(pages, links);
    self.postMessage({ type: "resume", review, links });
  } catch (error) {
    self.postMessage({
      type: "resume",
      error: error instanceof PreviewError ? error.message : "This file could not be parsed.",
    });
  }
};
