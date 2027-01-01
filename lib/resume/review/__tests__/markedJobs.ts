import { parse } from "../parse.ts";

export const marks = ["●", "▪"];
export const jobNames = (rows: string[]) =>
  parse([["Experience", ...rows].join("\n")]).workHistory.map((job) => `${job.position}, ${job.company}, ${job.startDate}`);
export const threeJobs = [
  ["Developer", "Kite Works", "2024 – Present"],
  ["Intern", "Walnut Press", "2022 – 2023"],
  ["Designer", "Fern Labs", "2020 – 2021"],
];
export const threeNames = ["Developer, Kite Works, 2024", "Intern, Walnut Press, 2022", "Designer, Fern Labs, 2020"];

export function readAll(rows: string[]) {
  const { workHistory, fields } = parse([rows.join("\n")]);
  const jobs = workHistory.map((job) => `${job.position}, ${job.company}, ${job.startDate} – ${job.endDate}`);
  return { jobs, role: fields.currentRole };
}

export const orders = [[0, 1, 2], [1, 0, 2], [0, 2, 1], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
