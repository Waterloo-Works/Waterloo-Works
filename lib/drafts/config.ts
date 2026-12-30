// Only deployment settings choose these; a request's Host or forwarded headers never do.

// Null where a build serves no draft page. The main site keeps /post-job for the posting form.
export function draftPath() {
  if (process.env.NEXT_PUBLIC_IS_PREVIEW === "1") return "/post-job";
  return process.env.DRAFT_JOB_PAGE === "1" ? "/draft-job" : null;
}

export function draftURL() {
  const path = draftPath();
  const site = process.env.NEXT_PUBLIC_APP_URL;
  // A build without a draft page of its own links to the preview one.
  return path && site ? new URL(path, site).href : "https://preview.waterloo.app/post-job";
}
