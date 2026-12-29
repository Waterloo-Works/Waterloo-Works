// Shared by the Explore page and its loading view, so the quick-link row keeps the same width while jobs load.
export const allJobsQuery = { focus: "all" };
export const quickSearches = [
  { label: "All jobs", query: allJobsQuery },
  { label: "Internships", query: { type: "INTERNSHIP" } },
  { label: "Full-time", query: { type: "FULL_TIME" } },
];
