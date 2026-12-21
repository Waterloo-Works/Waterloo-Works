export const maxShortlistJobs = 20;
export const jobIdPattern = /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/;

export function parseJobShortlist(value: string | null): string[] {
  return [...new Set(
    (value ?? "").split(",", maxShortlistJobs).filter(id => jobIdPattern.test(id)),
  )];
}

export function jobSearchUrl(baseUrl: string, parameter: "selected" | "shortlist", value: string) {
  const url = new URL("/job-search", baseUrl);
  url.searchParams.set(parameter, value);
  return url.href;
}
