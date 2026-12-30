export const draftPath = "/post-job";

// Only deployment settings choose this address; a request's Host or forwarded headers never do.
export function draftURL() {
  const site = process.env.NEXT_PUBLIC_APP_URL;
  // A build that serves drafts links to itself. Any other build serves the posting form
  // at that path, so it must link to the draft service instead.
  if (process.env.NEXT_PUBLIC_IS_PREVIEW === "1" && site) return new URL(draftPath, site).href;
  return process.env.DRAFT_SERVICE_URL || "https://preview.waterloo.app/post-job";
}
