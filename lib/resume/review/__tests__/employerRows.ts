import { threeJobs } from "./markedJobs.ts";

export const written = (layout: (title: string, employer: string, date: string, i: number) => string[]) =>
  threeJobs.flatMap(([title, employer, date], i) => layout(title, employer, date, i));
export const placesInFull = ["Toronto, Ontario, Canada", "Greater Toronto Area", "Bengaluru, Karnataka, India"];
